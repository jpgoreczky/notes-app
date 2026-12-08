const { defineConfig, devices } = require('@playwright/test');

const MOCKED_PORT = 3100;
const INTEGRATION_PORT = 3101;
const dummyDb = 'postgresql://test:test@127.0.0.1:9/test';

module.exports = defineConfig({
	testDir: './tests/e2e',
	// One worker: integration tests share one IP against Neon Auth's rate limits.
	workers: 1,
	forbidOnly: !!process.env.CI,
	reporter: [['list'], ['html', { open: 'never' }]],
	use: {
		screenshot: { mode: 'on', fullPage: true },
		trace: 'retain-on-failure',
		...devices['Desktop Chrome']
	},
	projects: [
		{
			// UI tests with /api/* mocked in the browser; the server gets dummy database and auth URLs.
			name: 'mocked',
			testDir: './tests/e2e/mocked',
			use: { baseURL: `http://localhost:${MOCKED_PORT}` }
		},
		{
			// Real server against the Neon "test" branch (database + Neon Auth).
			name: 'integration',
			testDir: './tests/e2e/integration',
			use: { baseURL: `http://localhost:${INTEGRATION_PORT}` }
		}
	],
	webServer: [
		{
			command: 'node server.js',
			url: `http://localhost:${MOCKED_PORT}/style.css`,
			reuseExistingServer: false,
			env: {
				PORT: String(MOCKED_PORT),
				// Load no env file at all, so nothing can reach production.
				ENV_FILE: '/dev/null',
				DATABASE_URL: dummyDb,
				DATABASE_URL_UNPOOLED: dummyDb,
				NEON_AUTH_BASE_URL: 'http://127.0.0.1:9/neondb/auth',
				NEON_AUTH_COOKIE_SECRET: 'mocked-tests-cookie-secret-0123456789abcdef',
				GEMINI_API_KEY: ''
			}
		},
		{
			command: 'node server.js',
			url: `http://localhost:${INTEGRATION_PORT}/style.css`,
			reuseExistingServer: false,
			env: { PORT: String(INTEGRATION_PORT), ENV_FILE: '.env.test', GEMINI_API_KEY: '' }
		}
	]
});
