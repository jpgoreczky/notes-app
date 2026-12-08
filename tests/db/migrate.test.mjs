// US-002 against the real schema on the Neon "test" branch. Everything runs inside a
// transaction that is rolled back, so the branch is left unchanged.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';

const require = createRequire(import.meta.url);
const dotenv = require('dotenv');
const { Client } = require('pg');
const env = dotenv.parse(readFileSync(new URL('../../.env.test', import.meta.url)));
if (env.NEON_BRANCH !== 'test') throw new Error('.env.test must point at the "test" branch');
const { applyMigrations } = require('../../db/migrate.js');

const client = new Client({ connectionString: env.DATABASE_URL_UNPOOLED });
await client.connect();
after(() => client.end());

test('migration adds user_id, assigns orphan notes to the earliest verified user, and is re-runnable', async () => {
	await client.query('BEGIN');
	try {
		// A verified user created "earlier" than everyone else becomes the owner.
		const ownerId = crypto.randomUUID();
		await client.query(
			`INSERT INTO neon_auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
			 VALUES ($1, 'Owner', $2, true, '2000-01-01', '2000-01-01')`,
			[ownerId, `owner-${ownerId}@example.com`]
		);
		await applyMigrations(client);
		// Simulate a note from before accounts existed.
		await client.query('ALTER TABLE notes ALTER COLUMN user_id DROP NOT NULL');
		await client.query("INSERT INTO notes (id, title, body) VALUES ($1, 'Orphan', 'No owner yet')", [crypto.randomUUID()]);

		const result = await applyMigrations(client);
		assert.equal(result.ownerId, ownerId);

		const { rows: orphans } = await client.query('SELECT count(*)::int AS count FROM notes WHERE user_id IS NULL');
		assert.equal(orphans[0].count, 0);
		const { rows: owned } = await client.query("SELECT user_id FROM notes WHERE title = 'Orphan'");
		assert.equal(owned[0].user_id, ownerId);

		const { rows: column } = await client.query(
			"SELECT data_type, is_nullable FROM information_schema.columns WHERE table_name = 'notes' AND column_name = 'user_id'"
		);
		assert.deepEqual(column[0], { data_type: 'text', is_nullable: 'NO' });

		const { rows: index } = await client.query("SELECT indexdef FROM pg_indexes WHERE tablename = 'notes' AND indexname = 'notes_user_updated_at_idx'");
		assert.match(index[0].indexdef, /\(user_id, updated_at DESC\)/);

		// Running again changes nothing and does not fail.
		const again = await applyMigrations(client);
		assert.equal(again.assigned, 0);
	} finally {
		await client.query('ROLLBACK');
	}
});

test('an unverified user created earlier cannot claim the orphan notes', async () => {
	await client.query('BEGIN');
	try {
		const unverifiedId = crypto.randomUUID();
		const verifiedId = crypto.randomUUID();
		// The unverified sign-up is the oldest account of all; the verified one comes next.
		await client.query(
			`INSERT INTO neon_auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
			 VALUES ($1, 'Squatter', $2, false, '1999-01-01', '1999-01-01'),
			        ($3, 'Owner', $4, true, '2000-01-01', '2000-01-01')`,
			[unverifiedId, `squatter-${unverifiedId}@example.com`, verifiedId, `owner-${verifiedId}@example.com`]
		);
		await applyMigrations(client);
		await client.query('ALTER TABLE notes ALTER COLUMN user_id DROP NOT NULL');
		const noteId = crypto.randomUUID();
		await client.query("INSERT INTO notes (id, title, body) VALUES ($1, 'Orphan', 'No owner yet')", [noteId]);

		const result = await applyMigrations(client);
		assert.equal(result.ownerId, verifiedId);
		const { rows } = await client.query('SELECT user_id FROM notes WHERE id = $1', [noteId]);
		assert.equal(rows[0].user_id, verifiedId);
	} finally {
		await client.query('ROLLBACK');
	}
});
