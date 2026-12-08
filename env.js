// Loads environment variables once for the app, migrations and scripts.
// ENV_FILE picks a single env file (e.g. ENV_FILE=.env.test for the test branch),
// so tests can never fall back to the production values in .env.local.
const dotenv = require('dotenv');

const files = process.env.ENV_FILE ? [process.env.ENV_FILE] : ['.env.local', '.env'];
dotenv.config({ path: files, quiet: true });
