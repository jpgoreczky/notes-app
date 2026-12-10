// Restyle: each component uses the design tokens, in light and dark (API mocked).
const { test, expect } = require('../fixtures');
const { mockAuth } = require('./mock-api');
const { openSignedOut, openSignedIn, openDeleteDialog, tokenColor } = require('./restyle-helpers');

for (const colorScheme of ['light', 'dark']) {
	test.describe(`${colorScheme} mode`, () => {
		test.use({ colorScheme });

		test('US-002: fields have rounded corners, a hover border, an accent focus ring and muted placeholders', async ({ page }) => {
			await openSignedIn(page);
			const title = page.getByLabel('Title');
			for (const field of [title, page.locator('#body'), page.locator('#search-tag')]) {
				await expect(field).toHaveCSS('border-radius', '8px');
				await expect(field).toHaveCSS('background-color', await tokenColor(page, '--color-surface'));
				await field.hover();
				await expect(field).toHaveCSS('border-top-color', await tokenColor(page, '--color-text-muted'));
			}
			const placeholder = await title.evaluate((el) => getComputedStyle(el, '::placeholder').color);
			expect(placeholder).toBe(await tokenColor(page, '--color-text-muted'));
			await page.locator('#delete-account').focus();
			await page.keyboard.press('Tab');
			await expect(title).toBeFocused();
			await expect(title).toHaveCSS('outline', `2px solid ${await tokenColor(page, '--color-accent')}`);
		});

		test('US-002: a field left invalid gets the danger border', async ({ page }) => {
			await openSignedOut(page);
			const email = page.locator('#sign-in-email');
			await email.fill('not an email');
			await email.blur();
			await expect(email).toHaveCSS('border-top-color', await tokenColor(page, '--color-danger'));
		});
	});
}
