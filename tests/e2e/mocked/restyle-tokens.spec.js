// US-001 restyle: design tokens, light/dark foundation and cascade layers (API mocked).
const { test, expect } = require('../fixtures');
const { mockSession } = require('./mock-api');

// --color-bg in public/tokens.css, as the browser reports it.
const PAGE_BG = { light: 'rgb(247, 247, 245)', dark: 'rgb(25, 25, 25)' };
const LONG_USER = { id: 'user-1', email: 'a.very.long.email.address.for.narrow.screens@subdomain.example-company.com' };
const NOTE = {
	id: '11111111-1111-4111-8111-111111111111',
	title: 'A long note title about planning the summer trip, the packing list and everything still left to book',
	body: 'Pack bags and book the train. '.repeat(12),
	tags: ['travel', 'planning', 'summer', 'family', 'reminders'],
	summary: 'Things to pack and book before the trip.',
	aiGenerated: false,
	createdAt: '2026-12-01T10:00:00.000Z',
	updatedAt: '2026-12-01T10:00:00.000Z'
};

async function openSignedOut(page) {
	await mockSession(page, null);
	await page.goto('/');
	await expect(page.getByRole('form', { name: 'Log in' })).toBeVisible();
}

async function openSignedIn(page) {
	await mockSession(page, LONG_USER);
	await page.route('**/api/tags', (route) => route.fulfill({ json: NOTE.tags }));
	const notes = [NOTE, { ...NOTE, id: '22222222-2222-4222-8222-222222222222', title: 'Short note', body: 'Short body' }];
	await page.route('**/api/notes**', (route) => route.fulfill({ json: { notes, page: 5, pageSize: 10, total: 95, totalPages: 10 } }));
	await page.goto('/?page=5');
	await expect(page.locator('.note')).toHaveCount(2);
}

async function openDeleteDialog(page) {
	await openSignedIn(page);
	await page.getByRole('banner').getByRole('button', { name: 'Delete account' }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
}

const VIEWS = { 'signed out': openSignedOut, 'signed in with notes': openSignedIn, 'delete dialog': openDeleteDialog };

// WCAG contrast of an element's text against its nearest opaque background.
function textContrast(element) {
	const parse = (color) => color.match(/[\d.]+/g).map(Number);
	const luminance = (rgb) => rgb.slice(0, 3)
		.map((value) => value / 255)
		.map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
		.reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
	let node = element;
	while (node.parentElement && parse(getComputedStyle(node).backgroundColor)[3] === 0) node = node.parentElement;
	const background = getComputedStyle(node).backgroundColor;
	// Nothing opaque up to <html> means the browser's white default canvas.
	const behind = parse(background)[3] === 0 ? 'rgb(255, 255, 255)' : background;
	const [light, dark] = [getComputedStyle(element).color, behind]
		.map((color) => luminance(parse(color)))
		.sort((a, b) => b - a);
	return (light + 0.05) / (dark + 0.05);
}

for (const colorScheme of ['light', 'dark']) {
	test.describe(`${colorScheme} mode`, () => {
		test.use({ colorScheme });

		test('the page background is --color-bg', async ({ page }) => {
			await openSignedOut(page);
			await expect(page.locator('body')).toHaveCSS('background-color', PAGE_BG[colorScheme]);
			const token = await page.evaluate(() => {
				const probe = document.createElement('div');
				probe.style.backgroundColor = 'var(--color-bg)';
				document.body.append(probe);
				const color = getComputedStyle(probe).backgroundColor;
				probe.remove();
				return color;
			});
			expect(token).toBe(PAGE_BG[colorScheme]);
		});

		for (const [name, open] of Object.entries(VIEWS)) {
			test(`text and controls are readable: ${name}`, async ({ page }) => {
				await open(page);
				const visible = page.locator('h1, h2, h3, p, label, span, button, input, textarea, select, .page-link').filter({ visible: true });
				const tooFaint = [];
				for (const element of await visible.all()) {
					const ratio = await element.evaluate(textContrast);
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
