// Shared test fixture: every test fails if the page logs a console error or throws.
// A test that triggers an expected failed request (e.g. a 401 from a wrong password,
// which Chromium logs as "Failed to load resource") can allow that exact message with
// consoleErrors.allow(/status of 401/).
const base = require('@playwright/test');

const test = base.test.extend({
	consoleErrors: [async ({ page }, use) => {
		const errors = [];
		const allowed = [];
		page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
		page.on('pageerror', (error) => errors.push(error.message));
		await use({ errors, allow: (pattern) => allowed.push(pattern) });
		const unexpected = errors.filter((text) => !allowed.some((pattern) => pattern.test(text)));
		base.expect(unexpected, 'console errors on the page').toEqual([]);
	}, { auto: true }]
});

module.exports = { test, expect: base.expect };
