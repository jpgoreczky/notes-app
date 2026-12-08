// Failed session, log out and save requests are reported, not treated as success.
const { test, expect } = require('../fixtures');
const { mockSession, mockAuth } = require('./mock-api');

const EMPTY = { notes: [], page: 1, pageSize: 10, total: 0, totalPages: 1 };

test('a 500 from /api/session keeps the editor and does not show the login form', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of (401|500)|Session check failed/);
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
	consoleErrors.allow(/status of 500|Session check failed/);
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

test('a network failure while saving a note shows the server alert and keeps the draft', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/ERR_CONNECTION_RESET|Saving the note failed/);
	await page.route('**/api/notes**', (route) => route.request().method() === 'POST'
		? route.abort('connectionreset')
		: route.fulfill({ json: EMPTY }));
	await mockSession(page);
	await page.goto('/');
	await page.getByLabel('Title', { exact: true }).fill('Draft title');
	await page.getByLabel('Note', { exact: true }).fill('Unsaved draft');
	await page.getByRole('button', { name: 'Save note' }).click();
	await expect(page.getByRole('alert').filter({ hasText: "Can't reach the server" })).toBeVisible();
	await expect(page.getByLabel('Note', { exact: true })).toHaveValue('Unsaved draft');
});
