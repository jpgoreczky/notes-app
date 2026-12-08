// US-001: the server can verify a Neon Auth session and get the current user's id.
const { test, expect } = require('../fixtures');
const { PASSWORD, uniqueEmail, setOtp, findUser, createSignedInUser, pool } = require('./helpers');

test.afterAll(() => pool.end());

test('GET /api/session returns user null when signed out', async ({ request }) => {
	const response = await request.get('/api/session');
	expect(response.status()).toBe(200);
	expect(await response.json()).toEqual({ user: null });
});

test('sign-up, email code verification, and session through the app proxy', async ({ request }) => {
	const email = uniqueEmail('verify');
	const signUp = await request.post('/api/auth/sign-up/email', { data: { email, password: PASSWORD, name: email } });
	expect(signUp.status()).toBe(200);
	expect((await request.get('/api/session').then((r) => r.json())).user).toBeNull();

	const code = await setOtp(email, 'email-verification');
	const verify = await request.post('/api/auth/email-otp/verify-email', { data: { email, otp: code } });
	expect(verify.status()).toBe(200);

	const sessionCookie = verify.headers()['set-cookie'] || '';
	expect(sessionCookie).toMatch(/HttpOnly/i);
	expect(sessionCookie).toMatch(/SameSite=Lax/i);

	const user = await findUser(email);
	const session = await request.get('/api/session').then((r) => r.json());
	expect(session).toEqual({ user: { id: user.id, email } });
});

test('signing out through the proxy ends the server session', async ({ request }) => {
	const user = await createSignedInUser(request, 'signout');
	expect((await request.get('/api/session').then((r) => r.json())).user.id).toBe(user.id);

	const signOut = await request.post('/api/auth/sign-out', { data: {} });
	expect(signOut.ok()).toBe(true);
	expect(await request.get('/api/session').then((r) => r.json())).toEqual({ user: null });
});

test('wrong password is rejected by the proxy', async ({ request }) => {
	const user = await createSignedInUser(request, 'wrongpw');
	await request.post('/api/auth/sign-out', { data: {} });
	const response = await request.post('/api/auth/sign-in/email', { data: { email: user.email, password: 'not-the-password' } });
	expect(response.status()).toBe(401);
});
