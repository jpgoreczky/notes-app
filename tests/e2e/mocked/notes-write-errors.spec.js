// Notes API failures: a 401 anywhere means the session ended, so show the login form;
// a 5xx (or no response) means the server is in trouble, so show the persistent
// "Can't reach the server" alert, log the error, and keep the user where they are.
const { test, expect } = require('../fixtures');
const { mockSession } = require('./mock-api');

const NOTE = { id: '11111111-1111-4111-8111-111111111111', title: 'Keep me', body: 'Body', tags: ['general'], summary: '', aiGenerated: false, createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z' };
const ONE_NOTE = { notes: [NOTE], page: 1, pageSize: 10, total: 1, totalPages: 1 };
const ALERT = "Can't reach the server. Please try again.";

// Serves ONE_NOTE for list loads; `fail` decides the reply for the method under test.
async function mockNotes(page, fail = {}) {
	await page.route('**/api/notes**', (route) => {
		const reply = fail[route.request().method()];
		return reply ? route.fulfill({ status: reply, json: { error: reply === 401 ? 'Not authenticated.' : 'Internal server error.' } }) : route.fulfill({ json: ONE_NOTE });
	});
}

async function expectLoginForm(page) {
	await expect(page.getByRole('form', { name: 'Log in' })).toBeVisible();
	await expect(page.locator('#app-view')).toBeHidden();
	await expect(page.locator('#notes-list .note')).toHaveCount(0);
}

const logged = (consoleErrors, status) => consoleErrors.errors.some((text) => text.includes(`returned ${status}`));

test('a 401 when saving returns to the login form', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of 401/);
	await mockNotes(page, { POST: 401 });
	const session = await mockSession(page);
	await page.goto('/');
	await page.getByLabel('Title', { exact: true }).fill('Draft');
	await page.getByLabel('Note', { exact: true }).fill('Body');
	session.user = null;
	await page.getByRole('button', { name: 'Save note' }).click();
	await expectLoginForm(page);
	await expect(page.getByText('Not authenticated.')).toHaveCount(0);
});

test('a 500 when saving shows the server alert, logs it, and keeps the draft', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of 500|returned 500/);
	await mockNotes(page, { POST: 500 });
	await mockSession(page);
	await page.goto('/');
	await page.getByLabel('Title', { exact: true }).fill('Draft');
	await page.getByLabel('Note', { exact: true }).fill('Unsaved body');
	await page.getByRole('button', { name: 'Save note' }).click();
	await expect(page.getByRole('alert').filter({ hasText: ALERT })).toBeVisible();
	await expect(page.getByText('Internal server error.')).toHaveCount(0);
	await expect(page.getByLabel('Note', { exact: true })).toHaveValue('Unsaved body');
	await expect.poll(() => logged(consoleErrors, 500)).toBe(true);
});

test('a 401 when deleting a note returns to the login form', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of 401/);
	await mockNotes(page, { DELETE: 401 });
	const session = await mockSession(page);
	page.on('dialog', (dialog) => dialog.accept());
	await page.goto('/');
	// Let the page load signed in before the session ends.
	await expect(page.locator('#notes-list').getByRole('button', { name: 'Delete' })).toBeVisible();
	session.user = null;
	await page.locator('#notes-list').getByRole('button', { name: 'Delete' }).click();
	await expectLoginForm(page);
});

test('a 500 when deleting a note shows the server alert and logs it', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of 500|returned 500/);
	await mockNotes(page, { DELETE: 500 });
	await mockSession(page);
	page.on('dialog', (dialog) => dialog.accept());
	await page.goto('/');
	await page.locator('#notes-list').getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByRole('alert').filter({ hasText: ALERT })).toBeVisible();
	await expect(page.locator('#notes-list .note')).toHaveCount(1);
	await expect.poll(() => logged(consoleErrors, 500)).toBe(true);
});
