// Applies db/schema.sql, then gives notes without an owner to the earliest verified
// account (if there is none yet, it changes nothing).
// Uses the direct (unpooled) connection, as recommended for schema changes.
// Run against the test branch with: ENV_FILE=.env.test npm run migrate
require('../env');

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { withVerifyFull } = require('./connection');

// Notes created before accounts existed (user_id IS NULL) go to the earliest-created
// verified user. With no verified user yet, nothing changes and user_id stays nullable;
// run the migration again after creating the first account.
async function assignOrphanNotes(client) {
	const { rows } = await client.query(
		`SELECT id::text AS id FROM neon_auth."user" WHERE "emailVerified" ORDER BY "createdAt" ASC LIMIT 1`
	);
	const ownerId = rows[0]?.id ?? null;
	if (!ownerId) return { assigned: 0, ownerId: null, required: false };

	const { rowCount } = await client.query('UPDATE notes SET user_id = $1 WHERE user_id IS NULL', [ownerId]);
	const { rows: left } = await client.query('SELECT count(*)::int AS count FROM notes WHERE user_id IS NULL');
	if (left[0].count > 0) return { assigned: rowCount, ownerId, required: false };

	await client.query('ALTER TABLE notes ALTER COLUMN user_id SET NOT NULL');
	return { assigned: rowCount, ownerId, required: true };
}

async function applyMigrations(client) {
	await client.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
	return assignOrphanNotes(client);
}

async function main() {
	const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
	if (!connectionString) throw new Error('DATABASE_URL_UNPOOLED is not set. Run `neon env pull`.');

	const client = new Client({ connectionString: withVerifyFull(connectionString) });
	await client.connect();
	try {
		const result = await applyMigrations(client);
		console.log('Schema applied.');
		if (!result.ownerId) console.log('No verified user yet: existing notes keep no owner. Run this again after creating the first account.');
		else console.log(`Assigned ${result.assigned} note(s) to user ${result.ownerId}.${result.required ? ' user_id is now required.' : ''}`);
	} finally {
		await client.end();
	}
}

// Only run when launched as a script, never when imported (e.g. by tests).
if (require.main === module) {
	main().catch((error) => {
		console.error('Migration failed:', error.message);
		process.exit(1);
	});
}

module.exports = { applyMigrations, assignOrphanNotes };
