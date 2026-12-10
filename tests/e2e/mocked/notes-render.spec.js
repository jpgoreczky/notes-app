const { test, expect } = require('../fixtures');
const { mockSession } = require('./mock-api');

const XSS = '<img src=x onerror="window.__xss=1">';
const longBody = 'Plan the trip carefully. '.repeat(20).trim();

function note(overrides) {
	return {
		id: '11111111-1111-4111-8111-111111111111',
		title: 'Title', body: 'Body', tags: ['general'], summary: '', aiGenerated: false,
		createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z',
		...overrides
	};
}

const notes = [
	note({ id: '11111111-1111-4111-8111-111111111111', title: XSS, body: XSS, summary: XSS, tags: [XSS] }),
	note({ id: '22222222-2222-4222-8222-222222222222', title: 'Long note', body: longBody, tags: ['travel'] })
];

async function mockNotes(page, list) {
	await mockSession(page);
	const deleted = [];
	await page.route('**/api/notes**', async (route) => {
		const request = route.request();
		if (request.method() === 'DELETE') {
			deleted.push(request.url().split('/').pop());
			return route.fulfill({ status: 204 });
		}
		return route.fulfill({ json: { notes: list, page: 1, pageSize: 10, total: list.length, totalPages: 1 } });
	});
	return deleted;
}

test('renders note text literally and runs no injected script', async ({ page }) => {
	await mockNotes(page, notes);
	await page.goto('/');
	const first = page.locator('.note').first();
	await expect(first.locator('h3')).toHaveText(XSS);
	await expect(first.locator('.tag')).toHaveText(XSS);
	await expect(first.locator('.note-summary')).toContainText(XSS);
	await expect(page.locator('#notes-list img')).toHaveCount(0);
	expect(await page.evaluate(() => window.__xss)).toBeUndefined();
});

test('rendered notes have no inline event handlers', async ({ page }) => {
	await mockNotes(page, notes);
	await page.goto('/');
	await expect(page.locator('.note')).toHaveCount(2);
	await expect(page.locator('#notes-list [onclick]')).toHaveCount(0);
});

test('Read more toggles a long note and updates aria-expanded', async ({ page }) => {
	await mockNotes(page, notes);
	await page.goto('/');
	const toggle = page.locator('.note').nth(1).getByRole('button', { name: 'Read more' });
	await expect(toggle).toHaveAttribute('aria-expanded', 'false');
	await expect(page.locator('.note').nth(1).locator('.body-full')).toBeHidden();
	await toggle.click();
	const less = page.locator('.note').nth(1).getByRole('button', { name: 'Show less' });
	await expect(less).toHaveAttribute('aria-expanded', 'true');
	await expect(page.locator('.note').nth(1).locator('.body-full')).toBeVisible();
	await less.click();
	await expect(page.locator('.note').nth(1).getByRole('button', { name: 'Read more' })).toBeVisible();
	await expect(page.locator('.note').nth(1).locator('.body-full')).toBeHidden();
});

test('Edit loads the note into the form', async ({ page }) => {
	await mockNotes(page, notes);
	await page.goto('/');
	await page.locator('.note').nth(1).getByRole('button', { name: 'Edit' }).click();
	await expect(page.locator('#title')).toHaveValue('Long note');
	await expect(page.locator('#body')).toHaveValue(longBody);
	await expect(page.locator('#form-title')).toHaveText('Edit your note');
});

test('Delete asks for confirmation and deletes the note', async ({ page }) => {
	const deleted = await mockNotes(page, notes);
	page.once('dialog', (dialog) => dialog.accept());
	await page.goto('/');
	await page.locator('.note').nth(1).getByRole('button', { name: 'Delete' }).click();
	await expect.poll(() => deleted).toEqual(['22222222-2222-4222-8222-222222222222']);
});

test('shows the empty state when there are no notes', async ({ page }) => {
	await mockNotes(page, []);
	await page.goto('/');
	await expect(page.locator('#notes-list .empty')).toHaveText('No notes yet. Write your first one above.');
	await expect(page.locator('#note-count')).toHaveText('0 notes');
});

test('the note count shows the total across all pages', async ({ page }) => {
	await mockSession(page);
	await page.route('**/api/notes**', (route) => route.fulfill({ json: { notes, page: 1, pageSize: 10, total: 12, totalPages: 2 } }));
	await page.goto('/');
	await expect(page.locator('#note-count')).toHaveText('12 notes');
});
