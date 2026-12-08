// US-005b UI: delete account confirmation dialog (API mocked).
const { test, expect } = require('../fixtures');
const { USER, mockSession } = require('./mock-api');

async function setup(page, reply) {
	await page.route('**/api/notes**', (route) => route.fulfill({ json: { notes: [], page: 1, pageSize: 10, total: 0, totalPages: 1 } }));
	const session = await mockSession(page);
	const calls = [];
	await page.route('**/api/account/delete', (route) => {
		calls.push(route.request().postDataJSON());
		const result = reply(session);
		return route.fulfill({ status: result.status, ...(result.json && { json: result.json }) });
	});
	await page.goto('/');
	await page.getByRole('banner').getByRole('button', { name: 'Delete account' }).click();
	return { calls, dialog: page.getByRole('dialog', { name: 'Delete your account?' }) };
}

test('the dialog is a modal with Cancel focused, and Cancel closes it', async ({ page }) => {
	const { calls, dialog } = await setup(page, () => ({ status: 204 }));
	await expect(dialog).toBeVisible();
	expect(await dialog.evaluate((el) => el.matches(':modal'))).toBe(true);
	await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
	const confirm = dialog.getByLabel('Type your email to confirm');
	await expect(confirm).toHaveAttribute('type', 'email');
	await expect(confirm).toHaveAttribute('autocomplete', 'off');
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByRole('banner').getByRole('button', { name: 'Delete account' })).toBeFocused();
	expect(calls).toEqual([]);
});

test('a mismatched email shows an error and sends nothing', async ({ page }) => {
	const { calls, dialog } = await setup(page, () => ({ status: 204 }));
	await dialog.getByLabel('Type your email to confirm').fill('someone@else.com');
	await dialog.getByRole('button', { name: 'Delete account' }).click();
	await expect(dialog.getByRole('alert')).toHaveText('Type your account email exactly to confirm.');
	await expect(dialog).toBeVisible();
	expect(calls).toEqual([]);
});

test('confirming deletes the account and shows the login form with a message', async ({ page }) => {
	const { calls, dialog } = await setup(page, (session) => { session.user = null; return { status: 204 }; });
	await dialog.getByLabel('Type your email to confirm').fill(USER.email);
	await dialog.getByRole('button', { name: 'Delete account' }).click();
	await expect(dialog).toBeHidden();
	const login = page.getByRole('form', { name: 'Log in' });
	await expect(login).toBeVisible();
	await expect(login.getByRole('status')).toHaveText('Your account was deleted.');
	expect(calls).toEqual([{ email: USER.email }]);
});

test('a server failure keeps the dialog open with an error', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of 502/);
	const { dialog } = await setup(page, () => ({ status: 502, json: { error: 'Could not delete your account. Please try again.' } }));
	await dialog.getByLabel('Type your email to confirm').fill(USER.email);
	await dialog.getByRole('button', { name: 'Delete account' }).click();
	await expect(dialog.getByRole('alert')).toHaveText('Could not delete your account. Please try again.');
	await expect(dialog).toBeVisible();
});

test('a network failure keeps the dialog open with an error', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/ERR_CONNECTION_RESET/);
	const { dialog } = await setup(page, () => ({ status: 204 }));
	await page.route('**/api/account/delete', (route) => route.abort('connectionreset'));
	await dialog.getByLabel('Type your email to confirm').fill(USER.email);
	await dialog.getByRole('button', { name: 'Delete account' }).click();
	await expect(dialog.getByRole('alert')).toHaveText('Could not delete your account. Please try again.');
	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'Delete account' })).toBeEnabled();
});
