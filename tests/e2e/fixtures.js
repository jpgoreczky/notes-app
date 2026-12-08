// Shared test fixture: every test fails if the page logs a console error or throws.
const base = require('@playwright/test');

const test = base.test.extend({
	consoleErrors: [async ({ page }, use) => {
		const errors = [];
		page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
		page.on('pageerror', (error) => errors.push(error.message));
		await use(errors);
		base.expect(errors, 'console errors on the page').toEqual([]);
	}, { auto: true }]
});

module.exports = { test, expect: base.expect };
