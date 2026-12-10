// Restyle: each component uses the design tokens, in light and dark (API mocked).
const { test, expect } = require('../fixtures');
const { mockAuth } = require('./mock-api');
const { LONG_USER, NOTE, VIEWS, openSignedOut, openSignedIn, openDeleteDialog, tokenColor, contrast } = require('./restyle-helpers');

for (const colorScheme of ['light', 'dark']) {
	test.describe(`${colorScheme} mode`, () => {
		test.use({ colorScheme });

		test('fields have rounded corners, a hover border, an accent focus ring and muted placeholders', async ({ page }) => {
			await openSignedIn(page);
			const title = page.getByLabel('Title');
			for (const field of [title, page.locator('#body'), page.locator('#search-tag')]) {
				await expect(field).toHaveCSS('border-radius', '8px');
				await expect(field).toHaveCSS('background-color', await tokenColor(page, '--color-surface'));
				await page.mouse.move(0, 0);
				await expect(field).toHaveCSS('border-top-color', await tokenColor(page, '--color-border-strong'));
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

		test('a field left invalid gets the danger border', async ({ page }) => {
			await openSignedOut(page);
			const email = page.locator('#sign-in-email');
			await email.fill('not an email');
			await email.blur();
			await expect(email).toHaveCSS('border-top-color', await tokenColor(page, '--color-danger'));
		});

		test('default, primary, danger and text buttons look different', async ({ page }) => {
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

			await openDeleteDialog(page);
			const dialog = page.getByRole('dialog');
			await expect(dialog.getByRole('button', { name: 'Delete account' })).toHaveCSS('background-color', await color('danger'));
			await expect(dialog.getByRole('button', { name: 'Cancel' })).toHaveCSS('background-color', await color('surface'));
			await expect(page.locator('.delete-link').first()).toHaveCSS('color', await color('danger'));
		});

		test('a disabled button does not change on hover', async ({ page }) => {
			await openSignedOut(page);
			const logIn = page.getByRole('button', { name: 'Log in' });
			await logIn.evaluate((button) => { button.disabled = true; });
			await logIn.hover({ force: true });
			await expect(logIn).toHaveCSS('background-color', await tokenColor(page, '--color-accent'));
		});

		test('labels, hints and errors have their own style', async ({ page, consoleErrors }) => {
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

		test('forms, notes and the dialog are cards', async ({ page }) => {
			await openSignedOut(page);
			const surface = await tokenColor(page, '--color-surface');
			expect(surface).not.toBe(await tokenColor(page, '--color-bg'));
			const expectCard = async (card) => {
				await expect(card).toHaveCSS('border-radius', '12px');
				await expect(card).toHaveCSS('background-color', surface);
				await expect(card).toHaveCSS('padding', '24px');
				await expect(card).toHaveCSS('border-top', `1px solid ${await tokenColor(page, '--color-border')}`);
				await expect(card).not.toHaveCSS('box-shadow', 'none');
			};
			await expectCard(page.locator('#sign-in-form'));
			await openDeleteDialog(page);
			await expectCard(page.locator('.editor'));
			await expectCard(page.locator('.note').first());
			await expectCard(page.getByRole('dialog'));
		});

		test('header type sizes and compact account bar', async ({ page }) => {
			await openSignedIn(page);
			const title = page.getByRole('heading', { name: 'Notes', exact: true, level: 1 });
			await expect(title).toHaveCSS('font-size', '30px');
			await expect(title).toHaveCSS('font-weight', '600');
			await expect(page.getByText('My little notebook', { exact: true })).toHaveCSS('font-size', '12px');
			await expect(page.locator('#account-email')).toHaveCSS('font-size', '14px');
			await expect(page.locator('#sign-out')).toHaveCSS('font-size', '14px');
		});

		test('note title, tags, date and section headings have a clear order', async ({ page }) => {
			await openSignedIn(page);
			const note = page.locator('.note').first();
			await expect(note.locator('h3')).toHaveCSS('font-size', '18px');
			await expect(note.locator('h3')).toHaveCSS('font-weight', '600');
			await expect(note.locator('.tag').first()).toHaveCSS('background-color', await tokenColor(page, '--color-accent-subtle'));
			await expect(note.locator('.tag').first()).toHaveCSS('color', await tokenColor(page, '--color-accent'));
			await expect(note.locator('.note-date')).toHaveCSS('font-size', '14px');
			await expect(note.locator('.note-summary')).toHaveCSS('background-color', await tokenColor(page, '--color-surface-hover'));
			for (const heading of [page.locator('#form-title'), page.locator('#notes-heading')]) {
				await expect(heading).toHaveCSS('font-size', '22px');
				await expect(heading).toHaveCSS('font-weight', '600');
			}
		});

		test('search controls line up and the current page stands out', async ({ page }) => {
			await openSignedIn(page);
			const search = page.getByRole('search');
			const boxes = await Promise.all([search.locator('input'), search.locator('select'), search.locator('button')].map((el) => el.boundingBox()));
			for (const box of boxes) {
				expect(box.height).toBeCloseTo(boxes[0].height, 0);
				expect(box.y).toBeCloseTo(boxes[0].y, 0);
			}
			const nav = page.getByRole('navigation', { name: 'Pagination' });
			const current = nav.getByRole('link', { name: 'Page 5' });
			await expect(current).toHaveCSS('border-top-color', await tokenColor(page, '--color-accent'));
			await expect(current).toHaveCSS('font-weight', '700');
			await expect(current).toHaveCSS('text-decoration-line', 'underline');
			await expect(current).toHaveCSS('border-radius', '8px');
			await current.hover();
			await expect(current).toHaveCSS('background-color', await tokenColor(page, '--color-accent-subtle'));
			const other = nav.getByRole('link', { name: 'Page 4' });
			await other.hover();
			await expect(other).toHaveCSS('background-color', await tokenColor(page, '--color-surface-hover'));
		});

		test('the dialog heading and backdrop use the tokens, with a margin at 390px', async ({ page }) => {
			await page.setViewportSize({ width: 390, height: 844 });
			await openDeleteDialog(page);
			const dialog = page.getByRole('dialog');
			await expect(dialog).toHaveCSS('border-radius', '12px');
			await expect(dialog.getByRole('heading')).toHaveCSS('font-size', '22px');
			await expect(dialog.getByRole('heading')).toHaveCSS('font-weight', '600');
			const box = await dialog.boundingBox();
			expect(box.x).toBeGreaterThanOrEqual(16);
			expect(box.x + box.width).toBeLessThanOrEqual(390 - 16);
			const backdrop = await dialog.evaluate((el) => getComputedStyle(el, '::backdrop').backgroundColor);
			expect(backdrop).toBe(await tokenColor(page, '--color-backdrop'));
		});

		test('colour pairs meet WCAG AA', async ({ page }) => {
			await openSignedOut(page);
			const pairs = [
				...['text', 'text-muted', 'accent', 'danger', 'success'].flatMap((name) => [[name, 'bg', 4.5], [name, 'surface', 4.5]]),
				['text', 'surface-hover', 4.5], ['text', 'surface-active', 4.5], ['text-muted', 'surface-hover', 4.5],
				['accent', 'accent-subtle', 4.5], ['text', 'accent-subtle', 4.5],
				['on-accent', 'accent', 4.5], ['on-accent', 'accent-hover', 4.5],
				['on-danger', 'danger', 4.5], ['on-danger', 'danger-hover', 4.5],
				['border-strong', 'surface', 3], ['border-strong', 'bg', 3]
			];
			const failing = [];
			for (const [front, back, minimum] of pairs) {
				const ratio = contrast(await tokenColor(page, `--color-${front}`), await tokenColor(page, `--color-${back}`));
				if (ratio < minimum) failing.push(`${front} on ${back}: ${ratio.toFixed(2)}`);
			}
			expect(failing).toEqual([]);
		});

		test('colours that carry meaning differ from each other', async ({ page }) => {
			await openSignedOut(page);
			const pairs = [
				['danger', 'accent'], ['danger', 'success'], ['accent', 'text'], ['text-muted', 'text'],
				['accent-hover', 'accent'], ['danger-hover', 'danger'],
				['surface-hover', 'surface'], ['surface-active', 'surface-hover'], ['accent-subtle', 'surface'],
				['border', 'surface'], ['surface', 'bg']
			];
			const same = [];
			for (const [a, b] of pairs) {
				if (await tokenColor(page, `--color-${a}`) === await tokenColor(page, `--color-${b}`)) same.push(`${a} = ${b}`);
			}
			expect(same).toEqual([]);
			expect(await tokenColor(page, '--color-backdrop')).toBe('rgba(0, 0, 0, 0.4)');
		});

		test('every kind of button and link shows the focus ring', async ({ page }) => {
			await openSignedIn(page);
			const ring = `2px solid ${await tokenColor(page, '--color-accent')}`;
			const expectRing = async (target) => {
				await target.focus();
				// focus() alone is not keyboard focus, so leave with Tab and come back.
				await page.keyboard.press('Tab');
				await page.keyboard.press('Shift+Tab');
				await expect(target).toBeFocused();
				await expect(target).toHaveCSS('outline', ring);
			};
			for (const selector of ['#sign-out', '.save-button', '.toggle-link', '.edit-link', '.delete-link', '.page-link[href]']) {
				await expectRing(page.locator(selector).filter({ visible: true }).first());
			}
			await openSignedOut(page);
			await expectRing(page.locator('#sign-in-form .show-password'));
			await expectRing(page.locator('#sign-in-form .text-button').first());
		});

		test('default and danger buttons respond to hover, press and disabled', async ({ page }) => {
			const color = (name) => tokenColor(page, `--color-${name}`);
			await openDeleteDialog(page);
			const dialog = page.getByRole('dialog');
			const cancel = dialog.getByRole('button', { name: 'Cancel' });
			await cancel.hover();
			await expect(cancel).toHaveCSS('background-color', await color('surface-hover'));
			await page.mouse.down();
			await expect(cancel).toHaveCSS('background-color', await color('surface-active'));
			await page.mouse.move(0, 0);
			await page.mouse.up();
			const confirm = dialog.getByRole('button', { name: 'Delete account' });
			await confirm.hover();
			await expect(confirm).toHaveCSS('background-color', await color('danger-hover'));
			await confirm.evaluate((button) => { button.disabled = true; });
			await expect(confirm).toHaveCSS('opacity', '0.6');
		});

		test('Edit and Read more look like links', async ({ page }) => {
			await openSignedIn(page);
			for (const selector of ['.edit-link', '.toggle-link']) {
				const button = page.locator(selector).first();
				await expect(button).toHaveCSS('color', await tokenColor(page, '--color-accent'));
				await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
				await expect(button).toHaveCSS('border-top-width', '0px');
			}
		});

		test('Previous looks disabled on the first page', async ({ page }) => {
			await openSignedIn(page, {}, { page: 1 });
			const previous = page.getByRole('link', { name: 'Previous page' });
			await expect(previous).toHaveCSS('border-top-style', 'dashed');
			await expect(previous).toHaveCSS('color', await tokenColor(page, '--color-text-muted'));
			await previous.hover();
			await expect(previous).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
		});
	});
}

// openSignedIn uses a very long email, the case most likely to reach the title.
// The widths include both sides of the 600px and 900px breakpoints.
for (const width of [320, 390, 600, 601, 700, 768, 899, 900, 901, 1024, 1280]) {
	test(`the account bar does not cover the title at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 800 });
		await openSignedIn(page);
		const covered = await page.evaluate(() => {
			// Real text boxes, since the blocks themselves are wider than their text.
			const boxes = (element) => {
				const range = document.createRange();
				range.selectNodeContents(element);
				return [...range.getClientRects()];
			};
			const header = [...document.querySelectorAll('.small-title, .site-header h1, .intro')].flatMap(boxes);
			const account = [...document.querySelector('#account').children].map((el) => el.getBoundingClientRect());
			return account.some((a) => header.some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
		});
		expect(covered).toBe(false);
		expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
		await expect(page.locator('#account')).toHaveCSS('position', width > 900 ? 'absolute' : 'static');
	});
}

test('long words in a note wrap at 390px', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	const word = 'x'.repeat(90);
	await openSignedIn(page, { title: word, body: word, summary: word, tags: [word] });
	expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
	const note = await page.locator('.note').first().evaluate((el) => [el.scrollWidth, el.clientWidth]);
	expect(note[0]).toBe(note[1]);
});

test('a long email on the verify screen wraps at 390px', async ({ page, consoleErrors }) => {
	consoleErrors.allow(/status of 403/);
	await page.setViewportSize({ width: 390, height: 844 });
	await openSignedOut(page);
	await mockAuth(page, {
		'sign-in/email': { status: 403, json: { code: 'EMAIL_NOT_VERIFIED' } },
		'email-otp/send-verification-otp': { json: { success: true } }
	});
	const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
	const verify = page.getByRole('form', { name: 'Verify your email' });

	// The email is shown in the hint, in the error after logging in unverified, and in the resend status.
	await page.locator('#sign-in-email').fill(LONG_USER.email);
	await page.locator('#sign-in-password').fill('long-enough-1');
	await page.getByRole('button', { name: 'Log in' }).click();
	await expect(verify.getByRole('alert')).toContainText(LONG_USER.email);
	expect(await overflow()).toBe(0);
	await verify.getByRole('button', { name: 'Resend code' }).click();
	await expect(verify.getByRole('status')).toContainText(LONG_USER.email);
	await expect(verify.getByRole('status')).toHaveCSS('color', await tokenColor(page, '--color-success'));
	expect(await overflow()).toBe(0);
});

// No screenshot call needed: playwright.config.js saves a full-page one after every test.
const MODES = { light: { colorScheme: 'light' }, dark: { colorScheme: 'dark' }, 'forced colors': { forcedColors: 'active' } };
for (const [mode, options] of Object.entries(MODES)) {
	for (const [name, open] of Object.entries(VIEWS)) {
		test(`US-010: full-page screenshot, ${name}, ${mode}`, async ({ page }) => {
			await page.emulateMedia(options);
			await open(page);
		});
	}
}

test('forced colors keeps borders on cards, buttons, tags and the current page', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await openDeleteDialog(page);
	const system = (name) => page.evaluate((color) => {
		const probe = document.createElement('div');
		probe.style.color = color;
		document.body.append(probe);
		const value = getComputedStyle(probe).color;
		probe.remove();
		return value;
	}, name);
	for (const [selector, color] of [['.editor', 'CanvasText'], ['.note', 'CanvasText'], ['dialog', 'CanvasText'], ['.tag', 'CanvasText'], ['.save-button', 'ButtonText'], ['.page-link[aria-current]', 'Highlight']]) {
		const element = page.locator(selector).first();
		await expect(element, selector).toHaveCSS('border-top-style', 'solid');
		await expect(element, selector).toHaveCSS('border-top-color', await system(color));
	}
});

for (const width of [320, 390]) {
	test(`the show password icon sits inside the field and leaves room to type at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 700 });
		await openSignedOut(page);
		const input = page.locator('#sign-in-password');
		const toggle = page.locator('#sign-in-form').getByRole('button', { name: 'Show password' });
		const [field, icon] = [await input.boundingBox(), await toggle.boundingBox()];
		expect(icon.x).toBeGreaterThan(field.x);
		expect(icon.x + icon.width).toBeLessThanOrEqual(field.x + field.width);
		expect(icon.y).toBeGreaterThanOrEqual(field.y);
		expect(icon.y + icon.height).toBeLessThanOrEqual(field.y + field.height);
		expect(Math.min(icon.width, icon.height)).toBeGreaterThanOrEqual(40);

		const space = await input.evaluate((el) => {
			const style = getComputedStyle(el);
			const sides = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].map((name) => parseFloat(style[name]));
			// Not clientWidth: Chromium leaves an input's padding out of it, other browsers don't.
			return { text: el.offsetWidth - sides.reduce((sum, side) => sum + side, 0), end: parseFloat(style.paddingRight) };
		});
		expect(space.text).toBeGreaterThanOrEqual(160); // about 20 characters
		expect(space.end).toBeGreaterThanOrEqual(icon.width); // text never runs under the icon
	});
}

test('the show password icon changes when the password is visible', async ({ page }) => {
	await openSignedOut(page);
	const toggle = page.locator('#sign-in-form').getByRole('button', { name: 'Show password' });
	const icon = () => toggle.evaluate((el) => getComputedStyle(el, '::before').maskImage);
	const hidden = await icon();
	expect(hidden).toContain('svg');
	await toggle.click();
	await expect(page.locator('#sign-in-password')).toHaveAttribute('type', 'text');
	const shown = await icon();
	expect(shown).toContain('svg');
	expect(shown).not.toBe(hidden);
	await toggle.click();
	expect(await icon()).toBe(hidden);
});

test('an empty required note turns red like the title', async ({ page }) => {
	await openSignedIn(page);
	for (const field of [page.locator('#title'), page.locator('#body')]) {
		await field.fill('something');
		await field.fill('');
		await field.blur();
		await expect(field).toHaveCSS('border-top-color', await tokenColor(page, '--color-danger'));
	}
});

test('a long tag in the saved message wraps at 320px', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 700 });
	await openSignedIn(page);
	const tag = 'x'.repeat(60);
	await page.route('**/api/notes', (route) => (route.request().method() === 'POST'
		? route.fulfill({ status: 201, json: { ...NOTE, tags: [tag] } })
		: route.fallback()));
	await page.locator('#title').fill('Title');
	await page.locator('#body').fill('Body');
	await page.getByRole('button', { name: 'Save note' }).click();
	await expect(page.locator('#message')).toContainText(tag);
	expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('fonts, text widths and box widths', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await openSignedOut(page);
	await expect(page.locator('body')).toHaveCSS('font-family', /system-ui/);
	await expect(page.locator('#verify-code')).toHaveCSS('font-family', /monospace/);
	expect(await page.locator('#verify-code').evaluate((el) => parseFloat(getComputedStyle(el).letterSpacing))).toBeCloseTo(22 * 0.35, 1);
	expect((await page.locator('#sign-in-form').boundingBox()).width).toBe(420);

	await openDeleteDialog(page);
	expect((await page.locator('.page').boundingBox()).width).toBe(736);
	expect((await page.getByRole('dialog').boundingBox()).width).toBeLessThanOrEqual(448);
	const note = page.locator('.note').first();
	await expect(note.locator('.body-preview')).toHaveCSS('white-space', 'pre-wrap');
	await expect(note.locator('.body-preview')).not.toHaveCSS('max-width', 'none');
	await expect(note.locator('.tag').first()).toHaveCSS('font-size', '12px');
	await expect(note.locator('.tag').first()).toHaveCSS('font-weight', '500');
	await expect(note.locator('.note-footer')).toHaveCSS('border-top-style', 'solid');
});
