// Builds the WHERE clause for listing a user's notes with optional search and tag filter.
// User input only ever travels as query parameters, never inside the SQL text.

// Escapes LIKE wildcards so "%" and "_" in the search text match literally.
function escapeLike(text) {
	return text.replace(/[\\%_]/g, (character) => `\\${character}`);
}

function firstString(value) {
	const first = Array.isArray(value) ? value[0] : value;
	const trimmed = typeof first === 'string' ? first.trim() : '';
	return trimmed || null;
}

// Reads ?q= and ?tag= from an Express query object. Blank values mean "no filter".
function parseNotesQuery(query) {
	return { q: firstString(query.q), tag: firstString(query.tag) };
}

// q: case-insensitive substring of title, body, or any tag. tag: exact tag match.
function buildNotesWhere(userId, { q, tag }) {
	const params = [userId];
	const conditions = ['user_id = $1'];
	if (q) {
		params.push(`%${escapeLike(q)}%`);
		const p = `$${params.length}`;
		conditions.push(`(title ILIKE ${p} OR body ILIKE ${p} OR EXISTS (SELECT 1 FROM unnest(tags) AS t WHERE t ILIKE ${p}))`);
	}
	if (tag) {
		params.push(tag);
		conditions.push(`$${params.length} = ANY(tags)`);
	}
	return { where: conditions.join(' AND '), params };
}

module.exports = { escapeLike, parseNotesQuery, buildNotesWhere };
