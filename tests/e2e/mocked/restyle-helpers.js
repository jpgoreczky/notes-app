// Opens each view with mocked data, shared by the restyle specs.
const { expect } = require('../fixtures');
const { mockSession } = require('./mock-api');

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

async function openSignedIn(page, changes = {}, { page: number = 5 } = {}) {
	await mockSession(page, LONG_USER);
	await page.route('**/api/tags', (route) => route.fulfill({ json: NOTE.tags }));
	const notes = [{ ...NOTE, ...changes }, { ...NOTE, id: '22222222-2222-4222-8222-222222222222', title: 'Short note', body: 'Short body' }];
	await page.route('**/api/notes**', (route) => route.fulfill({ json: { notes, page: number, pageSize: 10, total: 95, totalPages: 10 } }));
	await page.goto(`/?page=${number}`);
	await expect(page.locator('.note')).toHaveCount(2);
}

async function openDeleteDialog(page) {
	await openSignedIn(page);
	await page.getByRole('banner').getByRole('button', { name: 'Delete account' }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
}

const VIEWS = { 'signed out': openSignedOut, 'signed in with notes': openSignedIn, 'delete dialog': openDeleteDialog };

// The colour a token resolves to in the page's current colour scheme.
function tokenColor(page, token) {
	return page.evaluate((name) => {
		const probe = document.createElement('div');
		probe.style.backgroundColor = `var(${name})`;
		document.body.append(probe);
		const color = getComputedStyle(probe).backgroundColor;
		probe.remove();
		return color;
	}, token);
}

// WCAG contrast ratio of two opaque colours, as the browser reports them.
function contrast(first, second) {
	const luminance = (color) => color.match(/[\d.]+/g).slice(0, 3).map((value) => value / 255)
		.map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
		.reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
	const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
	return (light + 0.05) / (dark + 0.05);
}

module.exports = { LONG_USER, NOTE, VIEWS, openSignedOut, openSignedIn, openDeleteDialog, tokenColor, contrast };
