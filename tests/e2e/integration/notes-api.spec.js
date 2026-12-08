// US-003: the notes API requires a session and only touches the caller's own notes.
const { test, expect } = require('../fixtures');
const { createSignedInUser, pool } = require('./helpers');

const someId = '33333333-3333-4333-8333-333333333333';

test('notes endpoints and summarize return 401 without a session', async ({ request }) => {
	const calls = [
		request.get('/api/notes'),
		request.post('/api/notes', { data: { title: 't', body: 'b' } }),
		request.put(`/api/notes/${someId}`, { data: { title: 't', body: 'b' } }),
		request.delete(`/api/notes/${someId}`),
		request.post('/api/summarize', { data: { body: 'b' } })
	];
	for (const response of await Promise.all(calls)) {
		expect(response.status(), response.url()).toBe(401);
		expect(await response.json()).toEqual({ error: 'Not authenticated.' });
	}
});

test('/api/health stays public', async ({ request }) => {
	const response = await request.get('/api/health');
	expect(response.status()).toBe(200);
});

test('users only see and change their own notes', async ({ playwright, baseURL }) => {
	const alice = await playwright.request.newContext({ baseURL });
	const bob = await playwright.request.newContext({ baseURL });
	try {
		const aliceUser = await createSignedInUser(alice, 'alice');
		await createSignedInUser(bob, 'bob');

		const created = await alice.post('/api/notes', { data: { title: 'Alice secret', body: 'Only for Alice' } });
		expect(created.status()).toBe(201);
		const note = await created.json();

		const { rows } = await pool.query('SELECT user_id FROM notes WHERE id = $1', [note.id]);
		expect(rows[0].user_id).toBe(aliceUser.id);

		const aliceList = await alice.get('/api/notes').then((r) => r.json()).then((b) => b.notes);
		expect(aliceList.map((n) => n.id)).toEqual([note.id]);

		const bobList = await bob.get('/api/notes').then((r) => r.json()).then((b) => b.notes);
		expect(bobList.map((n) => n.id)).not.toContain(note.id);

		const bobUpdate = await bob.put(`/api/notes/${note.id}`, { data: { title: 'Hacked', body: 'Hacked' } });
		expect(bobUpdate.status()).toBe(404);
		const bobDelete = await bob.delete(`/api/notes/${note.id}`);
		expect(bobDelete.status()).toBe(404);

		const stillThere = await alice.get('/api/notes').then((r) => r.json()).then((b) => b.notes);
		expect(stillThere[0].title).toBe('Alice secret');

		const aliceUpdate = await alice.put(`/api/notes/${note.id}`, { data: { title: 'Alice updated', body: 'Still Alice' } });
		expect(aliceUpdate.status()).toBe(200);
		const aliceDelete = await alice.delete(`/api/notes/${note.id}`);
		expect(aliceDelete.status()).toBe(204);
	} finally {
		await alice.dispose();
		await bob.dispose();
	}
});
