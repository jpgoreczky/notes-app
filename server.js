require('./env');

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { pool } = require('./db');
const { authProxy, authContext, getUser } = require('./auth');
const { accountConfig, deleteAccount } = require('./account');
const { parseNotesQuery, buildNotesWhere, parsePage, pageInfo, PAGE_SIZE } = require('./db/notes-query');

const app = express();
const port = process.env.PORT || 3000;

app.use(authContext);
// Neon Auth proxy: before express.json() so the raw body is streamed upstream.
app.all('/api/auth/*path', authProxy);
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const noteColumns = 'id, title, body, tags, summary, ai_generated, created_at, updated_at';

function toNote(row) {
	return {
		id: row.id,
		title: row.title,
		body: row.body,
		tags: row.tags,
		summary: row.summary,
		aiGenerated: row.ai_generated,
		createdAt: row.created_at.toISOString(),
		updatedAt: row.updated_at.toISOString()
	};
}

const isUuid = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

function generateTags(title, body) {
	const text = `${title} ${body}`.toLowerCase();
	const possibleTags = {
		work: ['work', 'meeting', 'project', 'office', 'deadline'],
		personal: ['personal', 'home', 'family', 'friend'],
		ideas: ['idea', 'think', 'maybe', 'plan'],
		study: ['study', 'learn', 'school', 'book', 'research'],
		shopping: ['buy', 'shop', 'store', 'shopping', 'price'],
		travel: ['travel', 'trip', 'hotel', 'flight', 'visit'],
		writing: ['write', 'story', 'script', 'novel', 'character']
	};
	const tags = Object.keys(possibleTags).filter((tag) =>
		possibleTags[tag].some((word) => text.includes(word))
	);

	return tags.length ? tags : ['general'];
}

function makeSummary(body) {
	const cleanBody = body.replace(/\s+/g, ' ').trim();
	if (!cleanBody) return 'There is nothing to summarize yet.';
	const sentences = cleanBody.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [cleanBody];
	return sentences.slice(0, 2).join(' ').slice(0, 300);
}

