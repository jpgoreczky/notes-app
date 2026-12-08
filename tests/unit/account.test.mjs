import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { deleteAuthUser, deleteAccount } = require('../../account.js');

const config = { apiKey: 'key-123', projectId: 'proj-1', branchId: 'br-1' };

test('deleteAuthUser calls the Neon API DELETE endpoint with the bearer key', async () => {
	const calls = [];
	const fetchFn = async (url, options) => { calls.push({ url, options }); return new Response(null, { status: 204 }); };
	await deleteAuthUser('user-9', { ...config, fetchFn });
	assert.equal(calls[0].url, 'https://console.neon.tech/api/v2/projects/proj-1/branches/br-1/auth/users/user-9');
	assert.equal(calls[0].options.method, 'DELETE');
	assert.equal(calls[0].options.headers.Authorization, 'Bearer key-123');
});

test('deleteAuthUser throws on a non-2xx response without leaking the key', async () => {
	const fetchFn = async () => new Response('nope', { status: 500 });
	await assert.rejects(deleteAuthUser('user-9', { ...config, fetchFn }), (error) => {
		assert.match(error.message, /500/);
		assert.doesNotMatch(error.message, /key-123/);
		return true;
	});
});

// failOn maps a statement name (first three words) to the error it throws.
function fakeDb({ failCommit = false, failOn = {} } = {}) {
	const queries = [];
	const poolQueries = [];
	const released = [];
	const name = (sql) => sql.trim().split(/\s+/).slice(0, 3).join(' ');
	const client = {
		query: async (sql) => {
			queries.push(name(sql));
			if (failCommit && name(sql) === 'COMMIT') throw new Error('connection lost');
			if (failOn[name(sql)]) throw failOn[name(sql)];
			return { rowCount: 2 };
		},
		release(error) { released.push(error); }
	};
	const pool = {
		connect: async () => client,
		query: async (sql, params) => { poolQueries.push({ sql: name(sql), params }); return { rowCount: 0 }; }
	};
	return { queries, poolQueries, released, pool };
}

const user = { id: 'user-9', email: 'Me@Example.com' };

test('deleteAccount rejects a wrong confirmation email and touches nothing', async () => {
	const db = fakeDb();
	const result = await deleteAccount({ user, confirmEmail: 'other@example.com', pool: db.pool, config, deleteUser: async () => { throw new Error('should not run'); } });
	assert.deepEqual(result, { status: 400, error: 'The email does not match your account.' });
	assert.deepEqual(db.queries, []);
});

test('deleteAccount deletes notes, then the auth user, then commits (email match ignores case)', async () => {
	const db = fakeDb();
	const deleted = [];
	const result = await deleteAccount({ user, confirmEmail: ' me@example.com ', pool: db.pool, config, deleteUser: async (id) => { deleted.push(id); } });
	assert.deepEqual(result, { status: 204 });
	assert.deepEqual(db.queries, ['BEGIN', 'DELETE FROM notes', 'COMMIT']);
	assert.deepEqual(deleted, ['user-9']);
	assert.deepEqual(db.poolQueries, [{ sql: 'DELETE FROM notes', params: ['user-9'] }]);
});

test('deleteAccount still removes the notes when COMMIT fails after the auth user is deleted', async () => {
	const db = fakeDb({ failCommit: true });
	const result = await deleteAccount({ user, confirmEmail: 'me@example.com', pool: db.pool, config, deleteUser: async () => {} });
	assert.deepEqual(result, { status: 204 });
	assert.deepEqual(db.poolQueries, [{ sql: 'DELETE FROM notes', params: ['user-9'] }]);
	assert.equal(db.released[0]?.message, 'connection lost');
});

test('deleteAccount rolls back the notes when the Neon API call fails', async () => {
	const db = fakeDb();
	const result = await deleteAccount({ user, confirmEmail: 'me@example.com', pool: db.pool, config, deleteUser: async () => { throw new Error('Neon API returned 500'); } });
	assert.deepEqual(result, { status: 502, error: 'Could not delete your account. Please try again.' });
	assert.deepEqual(db.queries, ['BEGIN', 'DELETE FROM notes', 'ROLLBACK']);
	assert.deepEqual(db.poolQueries, []);
});

test('deleteAccount returns 503 when no API key is configured', async () => {
	const db = fakeDb();
	const result = await deleteAccount({ user, confirmEmail: 'me@example.com', pool: db.pool, config: { ...config, apiKey: '' } });
	assert.deepEqual(result, { status: 503, error: 'Account deletion is not available.' });
	assert.deepEqual(db.queries, []);
});

test('a failing notes DELETE is rolled back, the client released, and the original error rethrown', async () => {
	const original = new Error('statement timeout');
	const db = fakeDb({ failOn: { 'DELETE FROM notes': original } });
	await assert.rejects(
		deleteAccount({ user, confirmEmail: 'me@example.com', pool: db.pool, config, deleteUser: async () => { throw new Error('should not run'); } }),
		(error) => error === original
	);
	assert.deepEqual(db.queries, ['BEGIN', 'DELETE FROM notes', 'ROLLBACK']);
	// Rolled back cleanly, so the connection is healthy and goes back to the pool.
	assert.deepEqual(db.released, [undefined]);
	assert.deepEqual(db.poolQueries, []);
});

