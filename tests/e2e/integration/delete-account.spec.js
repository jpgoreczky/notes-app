// US-005b end to end on the test branch: real Neon API deletion.
const { test, expect } = require('../fixtures');
const { PASSWORD, createSignedInUser, findUser, postWithRetry, pool } = require('./helpers');

test('deleting the account removes notes and the user, and ends every session', async ({ page, playwright, baseURL, consoleErrors }) => {
	consoleErrors.allow(/status of 401/);
	const user = await createSignedInUser(page.request, 'delete');
	await page.request.post('/api/notes', { data: { title: 'Doomed', body: 'Will be deleted' } });
	// Same account signed in on "another device".
	const otherDevice = await playwright.request.newContext({ baseURL });
	try {
		await postWithRetry(otherDevice, '/api/auth/sign-in/email', { email: user.email, password: PASSWORD });
		expect((await otherDevice.get('/api/session').then((r) => r.json())).user.id).toBe(user.id);

		const wrong = await page.request.post('/api/account/delete', { data: { email: 'nope@example.com' } });
		expect(wrong.status()).toBe(400);

		await page.goto('/');
		await page.getByRole('banner').getByRole('button', { name: 'Delete account' }).click();
		const dialog = page.getByRole('dialog', { name: 'Delete your account?' });
		await dialog.getByLabel('Type your email to confirm').fill(user.email);
		await dialog.getByRole('button', { name: 'Delete account' }).click();
		await expect(page.getByRole('form', { name: 'Log in' }).getByRole('status')).toHaveText('Your account was deleted.');

		expect(await findUser(user.email)).toBeUndefined();
		const { rows } = await pool.query('SELECT count(*)::int AS n FROM notes WHERE user_id = $1', [user.id]);
		expect(rows[0].n).toBe(0);
		expect(await otherDevice.get('/api/session').then((r) => r.json())).toEqual({ user: null });
		const signIn = await postWithRetry(page.request, '/api/auth/sign-in/email', { email: user.email, password: PASSWORD });
		expect(signIn.status()).toBe(401);
	} finally {
		await otherDevice.dispose();
	}
});

test('POST /api/account/delete requires a session', async ({ request }) => {
	const response = await request.post('/api/account/delete', { data: { email: 'x@example.com' } });
	expect(response.status()).toBe(401);
});
