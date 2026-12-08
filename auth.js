// Neon Auth (Managed Better Auth) for Express:
// - authProxy forwards /api/auth/* to the branch's Neon Auth server, so session
//   cookies are first-party, HttpOnly cookies on this app's origin.
// - getUser() verifies the current request's session (read from authContext's
//   AsyncLocalStorage) and returns { id, email } or null; it throws if Neon Auth fails.
const { AsyncLocalStorage } = require('node:async_hooks');
const { Readable } = require('node:stream');
const { createAuthServer, handleAuthProxyRequest } = require('@neon/auth/server');

const baseUrl = process.env.NEON_AUTH_BASE_URL;
const cookieSecret = process.env.NEON_AUTH_COOKIE_SECRET;
if (!baseUrl) throw new Error('NEON_AUTH_BASE_URL is not set. Run `neon env pull`.');
if (!cookieSecret || cookieSecret.length < 32) throw new Error('NEON_AUTH_COOKIE_SECRET must be set (32+ characters). Generate one with `openssl rand -base64 32`.');

// Same cookie settings for the proxy and the server client (their defaults differ).
const cookieConfig = { baseUrl, cookieSecret, sameSite: 'lax' };

// Express 5 returns a named splat (/*path) as an array of segments.
function authPathFromParams(params) {
	return Array.isArray(params.path) ? params.path.join('/') : String(params.path || '');
}

// fetch() has already decompressed the body and Set-Cookie is copied separately.
const SKIPPED_RESPONSE_HEADERS = new Set(['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie']);
function responseHeadersToCopy(headers) {
	return [...headers].filter(([name]) => !SKIPPED_RESPONSE_HEADERS.has(name.toLowerCase()));
}

function origin(req) {
	return `${req.protocol}://${req.get('host')}`;
}

function toWebRequest(req) {
	const headers = new Headers();
	for (const [name, value] of Object.entries(req.headers)) {
		for (const item of [].concat(value)) headers.append(name, item);
	}
	const hasBody = !['GET', 'HEAD'].includes(req.method);
	return new Request(new URL(req.originalUrl, origin(req)), {
		method: req.method,
		headers,
		body: hasBody ? Readable.toWeb(req) : undefined,
		duplex: hasBody ? 'half' : undefined
	});
}

// Mount before express.json(): the proxy streams the raw request body upstream.
async function authProxy(req, res, next) {
	try {
		const response = await handleAuthProxyRequest({ ...cookieConfig, request: toWebRequest(req), path: authPathFromParams(req.params) });
		res.status(response.status);
		for (const [name, value] of responseHeadersToCopy(response.headers)) res.setHeader(name, value);
		for (const cookie of response.headers.getSetCookie()) res.append('Set-Cookie', cookie);
		res.send(Buffer.from(await response.arrayBuffer()));
	} catch (error) {
		next(error);
	}
}

// createAuthServer reads cookies and writes refreshed ones through the current request.
const requestStore = new AsyncLocalStorage();
function authContext(req, res, next) {
	requestStore.run({ req, res }, next);
}

const authServer = createAuthServer({
	...cookieConfig,
	context: () => {
		const { req, res } = requestStore.getStore();
		return {
			getCookies: () => req.headers.cookie || '',
			setCookie: (name, value, options = {}) => {
				const { maxAge, ...rest } = options;
				res.cookie(name, value, { ...rest, ...(maxAge !== undefined && { maxAge: maxAge * 1000 }) });
			},
			getHeader: (name) => req.get(name) ?? null,
			getOrigin: () => req.get('origin') || origin(req),
			getFramework: () => 'express'
		};
	}
});

// Always asks Neon Auth (skips the signed session_data cookie cache), so a session
// ended by sign-out, password reset or account deletion stops working everywhere
// at once instead of up to 5 minutes later. Costs one upstream call per request.
async function getUser() {
	const { data, error } = await authServer.getSession({ query: { disableCookieCache: 'true' } });
	// "No session" is data: null with no error. A real error (Neon Auth unreachable,
	// timeout, 5xx) must not look like "signed out", so let it become a 500.
	if (error) throw new Error(`Neon Auth session check failed: ${error.message || error.status || 'unknown error'}`);
	const user = data?.user;
	return user ? { id: user.id, email: user.email } : null;
}

module.exports = { authProxy, authContext, authServer, getUser, authPathFromParams, responseHeadersToCopy };
