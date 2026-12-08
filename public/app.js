import { createNoteElement, createEmptyState, createNoMatches, createTagOption, createPageItem, createPageGap } from './notes-view.js';
import { initAuth, showAuthView, hideAuthView, showSignInMessage } from './auth-ui.js';
import { readListState, listStateToSearch, pageItems } from './list-state.js';

const form = document.querySelector('#note-form');
const titleInput = document.querySelector('#title');
const bodyInput = document.querySelector('#body');
const noteIdInput = document.querySelector('#note-id');
const notesList = document.querySelector('#notes-list');
const message = document.querySelector('#message');
const appView = document.querySelector('#app-view');
const account = document.querySelector('#account');
const searchForm = document.querySelector('#search-form');
const searchInput = searchForm.elements.q;
const tagSelect = searchForm.elements.tag;
const resultsStatus = document.querySelector('#results-status');
const pagination = document.querySelector('#pagination');
const notesHeading = document.querySelector('#notes-heading');
const connectionError = document.querySelector('#connection-error');

const SEARCH_DELAY_MS = 300;

let notesById = new Map();
let listState = readListState(location.search);
let listRequest = null;
let searchTimer;
let focusListAfterLoad = false;

const plural = (count) => `${count} note${count === 1 ? '' : 's'}`;
const isFiltered = () => Boolean(listState.q || listState.tag);

// Changes the list view, records it in the URL ('push' adds a history entry,
// 'replace' doesn't, used while typing), and reloads the list.
function setListState(changes, { history: mode = 'push' } = {}) {
  listState = { ...listState, ...changes };
  const url = `${location.pathname}${listStateToSearch(listState)}`;
  if (mode === 'push') history.pushState(null, '', url);
  else history.replaceState(null, '', url);
  loadNotes();
}

function syncSearchControls() {
  searchInput.value = listState.q;
  tagSelect.value = listState.tag;
}

async function loadNotes() {
  // Cancel the previous request so a slow, older response can't overwrite newer results.
  listRequest?.abort();
  const request = new AbortController();
  listRequest = request;
  try {
    const response = await fetch(`/api/notes${listStateToSearch(listState)}`, { signal: request.signal });
    if (!response.ok) return handleApiFailure('Loading notes', { response });
    const data = await response.json();
    connectionError.textContent = '';
    // A page past the end (e.g. after deleting its last note): go to the last page.
    if (data.notes.length === 0 && data.page > 1) {
      return setListState({ page: Math.min(data.page - 1, data.totalPages) }, { history: 'replace' });
    }
    renderNotes(data);
    renderPagination(data);
    if (focusListAfterLoad) {
      focusListAfterLoad = false;
      notesHeading.focus();
    }
  } catch (error) {
    if (error.name !== 'AbortError') handleApiFailure('Loading notes', { error });
  }
}

// A 401 means the session ended: re-check it, which shows the login form. Anything
// else (5xx, no response, a bad body) means the server is in trouble: log it and show
// the persistent alert, leaving the user's view and draft alone.
function handleApiFailure(action, { response, error }) {
  if (response?.status === 401) return refreshSession();
  console.error(response ? `${action} returned ${response.status}` : `${action} failed:`, error ?? '');
  connectionError.textContent = "Can't reach the server. Please try again.";
}

function renderNotes({ notes, total }) {
  notesById = new Map(notes.map((note) => [note.id, note]));
  document.querySelector('#note-count').textContent = plural(total);
  const empty = isFiltered() ? createNoMatches() : createEmptyState();
  notesList.replaceChildren(...(notes.length ? notes.map(createNoteElement) : [empty]));
  resultsStatus.textContent = isFiltered() ? `${plural(total)} found` : '';
}

const pageHref = (page) => `${location.pathname}${listStateToSearch({ ...listState, page })}`;

function renderPagination({ page, totalPages }) {
  pagination.hidden = totalPages <= 1;
  if (pagination.hidden) return pagination.firstElementChild.replaceChildren();
  pagination.firstElementChild.replaceChildren(
    createPageItem({ text: 'Prev', label: 'Previous page', page: page - 1, href: page > 1 && pageHref(page - 1) }),
    ...pageItems(page, totalPages).map((item) => item === '…'
      ? createPageGap()
      : createPageItem({ text: String(item), label: `Page ${item}`, page: item, href: pageHref(item), current: item === page })),
    createPageItem({ text: 'Next', label: 'Next page', page: page + 1, href: page < totalPages && pageHref(page + 1) })
  );
}

pagination.addEventListener('click', (event) => {
  const link = event.target.closest('a.page-link');
  if (!link) return;
  if (!link.dataset.page) return event.preventDefault();
  // Let the browser handle new-tab / new-window clicks.
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  focusListAfterLoad = true;
  setListState({ page: Number(link.dataset.page) });
});

async function loadTags() {
  // The tag filter just keeps its old options on failure; log it so it isn't silent.
  let tags;
  try {
    const response = await fetch('/api/tags');
    if (!response.ok) return console.error(`Loading tags returned ${response.status}`);
    tags = await response.json();
  } catch (error) {
    return console.error('Loading tags failed:', error);
  }
  // Keep a tag from the URL selectable even if no note has it any more.
  if (listState.tag && !tags.includes(listState.tag)) tags.push(listState.tag);
  tagSelect.replaceChildren(tagSelect.options[0], ...tags.map(createTagOption));
  tagSelect.value = listState.tag;
}