test('a failing BEGIN still releases the client and rethrows the original error', async () => {
	const original = new Error('connection reset');
	const db = fakeDb({ failOn: { BEGIN: original, ROLLBACK: new Error('no connection') } });
	await assert.rejects(
		deleteAccount({ user, confirmEmail: 'me@example.com', pool: db.pool, config, deleteUser: async () => {} }),
		(error) => error === original
	);
	assert.equal(db.released.length, 1);
	// ROLLBACK failed too: the broken connection is destroyed, not reused.
	assert.equal(db.released[0]?.message, 'no connection');
});

test('when the Neon API fails and ROLLBACK also fails, the client is destroyed and the 502 is kept', async () => {
	const db = fakeDb({ failOn: { ROLLBACK: new Error('connection lost') } });
	const result = await deleteAccount({ user, confirmEmail: 'me@example.com', pool: db.pool, config, deleteUser: async () => { throw new Error('Neon API returned 500'); } });
	assert.deepEqual(result, { status: 502, error: 'Could not delete your account. Please try again.' });
	assert.equal(db.released.length, 1);
	assert.equal(db.released[0]?.message, 'connection lost');
});

// Bodies the real Neon API returned for a DELETE auth user 404.
const wrongProject404 = '{"request_id":"x","code":"","message":"project not found"}';
const missingUser404 = '{"request_id":"x","code":"","message":"request failed"}';
const neonFetch = (status, body) => async () => new Response(body, { status });
const realDeleteUser = (fetchFn) => (id) => deleteAuthUser(id, { ...config, fetchFn });

test('deleteAuthUser rejects a wrong-project 404 with the status and body, without the key', async () => {
	await assert.rejects(deleteAuthUser('user-9', { ...config, fetchFn: neonFetch(404, wrongProject404) }), (error) => {
		assert.match(error.message, /404/);
		assert.match(error.message, /project not found/);
		assert.doesNotMatch(error.message, /key-123/);
		return true;
	});
});

test('deleteAccount returns 502 and rolls back when the Neon API answers a wrong-project 404', async () => {
	const db = fakeDb();
	const lines = [];
	const original = console.error;
	console.error = (...args) => lines.push(args.join(' '));
	let result;
	try {
		result = await deleteAccount({ user, confirmEmail: 'me@example.com', pool: db.pool, config, deleteUser: realDeleteUser(neonFetch(404, wrongProject404)) });
	} finally {
		console.error = original;
	}
	assert.deepEqual(result, { status: 502, error: 'Could not delete your account. Please try again.' });
	assert.deepEqual(db.queries, ['BEGIN', 'DELETE FROM notes', 'ROLLBACK']);
	assert.deepEqual(db.poolQueries, []);
	assert.ok(lines.some((line) => /user-9/.test(line) && /404/.test(line) && /project not found/.test(line)), lines.join('\n'));
});

test('a missing-user 404 is not treated as already deleted: 502 and rollback', async () => {
	const db = fakeDb();
	const original = console.error;
	console.error = () => {};
	let result;
	try {
		result = await deleteAccount({ user, confirmEmail: 'me@example.com', pool: db.pool, config, deleteUser: realDeleteUser(neonFetch(404, missingUser404)) });
	} finally {
		console.error = original;
	}
	assert.deepEqual(result, { status: 502, error: 'Could not delete your account. Please try again.' });
	assert.deepEqual(db.queries, ['BEGIN', 'DELETE FROM notes', 'ROLLBACK']);
	assert.deepEqual(db.poolQueries, []);
});

// Every failure path must log the user id, so leftover data can be traced.
async function logsFor(options) {
	const lines = [];
	const original = console.error;
	console.error = (...args) => lines.push(args.join(' '));
	try {
		await deleteAccount({ user, confirmEmail: 'me@example.com', config, ...options }).catch(() => {});
	} finally {
		console.error = original;
	}
	return lines;
}

test('failure logs name the user id on every path', async () => {
	const apiFails = await logsFor({ pool: fakeDb().pool, deleteUser: async () => { throw new Error('Neon API returned 500'); } });
	const rollbackFails = await logsFor({ pool: fakeDb({ failOn: { ROLLBACK: new Error('gone') } }).pool, deleteUser: async () => { throw new Error('timeout'); } });
	const commitFails = await logsFor({ pool: fakeDb({ failCommit: true }).pool, deleteUser: async () => {} });
	const cleanupDb = fakeDb();
	cleanupDb.pool.query = async () => { throw new Error('cleanup broke'); };
	const cleanupFails = await logsFor({ pool: cleanupDb.pool, deleteUser: async () => {} });
	const notesDeleteFails = await logsFor({ pool: fakeDb({ failOn: { 'DELETE FROM notes': new Error('statement timeout') } }).pool, deleteUser: async () => {} });
	for (const [path, lines] of Object.entries({ apiFails, rollbackFails, commitFails, cleanupFails, notesDeleteFails })) {
		assert.ok(lines.length > 0, `${path}: nothing logged`);
		for (const line of lines) assert.match(line, /user-9/, `${path}: ${line}`);
	}
});
