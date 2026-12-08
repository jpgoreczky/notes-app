// Builds note markup with DOM APIs and textContent only, never HTML strings,
// so note content can't inject markup or script.
export const PREVIEW_LENGTH = 200;

// Returns a shortened preview ending in "…", or null when the body is short enough to show whole.
export function previewText(body, length = PREVIEW_LENGTH) {
	if (body.length <= length) return null;
	const cut = body.slice(0, length);
	const lastSpace = cut.lastIndexOf(' ');
	return `${(lastSpace > length * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

function el(tag, className, text) {
	const node = document.createElement(tag);
	if (className) node.className = className;
	if (text !== undefined) node.textContent = text;
	return node;
}

function button(className, text, action) {
	const node = el('button', className, text);
	node.type = 'button';
	node.dataset.action = action;
	return node;
}

function createBody(body) {
	const preview = previewText(body);
	if (preview === null) return el('p', '', body);

	const container = el('div', 'note-body collapsed');
	const toggle = button('toggle-link', 'Read more', 'toggle');
	toggle.setAttribute('aria-expanded', 'false');
	container.append(el('p', 'body-preview', preview), el('p', 'body-full', body), toggle);
	return container;
}

export function createNoteElement(note) {
	const article = el('article', 'note');
	article.dataset.id = note.id;
	article.append(el('h3', '', note.title), createBody(note.body));

	if (note.summary) {
		const summary = el('p', 'note-summary');
		summary.append(el('strong', '', 'Summary:'), ` ${note.summary}`);
		article.append(summary);
	}

	const tags = el('div', 'tags');
	tags.append(...note.tags.map((tag) => el('span', 'tag', tag)));

	const actions = el('div', 'note-actions');
	actions.append(button('edit-link', 'Edit', 'edit'), button('delete-link', 'Delete', 'delete'));

	const footer = el('div', 'note-footer');
	footer.append(el('span', 'note-date', `Updated ${new Date(note.updatedAt).toLocaleString()}`), actions);

	article.append(tags, footer);
	return article;
}

export function createEmptyState() {
	return el('p', 'empty', 'No notes yet. Write your first one above.');
}

export function createNoMatches() {
	const container = el('div', 'empty');
	const clear = button('text-button', 'Clear search', 'clear-search');
	container.append(el('p', '', 'No notes match your search.'), clear);
	return container;
}

export function createTagOption(tag) {
	const option = el('option', '', tag);
	option.value = tag;
	return option;
}

// One pagination item. A disabled Prev/Next keeps its place but has no href.
export function createPageItem({ text, label, href, page, current = false }) {
	const item = el('li');
	const link = el('a', 'page-link', text);
	if (label) link.setAttribute('aria-label', label);
	if (href) {
		link.href = href;
		link.dataset.page = String(page);
	} else {
		link.setAttribute('role', 'link');
		link.setAttribute('aria-disabled', 'true');
	}
	if (current) link.setAttribute('aria-current', 'page');
	item.append(link);
	return item;
}

export function createPageGap() {
	const item = el('li', 'page-gap', '…');
	item.setAttribute('aria-hidden', 'true');
	return item;
}
