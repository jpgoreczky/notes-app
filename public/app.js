import { createNoteElement, createEmptyState } from './notes-view.js';
import { initAuth, showAuthView, hideAuthView } from './auth-ui.js';

const form = document.querySelector('#note-form');
const titleInput = document.querySelector('#title');
const bodyInput = document.querySelector('#body');
const noteIdInput = document.querySelector('#note-id');
const notesList = document.querySelector('#notes-list');
const message = document.querySelector('#message');

let notesById = new Map();

async function loadNotes() {
  const response = await fetch('/api/notes');
  const notes = await response.json();
  notesById = new Map(notes.map((note) => [note.id, note]));
  document.querySelector('#note-count').textContent = `${notes.length} note${notes.length === 1 ? '' : 's'}`;
  notesList.replaceChildren(...(notes.length ? notes.map(createNoteElement) : [createEmptyState()]));
}

function toggleNote(button) {
  const container = button.closest('.note-body');
  const collapsed = container.classList.toggle('collapsed');
  button.textContent = collapsed ? 'Read more' : 'Show less';
  button.setAttribute('aria-expanded', String(!collapsed));
}

function editNote(id) {
  const note = notesById.get(id);
  if (!note) return;
  noteIdInput.value = note.id; titleInput.value = note.title; bodyInput.value = note.body;
  document.querySelector('#form-title').textContent = 'Edit your note';
  document.querySelector('#cancel-button').classList.remove('hidden');
  titleInput.focus(); window.scrollTo(0, 0);
}

async function deleteNote(id) {
  if (!confirm('Delete this note?')) return;
  await fetch(`/api/notes/${id}`, { method: 'DELETE' });
  loadNotes();
}

// One delegated listener handles every note's buttons (no inline handlers).
notesList.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const id = button.closest('.note')?.dataset.id;
  if (button.dataset.action === 'toggle') toggleNote(button);
  else if (button.dataset.action === 'edit') editNote(id);
  else if (button.dataset.action === 'delete') deleteNote(id);
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = noteIdInput.value;
  const response = await fetch(id ? `/api/notes/${id}` : '/api/notes', {
    method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: titleInput.value, body: bodyInput.value })
  });
  const result = await response.json();
  if (!response.ok) return showMessage(result.error);
  showMessage(`Saved! Tags: ${result.tags.join(', ')}`);
  resetForm();
  loadNotes();
});

document.querySelector('#cancel-button').addEventListener('click', resetForm);
function resetForm() { form.reset(); noteIdInput.value = ''; document.querySelector('#form-title').textContent = 'Write a note'; document.querySelector('#cancel-button').classList.add('hidden'); }
function showMessage(text) { message.textContent = text; setTimeout(() => { message.textContent = ''; }, 4000); }

const appView = document.querySelector('#app-view');
const account = document.querySelector('#account');

async function getSessionUser() {
  const response = await fetch('/api/session');
  return (await response.json()).user;
}

function showApp(user) {
  hideAuthView();
  document.querySelector('#account-email').textContent = user.email;
  account.hidden = false;
  appView.hidden = false;
  loadNotes();
}

function showSignedOut({ focus = true } = {}) {
  account.hidden = true;
  document.querySelector('#account-email').textContent = '';
  resetForm();
  appView.hidden = true;
  notesById = new Map();
  notesList.replaceChildren();
  showAuthView('sign-in', { focus });
}

async function refreshSession({ focus = true } = {}) {
  const user = await getSessionUser();
  if (user) showApp(user);
  else showSignedOut({ focus });
}

initAuth({ onSignedIn: () => refreshSession() });

// Log out is a POST (it changes state), then the page shows the login form.
document.querySelector('#sign-out').addEventListener('click', async () => {
  await fetch('/api/auth/sign-out', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  refreshSession();
});
// Don't move focus into the login form on first load.
refreshSession({ focus: false });
