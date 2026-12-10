// US-001 restyle: design tokens, light/dark foundation and cascade layers (API mocked).
const { test, expect } = require('../fixtures');
const { VIEWS, openSignedOut, openSignedIn, tokenColor, contrast } = require('./restyle-helpers');

// --color-bg in public/tokens.css, as the browser reports it.
const PAGE_BG = { light: 'rgb(247, 247, 245)', dark: 'rgb(25, 25, 25)' };
// An element's text colour and its nearest background that isn't fully transparent.
function textColors(element) {
	const transparent = (color) => Number(color.match(/[\d.]+/g)[3]) === 0;
	let node = element;
	while (node.parentElement && transparent(getComputedStyle(node).backgroundColor)) node = node.parentElement;
	const background = getComputedStyle(node).backgroundColor;
	// Nothing opaque up to <html> means the browser's white default canvas.
	return [getComputedStyle(element).color, transparent(background) ? 'rgb(255, 255, 255)' : background];
}

test('every custom property the stylesheets use has a value', async ({ page }) => {
	await openSignedOut(page);
	const { used, unresolved } = await page.evaluate(async () => {
		const sheets = await Promise.all([...document.styleSheets].map(async ({ href }) => (await fetch(href)).text()));
		const css = sheets.join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
		const used = [...new Set([...css.matchAll(/var\(\s*(--[\w-]+)/g)].map((match) => match[1]))];
		const root = getComputedStyle(document.documentElement);
		return { used, unresolved: used.filter((name) => root.getPropertyValue(name).trim() === '') };
	});
	expect(used).toContain('--color-bg');
	expect(unresolved).toEqual([]);
});

for (const colorScheme of ['light', 'dark']) {
	test.describe(`${colorScheme} mode`, () => {
		test.use({ colorScheme });

		test('the page background is --color-bg', async ({ page }) => {
			await openSignedOut(page);
			await expect(page.locator('body')).toHaveCSS('background-color', PAGE_BG[colorScheme]);
			expect(await tokenColor(page, '--color-bg')).toBe(PAGE_BG[colorScheme]);
		});

		for (const [name, open] of Object.entries(VIEWS)) {
			test(`text and controls are readable: ${name}`, async ({ page }) => {
				await open(page);
				const visible = page.locator('h1, h2, h3, p, label, span, button, input, textarea, select, .page-link').filter({ visible: true });
				const tooFaint = [];
				for (const element of await visible.all()) {
					const ratio = contrast(...await element.evaluate(textColors));
					if (ratio < 4.5) tooFaint.push(`${await element.evaluate((el) => el.outerHTML.slice(0, 80))} ${ratio.toFixed(2)}`);
				}
				expect(tooFaint).toEqual([]);
			});
		}
	});
}

test.describe('390px wide screen', () => {
	test.use({ viewport: { width: 390, height: 844 } });

	for (const [name, open] of Object.entries(VIEWS)) {
		test(`no horizontal overflow: ${name}`, async ({ page }) => {
			await open(page);
			const { scrollWidth, clientWidth } = await page.evaluate(() => {
				const { scrollWidth, clientWidth } = document.documentElement;
				return { scrollWidth, clientWidth };
			});
			expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
		});
	}
});

test('hidden elements stay hidden once rules are in layers', async ({ page }) => {
	await openSignedOut(page);
	await expect(page.locator('#account')).toHaveCSS('display', 'none');
	await expect(page.locator('#app-view')).toHaveCSS('display', 'none');
	await expect(page.locator('#sign-up-form')).toHaveCSS('display', 'none');
	await expect(page.locator('#sign-in-form .form-status')).toHaveCSS('display', 'none');

	await openSignedIn(page);
	await expect(page.locator('#cancel-button')).toHaveCSS('display', 'none');
	const label = page.locator('label[for="search-q"]');
	await expect(label).toHaveCSS('width', '1px');
	await expect(label).toHaveCSS('position', 'absolute');
});
