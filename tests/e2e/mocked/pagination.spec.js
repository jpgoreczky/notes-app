// US-009 UI: pagination links (API mocked).
const { test, expect } = require('../fixtures');
const { mockSession } = require('./mock-api');

function makeNote(n) {
	const id = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
	return { id, title: `Note ${n}`, body: 'body', tags: ['general'], summary: '', aiGenerated: false, createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z' };
}

// A fake server-side list of `state.total` notes, 10 per page.
async function mockPagedNotes(page, state) {
	const queries = [];
	await page.route('**/api/notes**', async (route) => {
		const request = route.request();
		if (request.method() === 'DELETE') { state.total -= 1; return route.fulfill({ status: 204 }); }
		if (request.method() === 'POST') { state.total += 1; return route.fulfill({ status: 201, json: { ...makeNote(999), tags: ['general'] } }); }
		const params = Object.fromEntries(new URL(request.url()).searchParams);
		queries.push(params);
		const current = Number(params.page) || 1;
		const totalPages = Math.max(1, Math.ceil(state.total / 10));
		const notes = [];
		for (let n = (current - 1) * 10 + 1; n <= Math.min(current * 10, state.total); n++) notes.push(makeNote(n));
		return route.fulfill({ json: { notes, page: current, pageSize: 10, total: state.total, totalPages } });
	});
	return queries;
}

test.beforeEach(async ({ page }) => {
	await mockSession(page);
});

test('page links: current page marked, Prev disabled on page 1', async ({ page }) => {
	await mockPagedNotes(page, { total: 25 });
	await page.goto('/');
	const nav = page.getByRole('navigation', { name: 'Pagination' });
	await expect(nav).toBeVisible();
	const current = nav.getByRole('link', { name: 'Page 1' });
	await expect(current).toHaveAttribute('aria-current', 'page');
	expect(Number(await current.evaluate((el) => getComputedStyle(el).fontWeight))).toBeGreaterThanOrEqual(700);
	await expect(nav.getByRole('link', { name: 'Page 2' })).toHaveAttribute('href', '/?page=2');
	await expect(nav.getByRole('link', { name: 'Page 3' })).toHaveAttribute('href', '/?page=3');
	const prev = nav.getByRole('link', { name: 'Previous page' });
	await expect(prev).toHaveAttribute('aria-disabled', 'true');
	await expect(prev).not.toHaveAttribute('href');
	await expect(nav.getByRole('link', { name: 'Next page' })).toHaveAttribute('href', '/?page=2');
});

test('clicking a page link loads it in place, updates the URL, and moves focus to the list', async ({ page }) => {
	const queries = await mockPagedNotes(page, { total: 25 });
	await page.goto('/');
	await page.evaluate(() => { window.__samePage = true; });
	const nav = page.getByRole('navigation', { name: 'Pagination' });
	await nav.getByRole('link', { name: 'Next page' }).click();
	await expect(page).toHaveURL(/\?page=2$/);
	await expect(nav.getByRole('link', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
	await expect(page.locator('.note h3').first()).toHaveText('Note 11');
	await expect(page.getByRole('heading', { name: 'Saved notes' })).toBeFocused();
	await expect(nav.getByRole('link', { name: 'Previous page' })).toHaveAttribute('href', '/');
	expect(await page.evaluate(() => window.__samePage)).toBe(true);
	expect(queries.at(-1)).toEqual({ page: '2' });

	await page.goBack();
	await expect(nav.getByRole('link', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
	await expect(page.locator('.note h3').first()).toHaveText('Note 1');
});

test('Next is disabled on the last page', async ({ page }) => {
	await mockPagedNotes(page, { total: 25 });
	await page.goto('/?page=3');
	const next = page.getByRole('navigation', { name: 'Pagination' }).getByRole('link', { name: 'Next page' });
	await expect(next).toHaveAttribute('aria-disabled', 'true');
	await expect(next).not.toHaveAttribute('href');
});

test('pagination is hidden when everything fits on one page', async ({ page }) => {
	await mockPagedNotes(page, { total: 4 });
	await page.goto('/');
	await expect(page.locator('.note')).toHaveCount(4);
	await expect(page.getByRole('navigation', { name: 'Pagination' })).toBeHidden();
});

test('page links keep the search and tag', async ({ page }) => {
	await page.route('**/api/tags', (route) => route.fulfill({ json: ['travel'] }));
	await mockPagedNotes(page, { total: 25 });
	await page.goto('/?q=trip&tag=travel');
	await expect(page.getByRole('navigation', { name: 'Pagination' }).getByRole('link', { name: 'Page 2' }))
		.toHaveAttribute('href', '/?q=trip&tag=travel&page=2');
});

test('deleting the last note on a page moves to the previous page', async ({ page }) => {
	await mockPagedNotes(page, { total: 21 });
	page.on('dialog', (dialog) => dialog.accept());
	await page.goto('/?page=3');
	await expect(page.locator('.note h3')).toHaveText(['Note 21']);
	await page.locator('.note').getByRole('button', { name: 'Delete' }).click();
	await expect(page).toHaveURL(/\?page=2$/);
	await expect(page.locator('.note')).toHaveCount(10);
});

test('creating a note goes back to page 1', async ({ page }) => {
	await mockPagedNotes(page, { total: 25 });
	await page.goto('/?page=2');
	await page.getByLabel('Title').fill('New');
	await page.getByLabel('Note', { exact: true }).fill('Fresh note');
	await page.getByRole('button', { name: 'Save note' }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole('navigation', { name: 'Pagination' }).getByRole('link', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
});
