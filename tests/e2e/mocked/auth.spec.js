// US-004 UI: sign-up, login and email-code verification (API mocked).
const { test, expect } = require('../fixtures');
const { USER, mockSession, mockAuth } = require('./mock-api');

async function mockEmptyNotes(page) {
	await page.route('**/api/notes**', (route) => route.fulfill({ json: { notes: [], page: 1, pageSize: 10, total: 0, totalPages: 1 } }));
}

test.beforeEach(async ({ page }) => {
	await mockEmptyNotes(page);
});

test('signed out: shows the login form, not the notes UI', async ({ page }) => {
	await mockSession(page, null);
	await page.goto('/');
	const form = page.getByRole('form', { name: 'Log in' });
	await expect(form).toBeVisible();
	await expect(page.locator('#app-view')).toBeHidden();

	const email = form.getByLabel('Email');
	await expect(email).toHaveAttribute('type', 'email');
	await expect(email).toHaveAttribute('autocomplete', 'username');
	await expect(email).toHaveAttribute('spellcheck', 'false');
	await expect(email).toHaveAttribute('required', '');
	const password = form.getByLabel('Password', { exact: true });
	await expect(password).toHaveAttribute('type', 'password');
	await expect(password).toHaveAttribute('autocomplete', 'current-password');
	await expect(password).toHaveAttribute('required', '');
	await expect(form.getByRole('button', { name: 'Log in' })).toHaveAttribute('type', 'submit');
});

test('switching to sign-up shows one new-password field with an 8-character minimum', async ({ page }) => {
	await mockSession(page, null);
	await page.goto('/');
	await page.getByRole('button', { name: 'Sign up' }).click();
	const form = page.getByRole('form', { name: 'Create an account' });
	await expect(form).toBeVisible();
	await expect(page.getByRole('form', { name: 'Log in' })).toBeHidden();
	await expect(form.locator('input[type="password"]')).toHaveCount(1);
	const password = form.getByLabel('Password', { exact: true });
	await expect(password).toHaveAttribute('autocomplete', 'new-password');
	await expect(password).toHaveAttribute('minlength', '8');
	await expect(form.getByText('At least 8 characters')).toBeVisible();
	await expect(form.getByRole('button', { name: 'Create account' })).toBeVisible();

	await form.getByRole('button', { name: 'Log in' }).click();
	await expect(page.getByRole('form', { name: 'Log in' })).toBeVisible();
});

test('Show password toggles the field between hidden and visible', async ({ page }) => {
	await mockSession(page, null);
	await page.goto('/');
	const form = page.getByRole('form', { name: 'Log in' });
	const password = form.getByLabel('Password', { exact: true });
	const toggle = form.getByRole('button', { name: 'Show password' });
	await expect(toggle).toHaveAttribute('aria-pressed', 'false');
	await toggle.click();
	await expect(password).toHaveAttribute('type', 'text');
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');
	await toggle.click();
	await expect(password).toHaveAttribute('type', 'password');
});

test('wrong credentials show an inline error, not a dialog', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of 401/);
	await mockSession(page, null);
	await mockAuth(page, { 'sign-in/email': { status: 401, json: { code: 'INVALID_EMAIL_OR_PASSWORD' } } });
	page.on('dialog', () => { throw new Error('unexpected dialog'); });
	await page.goto('/');
	const form = page.getByRole('form', { name: 'Log in' });
	await form.getByLabel('Email').fill('me@example.com');
	await form.getByLabel('Password', { exact: true }).fill('wrong-password');
	await form.getByRole('button', { name: 'Log in' }).click();
	await expect(form.getByRole('alert')).toHaveText('Incorrect email or password.');
	await expect(page.locator('#app-view')).toBeHidden();
});

