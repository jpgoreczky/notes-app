// US-005a end to end: reset with a code, old password stops working, other sessions end.
const { test, expect } = require('../fixtures');
const { PASSWORD, setOtp, createSignedInUser, postWithRetry } = require('./helpers');

test('reset password with an emailed code', async ({ page, playwright, baseURL, consoleErrors }) => {
	consoleErrors.allow(/status of 401/);
	// "Another device" that is signed in before the reset.
	const otherDevice = await playwright.request.newContext({ baseURL });
	try {
		const user = await createSignedInUser(otherDevice, 'reset');
		expect((await otherDevice.get('/api/session').then((r) => r.json())).user.id).toBe(user.id);

		await page.goto('/');
		await page.getByRole('button', { name: 'Forgot password?' }).click();
		const forgot = page.getByRole('form', { name: 'Reset your password' });
		await forgot.getByLabel('Email').fill(user.email);
		await forgot.getByRole('button', { name: 'Send reset code' }).click();

		const reset = page.getByRole('form', { name: 'Set a new password' });
		await expect(reset.getByRole('status')).toBeVisible();
		const code = await setOtp(user.email, 'forget-password');
		await reset.getByLabel('Reset code').fill(code);
		await reset.getByLabel('New password', { exact: true }).fill('brand-new-password-1');
		await reset.getByRole('button', { name: 'Reset password' }).click();
		await expect(page.getByRole('form', { name: 'Log in' }).getByRole('status')).toHaveText('Password updated. Please log in.');

		// Every existing session ended.
		expect(await otherDevice.get('/api/session').then((r) => r.json())).toEqual({ user: null });
		expect((await otherDevice.get('/api/notes')).status()).toBe(401);

		const oldPassword = await postWithRetry(page.request, '/api/auth/sign-in/email', { email: user.email, password: PASSWORD });
		expect(oldPassword.status()).toBe(401);
		const newPassword = await postWithRetry(page.request, '/api/auth/sign-in/email', { email: user.email, password: 'brand-new-password-1' });
		expect(newPassword.status()).toBe(200);
	} finally {
		await otherDevice.dispose();
	}
});