function clearSearch() {
  clearTimeout(searchTimer);
  setListState({ q: '', tag: '', page: 1 });
  syncSearchControls();
  searchInput.focus();
}

searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => setListState({ q: searchInput.value, page: 1 }, { history: 'replace' }), SEARCH_DELAY_MS);
});

searchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  clearTimeout(searchTimer);
  setListState({ q: searchInput.value, tag: tagSelect.value, page: 1 });
});

tagSelect.addEventListener('change', () => {
  // Apply any search text still waiting for its typing delay at the same time.
  clearTimeout(searchTimer);
  setListState({ q: searchInput.value, tag: tagSelect.value, page: 1 });
});

window.addEventListener('popstate', () => {
  listState = readListState(location.search);
  syncSearchControls();
  if (!appView.hidden) loadNotes();
});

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
  let response;
  try {
    response = await fetch(`/api/notes/${id}`, { method: 'DELETE' });
  } catch (error) {
    return handleApiFailure('Deleting the note', { error });
  }
  if (response.status === 401 || response.status >= 500) return handleApiFailure('Deleting the note', { response });
  if (!response.ok) return showMessage('Could not delete the note. Please try again.');
  loadNotes();
  loadTags();
}

// One delegated listener handles every button in the list (no inline handlers).
notesList.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const id = button.closest('.note')?.dataset.id;
  if (button.dataset.action === 'toggle') toggleNote(button);
  else if (button.dataset.action === 'edit') editNote(id);
  else if (button.dataset.action === 'delete') deleteNote(id);
  else if (button.dataset.action === 'clear-search') clearSearch();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = noteIdInput.value;
  let response;
  try {
    response = await fetch(id ? `/api/notes/${id}` : '/api/notes', {
      method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: titleInput.value, body: bodyInput.value })
    });
  } catch (error) {
    return handleApiFailure('Saving the note', { error });
  }
  if (response.status === 401 || response.status >= 500) return handleApiFailure('Saving the note', { response });
  const result = await response.json().catch(() => ({}));
  // Other 4xx (e.g. a missing title): show the server's explanation.
  if (!response.ok) return showMessage(result.error || 'Could not save the note. Please try again.');
  showMessage(`Saved! Tags: ${result.tags.join(', ')}`);
  resetForm();
  // A new note is newest, so show page 1 where it appears.
  if (!id && listState.page !== 1) setListState({ page: 1 });
  else loadNotes();
  loadTags();
});

document.querySelector('#cancel-button').addEventListener('click', resetForm);
function resetForm() { form.reset(); noteIdInput.value = ''; document.querySelector('#form-title').textContent = 'Write a note'; document.querySelector('#cancel-button').classList.add('hidden'); }
function showMessage(text) { message.textContent = text; setTimeout(() => { message.textContent = ''; }, 4000); }

async function getSessionUser() {
  const response = await fetch('/api/session');
  if (!response.ok) throw new Error(`Session check failed with status ${response.status}`);
  return (await response.json()).user;
}

function showApp(user) {
  hideAuthView();
  document.querySelector('#account-email').textContent = user.email;
  account.hidden = false;
  appView.hidden = false;
  syncSearchControls();
  loadNotes();
  loadTags();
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
  let user;
  try {
    user = await getSessionUser();
  } catch (error) {
    console.error('Session check failed:', error);
    connectionError.textContent = "Can't reach the server. Please try again.";
    return;
  }
  connectionError.textContent = '';
  if (user) showApp(user);
  else showSignedOut({ focus });
}

initAuth({ onSignedIn: () => refreshSession() });

// Log out is a POST (it changes state), then the page shows the login form.
document.querySelector('#sign-out').addEventListener('click', async () => {
  const response = await fetch('/api/auth/sign-out', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => null);
  if (!response?.ok) return showMessage('Could not log out. Please try again.');
  refreshSession();
});

// US-005b: delete account through a native modal dialog.
const deleteDialog = document.querySelector('#delete-account-dialog');
const deleteForm = document.querySelector('#delete-account-form');
const deleteError = deleteForm.querySelector('.form-error');

document.querySelector('#delete-account').addEventListener('click', () => {
  deleteForm.reset();
  deleteError.textContent = '';
  deleteDialog.showModal();
});
document.querySelector('#delete-account-cancel').addEventListener('click', () => deleteDialog.close());

deleteForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = deleteForm.elements.email.value.trim();
  const accountEmail = document.querySelector('#account-email').textContent;
  if (email.toLowerCase() !== accountEmail.toLowerCase()) {
    deleteError.textContent = 'Type your account email exactly to confirm.';
    return deleteForm.elements.email.focus();
  }
  const submit = deleteForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  deleteError.textContent = '';
  try {
    const response = await fetch('/api/account/delete', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email })
    }).catch(() => null);
    if (!response?.ok) {
      const data = await response?.json().catch(() => ({})) ?? {};
      deleteError.textContent = data.error || 'Could not delete your account. Please try again.';
      return;
    }
    deleteDialog.close();
    showSignedOut({ focus: false });
    showSignInMessage('Your account was deleted.');
  } finally {
    submit.disabled = false;
  }
});

// Don't move focus into the login form on first load.
refreshSession({ focus: false });
