// Helpers for integration tests against the Neon "test" branch.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dotenv = require('dotenv');
const { Pool } = require('pg');

const env = dotenv.parse(fs.readFileSync(path.join(__dirname, '../../../.env.test')));
// Safety guard: never run these helpers against any branch but "test".
if (env.NEON_BRANCH !== 'test') throw new Error(`.env.test must point at the "test" branch, got "${env.NEON_BRANCH}"`);

const pool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });

const PASSWORD = 'e2e-password-123';
const uniqueEmail = (label = 'user') => `e2e+${label}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}@example.com`;

// Neon Auth stores email codes as base64url(sha256(code)). Replacing the stored hash
// lets a test use a known code. purpose: 'email-verification' | 'forget-password' | 'sign-in'.
async function setOtp(email, purpose, code = '123456') {
	const hash = crypto.createHash('sha256').update(code).digest('base64url');
	const { rowCount } = await pool.query(
		'UPDATE neon_auth.verification SET value = $1 WHERE identifier = $2',
		[`${hash}:0`, `${purpose}-otp-${email.toLowerCase()}`]
	);
	if (rowCount === 0) throw new Error(`No ${purpose} code found for ${email}`);
	return code;
}

async function findUser(email) {
	const { rows } = await pool.query('SELECT id, email, "emailVerified" FROM neon_auth."user" WHERE email = $1', [email.toLowerCase()]);
	return rows[0];
}

async function markVerified(email) {
	await pool.query('UPDATE neon_auth."user" SET "emailVerified" = true WHERE email = $1', [email.toLowerCase()]);
}

// Signs up through the app's auth proxy, verifies the email in the database,
// then signs in so `request` carries the session cookie.
async function createSignedInUser(request, label) {
	const email = uniqueEmail(label);
	const signUp = await request.post('/api/auth/sign-up/email', { data: { email, password: PASSWORD, name: email } });
	if (!signUp.ok()) throw new Error(`sign-up failed: ${signUp.status()} ${await signUp.text()}`);
	await markVerified(email);
	const signIn = await request.post('/api/auth/sign-in/email', { data: { email, password: PASSWORD } });
	if (!signIn.ok()) throw new Error(`sign-in failed: ${signIn.status()} ${await signIn.text()}`);
	return { email, password: PASSWORD, ...(await findUser(email)) };
}

module.exports = { env, pool, PASSWORD, uniqueEmail, setOtp, findUser, markVerified, createSignedInUser };
