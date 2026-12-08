// US-005 UI: header shows the signed-in email and logs out (API mocked).
const { test, expect } = require('../fixtures');
const { USER, mockSession, mockAuth } = require('./mock-api');

test('header shows the email and Log out returns to the login form', async ({ page }) => {
	await page.route('**/api/notes**', (route) => route.fulfill({ json: { notes: [], page: 1, pageSize: 10, total: 0, totalPages: 1 } }));
	const session = await mockSession(page);
	const calls = await mockAuth(page, { 'sign-out': () => { session.user = null; return { json: { success: true } }; } });
	await page.goto('/');

	const header = page.getByRole('banner');
	await expect(header.getByText(USER.email)).toBeVisible();
	const logOut = header.getByRole('button', { name: 'Log out' });
	await expect(logOut).toHaveAttribute('type', 'button');

	await logOut.click();
	await expect(page.getByRole('form', { name: 'Log in' })).toBeVisible();
	await expect(page.locator('#app-view')).toBeHidden();
	await expect(header.getByText(USER.email)).toBeHidden();
	expect(calls['sign-out']).toHaveLength(1);
});

test('the account area is hidden while signed out', async ({ page }) => {
	await mockSession(page, null);
	await page.goto('/');
	await expect(page.getByRole('banner').getByRole('button', { name: 'Log out' })).toBeHidden();
});
