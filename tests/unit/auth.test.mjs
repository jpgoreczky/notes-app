import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
// auth.js validates its config on load; unit tests only use its pure helpers.
process.env.NEON_AUTH_BASE_URL ||= 'http://127.0.0.1:9/neondb/auth';
process.env.NEON_AUTH_COOKIE_SECRET ||= 'unit-test-cookie-secret-0123456789abcdef';
const { authPathFromParams, responseHeadersToCopy } = require('../../auth.js');

test('authPathFromParams joins the Express 5 splat array into an auth path', () => {
	assert.equal(authPathFromParams({ path: ['sign-in', 'email'] }), 'sign-in/email');
	assert.equal(authPathFromParams({ path: ['get-session'] }), 'get-session');
	assert.equal(authPathFromParams({ path: 'sign-out' }), 'sign-out');
});

test('responseHeadersToCopy drops encoding, length and set-cookie headers', () => {
	const headers = new Headers({
		'content-type': 'application/json',
		'content-encoding': 'gzip',
		'content-length': '10',
		'transfer-encoding': 'chunked',
		'set-cookie': 'a=b',
		'cache-control': 'no-store'
	});
	assert.deepEqual(responseHeadersToCopy(headers), [['cache-control', 'no-store'], ['content-type', 'application/json']]);
});
