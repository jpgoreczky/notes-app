// US-008 UI: search box and tag dropdown (API mocked).
const { test, expect } = require('../fixtures');
const { mockSession } = require('./mock-api');

const NOTE = { id: '11111111-1111-4111-8111-111111111111', title: 'Trip plan', body: 'Pack bags', tags: ['travel'], summary: '', aiGenerated: false, createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z' };

// Records every /api/notes query; returns NOTE unless q is "nothing".
async function mockList(page, { tags = ['travel', 'work'] } = {}) {
	const queries = [];
	await page.route('**/api/tags', (route) => route.fulfill({ json: tags }));
	await page.route('**/api/notes**', (route) => {
		const params = Object.fromEntries(new URL(route.request().url()).searchParams);
		queries.push(params);
		const notes = params.q === 'nothing' ? [] : [NOTE, { ...NOTE, id: '22222222-2222-4222-8222-222222222222' }];
		return route.fulfill({ json: { notes, page: Number(params.page) || 1, pageSize: 10, total: notes.length, totalPages: 1 } });
	});
	return queries;
}

test.beforeEach(async ({ page }) => {
	await mockSession(page);
});

test('search controls: search landmark, labelled search field, tag dropdown, Search button', async ({ page }) => {
	await mockList(page);
	await page.goto('/');
	const search = page.getByRole('search');
	const field = search.getByRole('searchbox', { name: 'Search notes' });
	await expect(field).toHaveAttribute('type', 'search');
	await expect(field).toHaveAttribute('name', 'q');
	await expect(field).toHaveAttribute('placeholder', 'Search notes…');
	await expect(field).toHaveAttribute('enterkeyhint', 'search');
	await expect(field).toHaveAttribute('spellcheck', 'false');
	await expect(search.locator('form')).toHaveAttribute('method', 'get');
	const tag = search.getByRole('combobox', { name: 'Tag' });
	await expect(tag.locator('option')).toHaveText(['All tags', 'travel', 'work']);
	await expect(search.getByRole('button', { name: 'Search' })).toHaveAttribute('type', 'submit');
});

test('typing searches once after a pause and updates the URL', async ({ page }) => {
	const queries = await mockList(page);
	await page.goto('/');
	await expect.poll(() => queries.length).toBe(1);
	await page.getByRole('searchbox', { name: 'Search notes' }).pressSequentially('trip', { delay: 40 });
	await expect.poll(() => queries.at(-1)?.q).toBe('trip');
	expect(queries.filter((q) => q.q && q.q !== 'trip')).toEqual([]);
	await expect(page).toHaveURL(/\?q=trip$/);
	await expect(page.getByRole('status').filter({ hasText: 'found' })).toHaveText('2 notes found');
});

test('Search button submits right away', async ({ page }) => {
	const queries = await mockList(page);
	await page.goto('/');
	await page.getByRole('searchbox', { name: 'Search notes' }).fill('bags');
	await page.getByRole('button', { name: 'Search' }).click();
	await expect.poll(() => queries.at(-1)?.q).toBe('bags');
	await expect(page).toHaveURL(/\?q=bags$/);
});

test('changing the tag filters, resets to page 1, and updates the URL', async ({ page }) => {
	const queries = await mockList(page);
	await page.goto('/?page=2');
	await expect.poll(() => queries.at(-1)?.page).toBe('2');
	await page.getByRole('combobox', { name: 'Tag' }).selectOption('travel');
	await expect.poll(() => queries.at(-1)).toEqual({ tag: 'travel' });
	await expect(page).toHaveURL(/\?tag=travel$/);
});

test('the URL restores the search, tag and page on load', async ({ page }) => {
	const queries = await mockList(page);
	await page.goto('/?q=trip&tag=travel&page=2');
	await expect(page.getByRole('searchbox', { name: 'Search notes' })).toHaveValue('trip');
	await expect(page.getByRole('combobox', { name: 'Tag' })).toHaveValue('travel');
	await expect.poll(() => queries[0]).toEqual({ q: 'trip', tag: 'travel', page: '2' });
});

test('no matches shows a message and Clear search resets everything', async ({ page }) => {
	const queries = await mockList(page);
	await page.goto('/?q=nothing&tag=work');
	await expect(page.locator('#notes-list')).toContainText('No notes match your search.');
	await page.getByRole('button', { name: 'Clear search' }).click();
	const field = page.getByRole('searchbox', { name: 'Search notes' });
	await expect(field).toHaveValue('');
	await expect(field).toBeFocused();
	await expect(page.getByRole('combobox', { name: 'Tag' })).toHaveValue('');
	await expect.poll(() => queries.at(-1)).toEqual({});
	await expect(page).toHaveURL(/\/$/);
});
