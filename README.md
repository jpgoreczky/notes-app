# notes-app

A small notes app: Express 5, Postgres on Neon, and a vanilla JS frontend. Users sign in with Neon Auth (Managed Better Auth).

## Setup

```sh
npm install
neon env pull          # writes Neon variables into .env.local
npm run migrate
npm start              # http://localhost:3000
```

## Environment variables

Set these in `.env.local` (never commit it). Names only; get the values from Neon or generate them.

| Name | Source | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `neon env pull` | Pooled Postgres connection for the app |
| `DATABASE_URL_UNPOOLED` | `neon env pull` | Direct connection for migrations |
| `NEON_AUTH_BASE_URL` | `neon env pull` | The branch's Neon Auth server; the app proxies `/api/auth/*` to it |
| `NEON_AUTH_JWKS_URL` | `neon env pull` | Neon Auth public keys (not used by the app yet) |
| `NEON_AUTH_COOKIE_SECRET` | `openssl rand -base64 32` | Signs the session data cookie. 32+ characters. Not provided by Neon |
| `NEON_API_KEY` | `neon api-keys create --name <name> --project-id <project>` | Project-scoped Neon API key, used only to delete Neon Auth users when someone deletes their account. Never commit it. Without it, account deletion returns 503 |
| `NEON_PROJECT_ID` | Neon console or `.neon` | Project for the account-deletion API call |
| `NEON_BRANCH_ID` | `neon env pull` | Branch whose Neon Auth users are deleted |
| `GEMINI_API_KEY` | Google AI Studio (optional) | AI tags and summaries; falls back to simple local rules without it |
| `ENV_FILE` | optional | Load a single env file instead of `.env.local`, e.g. `ENV_FILE=.env.test` |

## Tests

```sh
npm test               # unit tests, DB tests, then Playwright
```

- Unit tests: `node --test` (`tests/unit`).
- DB tests: `node --test` (`tests/db`) against the Neon **test** branch from `.env.test`, inside a rolled-back transaction.
- Playwright `mocked` project: UI tests with `/api/*` mocked in the browser; the server runs with dummy database and auth URLs and loads no env file.
- Playwright `integration` project: the real server against the Neon **test** branch, configured in `.env.test` (create it with `neon env pull --branch test --file .env.test`, then add a `NEON_AUTH_COOKIE_SECRET`). Helpers refuse to run unless `.env.test` points at the `test` branch.
- Run migrations on the test branch with `ENV_FILE=.env.test npm run migrate`.
