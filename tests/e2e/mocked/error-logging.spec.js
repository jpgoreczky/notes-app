// Failures that have no visible fallback of their own are still logged, so outages and
// code bugs can be told apart in the console.
const { test, expect } = require('../fixtures');
const { mockSession, mockAuth } = require('./mock-api');

const EMPTY = { notes: [], page: 1, pageSize: 10, total: 0, totalPages: 1 };
const logged = (consoleErrors, text) => consoleErrors.errors.some((line) => line.includes(text));

test('a failed tags load is logged', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of 500|Loading tags returned 500/);
	await page.route('**/api/notes**', (route) => route.fulfill({ json: EMPTY }));
	await mockSession(page);
	await page.route('**/api/tags', (route) => route.fulfill({ status: 500, json: { error: 'down' } }));
	await page.goto('/');
	await expect.poll(() => logged(consoleErrors, 'Loading tags returned 500')).toBe(true);
});

test('a tags response that is not JSON is logged, not an unhandled rejection', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/Loading tags failed/);
	await page.route('**/api/notes**', (route) => route.fulfill({ json: EMPTY }));
	await mockSession(page);
	await page.route('**/api/tags', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '<html>' }));
	await page.goto('/');
	await expect.poll(() => logged(consoleErrors, 'Loading tags failed')).toBe(true);
});

test('a failed session check is logged', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of 500|Session check failed/);
	await page.route('**/api/session', (route) => route.fulfill({ status: 500, json: { error: 'down' } }));
	await page.goto('/');
	await expect.poll(() => logged(consoleErrors, 'Session check failed')).toBe(true);
});

test('a network failure on an auth request is logged', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/ERR_CONNECTION_RESET|Auth request sign-in\/email failed/);
	await mockSession(page, null);
	await mockAuth(page);
	await page.route('**/api/auth/sign-in/email', (route) => route.abort('connectionreset'));
	await page.goto('/');
	const form = page.getByRole('form', { name: 'Log in' });
	await form.getByLabel('Email').fill('me@example.com');
	await form.getByLabel('Password', { exact: true }).fill('password-123');
	await form.getByRole('button', { name: 'Log in' }).click();
	await expect.poll(() => logged(consoleErrors, 'Auth request sign-in/email failed')).toBe(true);
});
