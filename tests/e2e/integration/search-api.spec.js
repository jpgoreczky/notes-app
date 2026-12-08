// US-006: GET /api/notes?q=&tag= and GET /api/tags, scoped to the signed-in user.
const { test, expect } = require('../fixtures');
const { createSignedInUser } = require('./helpers');

// Without GEMINI_API_KEY the server tags notes with its local keyword rules.
const NOTES = [
	{ title: 'Team Meeting', body: 'Discuss the roadmap' }, // tags: work
	{ title: 'Weekend', body: 'Visit the hotel by the lake' }, // tags: travel
	{ title: '100% done_ok', body: 'Nothing special here' } // tags: general
];

let alice;
let bob;

test.beforeAll(async ({ playwright }, testInfo) => {
	const baseURL = testInfo.project.use.baseURL;
	alice = await playwright.request.newContext({ baseURL });
	bob = await playwright.request.newContext({ baseURL });
	await createSignedInUser(alice, 'search-a');
	await createSignedInUser(bob, 'search-b');
	for (const note of NOTES) {
		const response = await alice.post('/api/notes', { data: note });
		expect(response.status()).toBe(201);
	}
	await bob.post('/api/notes', { data: { title: 'Bob meeting', body: 'Bob only' } });
});

test.afterAll(async () => {
	await alice?.dispose();
	await bob?.dispose();
});

async function titles(context, params) {
	const response = await context.get(`/api/notes?${new URLSearchParams(params)}`);
	expect(response.status()).toBe(200);
	const body = await response.json();
	const notes = Array.isArray(body) ? body : body.notes;
	return notes.map((note) => note.title).sort();
}

test('q matches title, body, or tag, case-insensitively', async () => {
	expect(await titles(alice, { q: 'meet' })).toEqual(['Team Meeting']);
	expect(await titles(alice, { q: 'MEET' })).toEqual(['Team Meeting']);
	expect(await titles(alice, { q: 'hotel' })).toEqual(['Weekend']);
	expect(await titles(alice, { q: 'trav' })).toEqual(['Weekend']);
});

test('tag matches exactly and combines with q', async () => {
	expect(await titles(alice, { tag: 'travel' })).toEqual(['Weekend']);
	expect(await titles(alice, { tag: 'trav' })).toEqual([]);
	expect(await titles(alice, { q: 'hotel', tag: 'travel' })).toEqual(['Weekend']);
	expect(await titles(alice, { q: 'hotel', tag: 'work' })).toEqual([]);
});

test('% and _ in the search text are literal characters', async () => {
	expect(await titles(alice, { q: '%' })).toEqual(['100% done_ok']);
	expect(await titles(alice, { q: '_' })).toEqual(['100% done_ok']);
	expect(await titles(alice, { q: "'; DROP TABLE notes; --" })).toEqual([]);
});

test('search never returns another user\'s notes', async () => {
	expect(await titles(bob, { q: 'meet' })).toEqual(['Bob meeting']);
	expect(await titles(alice, { q: 'Bob' })).toEqual([]);
});

test('GET /api/tags returns the user\'s distinct tags sorted A-Z', async ({ request }) => {
	const tags = await alice.get('/api/tags').then((r) => r.json());
	expect(tags).toEqual(['general', 'travel', 'work']);
	expect((await request.get('/api/tags')).status()).toBe(401);
});
