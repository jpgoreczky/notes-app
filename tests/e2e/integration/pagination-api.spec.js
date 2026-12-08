// US-007: GET /api/notes returns one page of 10 with paging info.
const crypto = require('crypto');
const { test, expect } = require('../fixtures');
const { createSignedInUser, pool } = require('./helpers');

let ctx;

test.beforeAll(async ({ playwright }, testInfo) => {
	ctx = await playwright.request.newContext({ baseURL: testInfo.project.use.baseURL });
	const user = await createSignedInUser(ctx, 'paging');
	// 12 notes, "Note 01" oldest ... "Note 12" newest. Notes 01-03 are tagged "travel".
	for (let i = 1; i <= 12; i++) {
		const n = String(i).padStart(2, '0');
		await pool.query(
			`INSERT INTO notes (id, title, body, tags, user_id, created_at, updated_at)
			 VALUES ($1, $2, 'body', $3, $4, $5, $5)`,
			[crypto.randomUUID(), `Note ${n}`, i <= 3 ? ['travel'] : ['general'], user.id, new Date(Date.UTC(2026, 0, i))]
		);
	}
});

test.afterAll(() => ctx?.dispose());

const get = (query = '') => ctx.get(`/api/notes${query}`).then((r) => r.json());

test('page 1 has the 10 newest notes and paging info', async () => {
	const body = await get();
	expect(body).toMatchObject({ page: 1, pageSize: 10, total: 12, totalPages: 2 });
	expect(body.notes.map((n) => n.title)).toEqual(['Note 12', 'Note 11', 'Note 10', 'Note 09', 'Note 08', 'Note 07', 'Note 06', 'Note 05', 'Note 04', 'Note 03']);
});

test('page 2 has the rest; a page past the end is empty', async () => {
	const page2 = await get('?page=2');
	expect(page2.page).toBe(2);
	expect(page2.notes.map((n) => n.title)).toEqual(['Note 02', 'Note 01']);
	const page3 = await get('?page=3');
	expect(page3).toMatchObject({ page: 3, notes: [], total: 12, totalPages: 2 });
});

test('invalid page values are treated as page 1', async () => {
	for (const value of ['abc', '0', '-1']) {
		const body = await get(`?page=${value}`);
		expect(body.page, value).toBe(1);
		expect(body.notes).toHaveLength(10);
	}
});

test('total and totalPages follow the q and tag filters', async () => {
	expect(await get('?tag=travel')).toMatchObject({ total: 3, totalPages: 1 });
	const filtered = await get('?q=Note%201');
	expect(filtered).toMatchObject({ total: 3, totalPages: 1 });
	expect(filtered.notes.map((n) => n.title)).toEqual(['Note 12', 'Note 11', 'Note 10']);
});
