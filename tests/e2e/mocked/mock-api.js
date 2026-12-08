// Route mocks for UI tests. Every /api/* call is answered here, never by a server.
const USER = { id: 'user-1', email: 'me@example.com' };

// Mocks /api/session. `session.user` can be changed by a test (e.g. after verifying).
async function mockSession(page, user = USER) {
	const session = { user };
	await page.route('**/api/session', (route) => route.fulfill({ json: { user: session.user } }));
	// Default: no tags. Tests that need tags register their own route (later routes win).
	await page.route('**/api/tags', (route) => route.fulfill({ json: [] }));
	return session;
}

// Mocks /api/auth/<path> with { status, json }; records request bodies per path.
async function mockAuth(page, responses = {}) {
	const calls = {};
	await page.route('**/api/auth/**', async (route) => {
		const path = new URL(route.request().url()).pathname.replace('/api/auth/', '');
		(calls[path] ||= []).push(route.request().postDataJSON());
		const reply = typeof responses[path] === 'function' ? responses[path]() : responses[path];
		await route.fulfill(reply ? { status: reply.status || 200, json: reply.json ?? {} } : { status: 404, json: { message: 'not mocked' } });
	});
	return calls;
}

module.exports = { USER, mockSession, mockAuth };
