// US-009 end to end: page links against the real API.
const crypto = require('crypto');
const { test, expect } = require('../fixtures');
const { createSignedInUser, pool } = require('./helpers');

test('page links move through a real list of 12 notes', async ({ page }) => {
	const user = await createSignedInUser(page.request, 'pagingui');
	for (let i = 1; i <= 12; i++) {
		await pool.query(
			`INSERT INTO notes (id, title, body, tags, user_id, created_at, updated_at) VALUES ($1, $2, 'body', '{general}', $3, $4, $4)`,
			[crypto.randomUUID(), `Note ${String(i).padStart(2, '0')}`, user.id, new Date(Date.UTC(2026, 0, i))]
		);
	}
	await page.goto('/');
	const nav = page.getByRole('navigation', { name: 'Pagination' });
	await expect(page.locator('.note')).toHaveCount(10);
	await nav.getByRole('link', { name: 'Page 2' }).click();
	await expect(page.locator('.note h3')).toHaveText(['Note 02', 'Note 01']);
	await expect(page).toHaveURL(/\?page=2$/);
	await page.reload();
	await expect(nav.getByRole('link', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
});
