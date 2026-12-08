// US-004 end to end against the Neon "test" branch: real sign-up, code, and session.
const { test, expect } = require('../fixtures');
const { PASSWORD, uniqueEmail, setOtp, createSignedInUser } = require('./helpers');

test('sign up, verify with the emailed code, and stay signed in after reload', async ({ page, context }) => {
	const email = uniqueEmail('ui');
	await page.goto('/');
	await page.getByRole('button', { name: 'Sign up' }).click();
	const signUp = page.getByRole('form', { name: 'Create an account' });
	await signUp.getByLabel('Email').fill(email);
	await signUp.getByLabel('Password', { exact: true }).fill(PASSWORD);
	await signUp.getByRole('button', { name: 'Create account' }).click();

	const verify = page.getByRole('form', { name: 'Verify your email' });
	await expect(verify).toBeVisible();
	const code = await setOtp(email, 'email-verification');
	await verify.getByLabel('Verification code').fill(code);
	await verify.getByRole('button', { name: 'Verify' }).click();
	await expect(page.locator('#app-view')).toBeVisible();

	await page.reload();
	await expect(page.locator('#app-view')).toBeVisible();
	await expect(page.locator('#auth-view')).toBeHidden();

	// A persistent cookie (with an expiry) survives a browser restart; a session cookie would not.
	const sessionCookie = (await context.cookies()).find((cookie) => cookie.name.includes('session_token'));
	expect(sessionCookie.httpOnly).toBe(true);
	expect(sessionCookie.expires).toBeGreaterThan(Date.now() / 1000 + 24 * 60 * 60);
});

test('logging in with the right password shows notes; a wrong one shows an error', async ({ page, request, consoleErrors }) => {
	consoleErrors.allow(/status of 401/);
	const user = await createSignedInUser(request, 'uilogin');
	await page.goto('/');
	const form = page.getByRole('form', { name: 'Log in' });
	await form.getByLabel('Email').fill(user.email);
	await form.getByLabel('Password', { exact: true }).fill('not-the-password');
	await form.getByRole('button', { name: 'Log in' }).click();
	await expect(form.getByRole('alert')).toHaveText('Incorrect email or password.');

	await form.getByLabel('Password', { exact: true }).fill(PASSWORD);
	await form.getByRole('button', { name: 'Log in' }).click();
	await expect(page.locator('#app-view')).toBeVisible();
});
