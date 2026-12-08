// US-005 end to end: logging out ends the session on the server.
const { test, expect } = require('../fixtures');
const { createSignedInUser } = require('./helpers');

test('Log out ends the session and the notes API returns 401 afterwards', async ({ page }) => {
	// page.request shares cookies with the page, so this signs the browser in.
	const user = await createSignedInUser(page.request, 'logout');
	await page.goto('/');
	await expect(page.locator('#app-view')).toBeVisible();
	await expect(page.getByRole('banner').getByText(user.email)).toBeVisible();

	await page.getByRole('banner').getByRole('button', { name: 'Log out' }).click();
	await expect(page.getByRole('form', { name: 'Log in' })).toBeVisible();

	const notes = await page.request.get('/api/notes');
	expect(notes.status()).toBe(401);
	await page.reload();
	await expect(page.getByRole('form', { name: 'Log in' })).toBeVisible();
});
