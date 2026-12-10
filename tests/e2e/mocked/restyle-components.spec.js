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

		test('US-003: default, primary, danger and text buttons look different', async ({ page }) => {
			const color = (name) => tokenColor(page, `--color-${name}`);
			await openSignedOut(page);
			const logIn = page.getByRole('button', { name: 'Log in' });
			await expect(logIn).toHaveCSS('background-color', await color('accent'));
			await expect(logIn).toHaveCSS('color', await color('on-accent'));
			await logIn.hover();
			await expect(logIn).toHaveCSS('background-color', await color('accent-hover'));
			const signUp = page.getByRole('button', { name: 'Sign up' });
			await expect(signUp).toHaveCSS('color', await color('accent'));
			await expect(signUp).toHaveCSS('text-decoration-line', 'none');
			await signUp.hover();
			await expect(signUp).toHaveCSS('text-decoration-line', 'underline');
			const show = page.locator('#sign-in-form .show-password');
			await expect(show).toHaveCSS('background-color', await color('surface'));
			await show.click();
			await expect(show).toHaveCSS('background-color', await color('surface-hover'));
			await page.mouse.move(0, 0);
			await expect(show).toHaveCSS('border-top-color', await color('text-muted'));

			await openDeleteDialog(page);
			const dialog = page.getByRole('dialog');
			await expect(dialog.getByRole('button', { name: 'Delete account' })).toHaveCSS('background-color', await color('danger'));
			await expect(dialog.getByRole('button', { name: 'Cancel' })).toHaveCSS('background-color', await color('surface'));
			await expect(page.locator('.delete-link').first()).toHaveCSS('color', await color('danger'));
		});

		test('US-003: a disabled button does not change on hover', async ({ page }) => {
			await openSignedOut(page);
			const logIn = page.getByRole('button', { name: 'Log in' });
			await logIn.evaluate((button) => { button.disabled = true; });
			await logIn.hover({ force: true });
			await expect(logIn).toHaveCSS('background-color', await tokenColor(page, '--color-accent'));
		});

		test('US-004: labels, hints and errors have their own style', async ({ page, consoleErrors }) => {
			consoleErrors.allow(/status of 401/);
			await openSignedOut(page);
			await mockAuth(page, { 'sign-in/email': { status: 401, json: { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' } } });
			const label = page.locator('label[for="sign-in-email"]');
			await expect(label).toHaveCSS('font-size', '14px');
			await expect(label).toHaveCSS('font-weight', '500');
			await page.locator('#sign-in-email').fill('me@example.com');
			await page.locator('#sign-in-password').fill('wrong-password');
			await page.getByRole('button', { name: 'Log in' }).click();
			const error = page.locator('#sign-in-form .form-error');
			await expect(error).not.toBeEmpty();
			await expect(error).toHaveCSS('color', await tokenColor(page, '--color-danger'));
			await expect(error).toHaveCSS('font-size', '14px');
			await page.getByRole('button', { name: 'Sign up' }).click();
			const hint = page.locator('#sign-up-password-hint');
			await expect(hint).toHaveCSS('font-size', '14px');
			await expect(hint).toHaveCSS('color', await tokenColor(page, '--color-text-muted'));
		});

		test('US-005: forms, notes and the dialog are cards', async ({ page }) => {
			await openSignedOut(page);
			const surface = await tokenColor(page, '--color-surface');
			expect(surface).not.toBe(await tokenColor(page, '--color-bg'));
			const expectCard = async (card) => {
				await expect(card).toHaveCSS('border-radius', '12px');
				await expect(card).toHaveCSS('background-color', surface);
				await expect(card).toHaveCSS('padding', '24px');
			};
			await expectCard(page.locator('#sign-in-form'));
			await openDeleteDialog(page);
			await expectCard(page.locator('.editor'));
			await expectCard(page.locator('.note').first());
			await expectCard(page.getByRole('dialog'));
		});
	});
}
