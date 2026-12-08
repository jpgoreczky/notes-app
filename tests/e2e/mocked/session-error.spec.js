// Failed session, log out and delete requests are reported, not treated as success.
const { test, expect } = require('../fixtures');
const { mockSession, mockAuth } = require('./mock-api');

const EMPTY = { notes: [], page: 1, pageSize: 10, total: 0, totalPages: 1 };

test('a 500 from /api/session keeps the editor and does not show the login form', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of (401|500)/);
	let notesStatus = 200;
	await page.route('**/api/notes**', (route) => notesStatus === 200
		? route.fulfill({ json: EMPTY })
		: route.fulfill({ status: notesStatus, json: { error: 'Not signed in.' } }));
	await mockSession(page);
	await page.goto('/');
	await page.getByLabel('Title', { exact: true }).fill('Draft title');
	await page.getByLabel('Note', { exact: true }).fill('Unsaved draft');

	await page.route('**/api/session', (route) => route.fulfill({ status: 500, json: { error: 'Auth unavailable.' } }));
	notesStatus = 401;
	await page.locator('#search-form input[name="q"]').press('Enter');

	await expect(page.getByRole('alert').filter({ hasText: "Can't reach the server" })).toBeVisible();
	await expect(page.getByRole('form', { name: 'Log in' })).toBeHidden();
	await expect(page.locator('#app-view')).toBeVisible();
	await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Draft title');
	await expect(page.getByLabel('Note', { exact: true })).toHaveValue('Unsaved draft');

	notesStatus = 200;
	await page.locator('#search-form input[name="q"]').press('Enter');
	await expect(page.getByRole('alert').filter({ hasText: "Can't reach the server" })).toBeHidden();
});

test('a 500 from /api/session on first load shows an error, not the login form', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of 500/);
	await page.route('**/api/session', (route) => route.fulfill({ status: 500, json: { error: 'Auth unavailable.' } }));
	await page.goto('/');
	await expect(page.getByRole('alert').filter({ hasText: "Can't reach the server" })).toBeVisible();
	await expect(page.getByRole('form', { name: 'Log in' })).toBeHidden();
});

test('a failed log out keeps the user signed in and says so', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of 500/);
	await page.route('**/api/notes**', (route) => route.fulfill({ json: EMPTY }));
	await mockSession(page);
	await mockAuth(page, { 'sign-out': { status: 500, json: { message: 'down' } } });
	await page.goto('/');
	await page.getByRole('button', { name: 'Log out' }).click();
	await expect(page.getByText('Could not log out. Please try again.')).toBeVisible();
	await expect(page.locator('#app-view')).toBeVisible();
	await expect(page.getByRole('form', { name: 'Log in' })).toBeHidden();
});

test('a failed note delete is reported', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of 500/);
	const note = { id: '11111111-1111-4111-8111-111111111111', title: 'Keep me', body: 'Body', tags: ['general'], summary: '', aiGenerated: false, createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z' };
	await page.route('**/api/notes**', (route) => route.request().method() === 'DELETE'
		? route.fulfill({ status: 500, json: { error: 'Database unavailable.' } })
		: route.fulfill({ json: { ...EMPTY, notes: [note], total: 1 } }));
	await mockSession(page);
	page.on('dialog', (dialog) => dialog.accept());
	await page.goto('/');
	await page.locator('#notes-list').getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByText('Could not delete the note. Please try again.')).toBeVisible();
});

test('a network failure while saving a note is reported and keeps the draft', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/ERR_CONNECTION_RESET/);
	await page.route('**/api/notes**', (route) => route.request().method() === 'POST'
		? route.abort('connectionreset')
		: route.fulfill({ json: EMPTY }));
	await mockSession(page);
	await page.goto('/');
	await page.getByLabel('Title', { exact: true }).fill('Draft title');
	await page.getByLabel('Note', { exact: true }).fill('Unsaved draft');
	await page.getByRole('button', { name: 'Save note' }).click();
	await expect(page.getByText('Could not save the note. Please try again.')).toBeVisible();
	await expect(page.getByLabel('Note', { exact: true })).toHaveValue('Unsaved draft');
});