test('sign-up leads to the code step without logging in', async ({ page }) => {
	await mockSession(page, null);
	const calls = await mockAuth(page, { 'sign-up/email': { json: { user: { email: 'new@example.com' } } } });
	await page.goto('/');
	await page.getByRole('button', { name: 'Sign up' }).click();
	const signUp = page.getByRole('form', { name: 'Create an account' });
	await signUp.getByLabel('Email').fill('new@example.com');
	await signUp.getByLabel('Password', { exact: true }).fill('long-enough-1');
	await signUp.getByRole('button', { name: 'Create account' }).click();

	const verify = page.getByRole('form', { name: 'Verify your email' });
	await expect(verify).toBeVisible();
	await expect(verify.getByText('We sent a 6-digit code to new@example.com.')).toBeVisible();
	const code = verify.getByLabel('Verification code');
	await expect(code).toHaveAttribute('type', 'text');
	await expect(code).toHaveAttribute('inputmode', 'numeric');
	await expect(code).toHaveAttribute('autocomplete', 'one-time-code');
	await expect(code).toHaveAttribute('pattern', '\\d{6}');
	await expect(page.locator('#app-view')).toBeHidden();
	expect(calls['sign-up/email'][0]).toEqual({ email: 'new@example.com', password: 'long-enough-1', name: 'new@example.com' });
});

test('a wrong code shows an error and Resend code sends a new one', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of 400/);
	await mockSession(page, null);
	const calls = await mockAuth(page, {
		'sign-up/email': { json: {} },
		'email-otp/verify-email': { status: 400, json: { code: 'INVALID_OTP' } },
		'email-otp/send-verification-otp': { json: { success: true } }
	});
	await page.goto('/');
	await page.getByRole('button', { name: 'Sign up' }).click();
	const signUp = page.getByRole('form', { name: 'Create an account' });
	await signUp.getByLabel('Email').fill('new@example.com');
	await signUp.getByLabel('Password', { exact: true }).fill('long-enough-1');
	await signUp.getByRole('button', { name: 'Create account' }).click();

	const verify = page.getByRole('form', { name: 'Verify your email' });
	await verify.getByLabel('Verification code').fill('000000');
	await verify.getByRole('button', { name: 'Verify' }).click();
	await expect(verify.getByRole('alert')).toHaveText('That code is incorrect or has expired.');

	await verify.getByRole('button', { name: 'Resend code' }).click();
	await expect(verify.getByRole('status')).toHaveText('We sent a new code to new@example.com.');
	expect(calls['email-otp/send-verification-otp'][0]).toEqual({ email: 'new@example.com', type: 'email-verification' });
});

test('the correct code shows the notes UI without a page reload', async ({ page }) => {
	const session = await mockSession(page, null);
	await mockAuth(page, {
		'sign-up/email': { json: {} },
		'email-otp/verify-email': () => { session.user = USER; return { json: { status: true } }; }
	});
	await page.goto('/');
	await page.evaluate(() => { window.__samePage = true; });
	await page.getByRole('button', { name: 'Sign up' }).click();
	const signUp = page.getByRole('form', { name: 'Create an account' });
	await signUp.getByLabel('Email').fill(USER.email);
	await signUp.getByLabel('Password', { exact: true }).fill('long-enough-1');
	await signUp.getByRole('button', { name: 'Create account' }).click();
	const verify = page.getByRole('form', { name: 'Verify your email' });
	await verify.getByLabel('Verification code').fill('123456');
	await verify.getByRole('button', { name: 'Verify' }).click();

	await expect(page.locator('#app-view')).toBeVisible();
	await expect(page.locator('#auth-view')).toBeHidden();
	expect(await page.evaluate(() => window.__samePage)).toBe(true);
});

test('logging in with an unverified email opens the code step', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of 403/);
	await mockSession(page, null);
	await mockAuth(page, { 'sign-in/email': { status: 403, json: { code: 'EMAIL_NOT_VERIFIED' } } });
	await page.goto('/');
	const form = page.getByRole('form', { name: 'Log in' });
	await form.getByLabel('Email').fill('new@example.com');
	await form.getByLabel('Password', { exact: true }).fill('long-enough-1');
	await form.getByRole('button', { name: 'Log in' }).click();
	const verify = page.getByRole('form', { name: 'Verify your email' });
	await expect(verify).toBeVisible();
	await expect(verify.getByRole('alert')).toHaveText('Please verify your email first. We sent a new code to new@example.com.');
});

test('signed in: shows the notes UI', async ({ page }) => {
	await mockSession(page);
	await page.goto('/');
	await expect(page.locator('#app-view')).toBeVisible();
	await expect(page.locator('#auth-view')).toBeHidden();
});
