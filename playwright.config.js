const { defineConfig, devices } = require('@playwright/test');

const port = 3100;

module.exports = defineConfig({
	testDir: './tests/e2e',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	reporter: [['list'], ['html', { open: 'never' }]],
	use: {
		baseURL: `http://127.0.0.1:${port}`,
		screenshot: 'on',
		trace: 'retain-on-failure'
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: {
		command: 'node server.js',
		url: `http://127.0.0.1:${port}/style.css`,
		reuseExistingServer: false,
		env: {
			PORT: String(port),
			// Dummy database so e2e runs can never touch the real one. dotenv does not
			// override variables that are already set. Tests mock /api/* with page.route.
			DATABASE_URL: 'postgresql://test:test@127.0.0.1:9/test',
			DATABASE_URL_UNPOOLED: 'postgresql://test:test@127.0.0.1:9/test',
			GEMINI_API_KEY: ''
		}
	}
});