async function generateWithAI(title, body) {
	const fallback = {
		tags: generateTags(title, body),
		summary: makeSummary(body),
		aiGenerated: false
	};
	if (!process.env.GEMINI_API_KEY) return fallback;

	try {
		const request = {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				contents: [{
					parts: [{
						text: `Read this note and return only valid JSON in this format: {"tags":["tag1"],"summary":"short summary"}. Choose 1 to 3 lowercase tags. Keep the summary under 300 characters.\nTitle: ${title}\nNote: ${body}`
					}]
				}]
			})
		};
		const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=${process.env.GEMINI_API_KEY}`;
		let response = await fetch(url, request);
		if (response.status === 429 || response.status === 503) {
			await new Promise((resolve) => setTimeout(resolve, 500));
			response = await fetch(url, request);
		}
		if (!response.ok) throw new Error(`Gemini API returned ${response.status}: ${(await response.text()).slice(0, 200)}`);

		const data = await response.json();
		const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
		const result = JSON.parse(text.replace(/^```json\s*|\s*```$/g, '').trim());
		if (!Array.isArray(result.tags) || typeof result.summary !== 'string') throw new Error('Invalid Gemini response');

		return {
			tags: result.tags.map((tag) => String(tag).toLowerCase()).slice(0, 3),
			summary: result.summary.slice(0, 300),
			aiGenerated: true
		};
	} catch (error) {
		console.error('Gemini request failed, using local fallback:', error.message);
		return fallback;
	}
}

// Notes and AI endpoints need a signed-in user; sets req.user = { id, email }.
async function requireUser(req, res, next) {
	try {
		req.user = await getUser(req);
		if (!req.user) return res.status(401).json({ error: 'Not authenticated.' });
		next();
	} catch (error) {
		next(error);
	}
}
app.use(['/api/notes', '/api/tags', '/api/summarize', '/api/account'], requireUser);

// US-005b: body { email } must match the signed-in account.
app.post('/api/account/delete', async (req, res) => {
	const result = await deleteAccount({ user: req.user, confirmEmail: req.body?.email, pool, config: accountConfig() });
	if (result.status !== 204) return res.status(result.status).json({ error: result.error });
	// The sessions are gone upstream; also drop this browser's now-stale auth cookies.
	for (const name of Object.keys(parseCookieNames(req.headers.cookie))) {
		if (name.includes('neon-auth')) res.clearCookie(name, { path: '/', secure: true, httpOnly: true, sameSite: 'lax' });
	}
	res.status(204).end();
});

function parseCookieNames(header = '') {
	return Object.fromEntries(header.split(';').map((part) => [part.split('=')[0].trim(), true]).filter(([name]) => name));
}

// Optional ?q= (title, body or tag contains, case-insensitive), ?tag= (exact) and
// ?page= (10 per page). Returns { notes, page, pageSize, total, totalPages }.
app.get('/api/notes', async (req, res) => {
	const { where, params } = buildNotesWhere(req.user.id, parseNotesQuery(req.query));
	const page = parsePage(req.query.page);
	const [list, count] = await Promise.all([
		pool.query(
			`SELECT ${noteColumns} FROM notes WHERE ${where} ORDER BY updated_at DESC, id
			 LIMIT ${PAGE_SIZE} OFFSET $${params.length + 1}`,
			[...params, (page - 1) * PAGE_SIZE]
		),
		pool.query(`SELECT count(*)::int AS total FROM notes WHERE ${where}`, params)
	]);
	res.json({ notes: list.rows.map(toNote), ...pageInfo(page, count.rows[0].total) });
});

app.get('/api/tags', async (req, res) => {
	const { rows } = await pool.query(
		'SELECT DISTINCT tag FROM notes, unnest(tags) AS tag WHERE user_id = $1 ORDER BY tag',
		[req.user.id]
	);
	res.json(rows.map((row) => row.tag));
});

app.post('/api/notes', async (req, res) => {
	const title = String(req.body.title || '').trim();
	const body = String(req.body.body || '').trim();
	if (!title || !body) return res.status(400).json({ error: 'Title and body are required.' });

	const generated = await generateWithAI(title, body);
	const { rows } = await pool.query(
		`INSERT INTO notes (id, title, body, tags, summary, ai_generated, user_id)
		 VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${noteColumns}`,
		[crypto.randomUUID(), title, body, generated.tags, generated.summary, generated.aiGenerated, req.user.id]
	);
	res.status(201).json(toNote(rows[0]));
});

app.put('/api/notes/:id', async (req, res) => {
	if (!isUuid(req.params.id)) return res.status(404).json({ error: 'Note not found.' });
	const title = String(req.body.title || '').trim();
	const body = String(req.body.body || '').trim();
	if (!title || !body) return res.status(400).json({ error: 'Title and body are required.' });

	// A note owned by someone else is reported as missing, so its existence isn't revealed.
	const existing = await pool.query('SELECT 1 FROM notes WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
	if (existing.rowCount === 0) return res.status(404).json({ error: 'Note not found.' });

	const generated = await generateWithAI(title, body);
	const { rows } = await pool.query(
		`UPDATE notes SET title = $2, body = $3, tags = $4, summary = $5, ai_generated = $6, updated_at = now()
		 WHERE id = $1 AND user_id = $7 RETURNING ${noteColumns}`,
		[req.params.id, title, body, generated.tags, generated.summary, generated.aiGenerated, req.user.id]
	);
	if (rows.length === 0) return res.status(404).json({ error: 'Note not found.' });
	res.json(toNote(rows[0]));
});

app.delete('/api/notes/:id', async (req, res) => {
	if (!isUuid(req.params.id)) return res.status(404).json({ error: 'Note not found.' });
	const { rowCount } = await pool.query('DELETE FROM notes WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
	if (rowCount === 0) return res.status(404).json({ error: 'Note not found.' });
	res.status(204).end();
});

app.get('/api/session', async (req, res, next) => {
	try {
		res.json({ user: await getUser(req) });
	} catch (error) {
		next(error);
	}
});

app.get('/api/health', async (req, res) => {
	const { rows } = await pool.query('SELECT 1 AS ok');
	res.json({ database: rows[0].ok === 1 ? 'ok' : 'error' });
});

app.post('/api/summarize', async (req, res) => {
	const body = String(req.body.body || '');
	const generated = await generateWithAI('', body);
	res.json({ summary: generated.summary, aiGenerated: generated.aiGenerated });
});

app.get('/', (req, res) => {
	res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((error, req, res, next) => {
	console.error(error);
	res.status(500).json({ error: 'Internal server error.' });
});

app.listen(port, () => {
	console.log(`Notes app is running at http://localhost:${port}`);
});
