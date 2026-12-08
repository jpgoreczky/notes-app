import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { assignOrphanNotes } = require('../../db/migrate.js');

function fakeClient({ firstUserId, orphansLeft = 0 }) {
	const queries = [];
	return {
		queries,
		async query(sql, params) {
			queries.push(sql.replace(/\s+/g, ' ').trim());
			if (/FROM neon_auth\."user"/.test(sql)) return { rows: firstUserId ? [{ id: firstUserId }] : [] };
			if (/^UPDATE notes/.test(sql.trim())) return { rowCount: 3 };
			if (/count\(\*\)/i.test(sql)) return { rows: [{ count: orphansLeft }] };
			return { rows: [], rowCount: 0 };
		}
	};
}

test('assignOrphanNotes skips backfill and NOT NULL when there are no verified users', async () => {
	const client = fakeClient({ firstUserId: null });
	const result = await assignOrphanNotes(client);
	assert.deepEqual(result, { assigned: 0, ownerId: null, required: false });
	assert.ok(!client.queries.some((q) => q.startsWith('UPDATE notes')));
	assert.ok(!client.queries.some((q) => /SET NOT NULL/.test(q)));
});

test('assignOrphanNotes assigns orphan notes to the first verified user and makes user_id required', async () => {
	const client = fakeClient({ firstUserId: 'user-1' });
	const result = await assignOrphanNotes(client);
	assert.deepEqual(result, { assigned: 3, ownerId: 'user-1', required: true });
	assert.ok(client.queries.some((q) => /"emailVerified"/.test(q) && /ORDER BY "createdAt"/.test(q)));
	assert.ok(client.queries.some((q) => /SET NOT NULL/.test(q)));
});
