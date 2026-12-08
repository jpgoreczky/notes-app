// US-008 end to end: typing in the search box filters the real list.
const { test, expect } = require('../fixtures');
const { createSignedInUser } = require('./helpers');

test('search box and tag dropdown filter the list', async ({ page }) => {
	await createSignedInUser(page.request, 'searchui');
	await page.request.post('/api/notes', { data: { title: 'Team Meeting', body: 'Discuss the roadmap' } });
	await page.request.post('/api/notes', { data: { title: 'Weekend', body: 'Visit the hotel by the lake' } });

	await page.goto('/');
	await expect(page.locator('.note')).toHaveCount(2);
	await page.getByRole('searchbox', { name: 'Search notes' }).pressSequentially('hotel');
	await expect(page.locator('.note h3')).toHaveText(['Weekend']);
	await expect(page).toHaveURL(/\?q=hotel$/);

	await page.getByRole('searchbox', { name: 'Search notes' }).fill('');
	await page.getByRole('combobox', { name: 'Tag' }).selectOption('work');
	await expect(page.locator('.note h3')).toHaveText(['Team Meeting']);

	await page.reload();
	await expect(page.getByRole('combobox', { name: 'Tag' })).toHaveValue('work');
	await expect(page.locator('.note h3')).toHaveText(['Team Meeting']);
});
