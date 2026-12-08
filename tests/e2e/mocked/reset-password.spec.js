// US-005a UI: reset a forgotten password with an emailed code (API mocked).
const { test, expect } = require('../fixtures');
const { mockSession, mockAuth } = require('./mock-api');

async function openReset(page) {
	await page.goto('/');
	await page.getByRole('form', { name: 'Log in' }).getByRole('button', { name: 'Forgot password?' }).click();
	const forgot = page.getByRole('form', { name: 'Reset your password' });
	await expect(forgot).toBeVisible();
	const email = forgot.getByLabel('Email');
	await expect(email).toHaveAttribute('type', 'email');
	await expect(email).toHaveAttribute('autocomplete', 'username');
	await email.fill('me@example.com');
	await forgot.getByRole('button', { name: 'Send reset code' }).click();
	return page.getByRole('form', { name: 'Set a new password' });
}

test.beforeEach(async ({ page }) => {
	await mockSession(page, null);
});

test('Forgot password sends a code without revealing whether the account exists', async ({ page }) => {
	const calls = await mockAuth(page, { 'email-otp/send-verification-otp': { json: { success: true } } });
	const reset = await openReset(page);
	await expect(reset).toBeVisible();
	await expect(reset.getByRole('status')).toHaveText('If an account exists for that email, we sent a reset code.');
	expect(calls['email-otp/send-verification-otp'][0]).toEqual({ email: 'me@example.com', type: 'forget-password' });

	const code = reset.getByLabel('Reset code');
	await expect(code).toHaveAttribute('autocomplete', 'one-time-code');
	await expect(code).toHaveAttribute('inputmode', 'numeric');
	await expect(reset.locator('input[type="password"]')).toHaveCount(1);
	const password = reset.getByLabel('New password', { exact: true });
	await expect(password).toHaveAttribute('autocomplete', 'new-password');
	await expect(password).toHaveAttribute('minlength', '8');
	await reset.getByRole('button', { name: 'Show password' }).click();
	await expect(password).toHaveAttribute('type', 'text');
});

test('a wrong code shows an error with a way to get a new code', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of 400/);
	const calls = await mockAuth(page, {
		'email-otp/send-verification-otp': { json: { success: true } },
		'email-otp/reset-password': { status: 400, json: { code: 'INVALID_OTP' } }
	});
	const reset = await openReset(page);
	await reset.getByLabel('Reset code').fill('000000');
	await reset.getByLabel('New password', { exact: true }).fill('new-password-1');
	await reset.getByRole('button', { name: 'Reset password' }).click();
	await expect(reset.getByRole('alert')).toHaveText('This code is invalid or has expired.');

	await reset.getByRole('button', { name: 'Send a new code' }).click();
	await expect(reset.getByRole('status')).toHaveText('If an account exists for that email, we sent a reset code.');
	expect(calls['email-otp/send-verification-otp']).toHaveLength(2);
});

test('a valid code updates the password and returns to the login form', async ({ page }) => {
	const calls = await mockAuth(page, {
		'email-otp/send-verification-otp': { json: { success: true } },
		'email-otp/reset-password': { json: { success: true } }
	});
	const reset = await openReset(page);
	await reset.getByLabel('Reset code').fill('123456');
	await reset.getByLabel('New password', { exact: true }).fill('new-password-1');
	await reset.getByRole('button', { name: 'Reset password' }).click();

	const login = page.getByRole('form', { name: 'Log in' });
	await expect(login).toBeVisible();
	await expect(login.getByRole('status')).toHaveText('Password updated. Please log in.');
	await expect(login.getByLabel('Email')).toHaveValue('me@example.com');
	expect(calls['email-otp/reset-password'][0]).toEqual({ email: 'me@example.com', otp: '123456', password: 'new-password-1' });
});
