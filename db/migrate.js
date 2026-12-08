// Applies db/schema.sql.
// Uses the direct (unpooled) connection, as recommended for schema changes.
require('../env');

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { withVerifyFull } = require('./connection');

async function main() {
	const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
	if (!connectionString) throw new Error('DATABASE_URL_UNPOOLED is not set. Run `neon env pull`.');

	const client = new Client({ connectionString: withVerifyFull(connectionString) });
	await client.connect();
	try {
		await client.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
		console.log('Schema applied.');
	} finally {
		await client.end();
	}
}

main().catch((error) => {
	console.error('Migration failed:', error.message);
	process.exit(1);
});
