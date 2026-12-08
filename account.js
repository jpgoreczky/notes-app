// Account deletion. Managed Neon Auth has no self-service delete-user, so the server
// deletes the user through the Neon API with a key limited to this project.
// The key comes from env vars only (NEON_API_KEY) and is never logged.
const NEON_API = 'https://console.neon.tech/api/v2';

function accountConfig(env = process.env) {
	return { apiKey: env.NEON_API_KEY || '', projectId: env.NEON_PROJECT_ID || '', branchId: env.NEON_BRANCH_ID || '' };
}

// Deleting the Neon Auth user also removes all of that user's sessions.
async function deleteAuthUser(userId, { apiKey, projectId, branchId, fetchFn = fetch }) {
	const url = `${NEON_API}/projects/${encodeURIComponent(projectId)}/branches/${encodeURIComponent(branchId)}/auth/users/${encodeURIComponent(userId)}`;
	const response = await fetchFn(url, {
		method: 'DELETE',
		headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
		signal: AbortSignal.timeout(10_000)
	});
	// 404: the user is already gone (e.g. an earlier attempt timed out after Neon deleted it).
	if (!response.ok && response.status !== 404) throw new Error(`Neon API returned ${response.status} deleting auth user`);
}

// Deletes the user's notes and their Neon Auth user. If the Neon API call fails, the
// notes delete is rolled back and the account stays intact (502). Once the auth user
// is gone the account is gone, so a failed COMMIT is only logged; a second,
// best-effort notes delete outside the transaction then removes any leftovers.
async function deleteAccount({ user, confirmEmail, pool, config, deleteUser = (id) => deleteAuthUser(id, config) }) {
	if (!config.apiKey || !config.projectId || !config.branchId) {
		return { status: 503, error: 'Account deletion is not available.' };
	}
	if (String(confirmEmail || '').trim().toLowerCase() !== user.email.toLowerCase()) {
		return { status: 400, error: 'The email does not match your account.' };
	}
	const client = await pool.connect();
	let finished = false; // COMMIT attempted: nothing left to roll back
	let brokenConnection; // passed to release() so pg destroys the client
	try {
		await client.query('BEGIN');
		await client.query('DELETE FROM notes WHERE user_id = $1', [user.id]);
		try {
			await deleteUser(user.id);
		} catch (error) {
			console.error(`Account deletion failed for user ${user.id}:`, error.message);
			return { status: 502, error: 'Could not delete your account. Please try again.' };
		}
		finished = true;
		try {
			await client.query('COMMIT');
		} catch (error) {
			brokenConnection = error;
			console.error(`Account deletion commit failed for user ${user.id}:`, error.message);
		}
	} catch (error) {
		console.error(`Account deletion failed for user ${user.id}:`, error.message);
		throw error;
	} finally {
		// Any early exit (502 or a thrown error) rolls back. A ROLLBACK failure is
		// logged, never thrown, so the original error still reaches the caller.
		if (!finished) {
			await client.query('ROLLBACK').catch((error) => {
				brokenConnection = error;
				console.error(`Account deletion rollback failed for user ${user.id}:`, error.message);
			});
		}
		client.release(brokenConnection);
	}
	await pool.query('DELETE FROM notes WHERE user_id = $1', [user.id])
		.catch((error) => console.error(`Notes cleanup failed for deleted user ${user.id}:`, error.message));
	return { status: 204 };
}

module.exports = { accountConfig, deleteAuthUser, deleteAccount };
