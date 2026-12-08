// The mocked server's Neon Auth URL is unreachable: an auth outage must be a server
// error, not "signed out" (which would drop the user to the login form).
const { test, expect } = require('../fixtures');

test('notes API returns 5xx, not 401, when Neon Auth cannot be reached', async ({ request }) => {
	const notes = await request.get('/api/notes');
	expect(notes.status()).toBeGreaterThanOrEqual(500);
	const session = await request.get('/api/session');
	expect(session.status()).toBeGreaterThanOrEqual(500);
});
