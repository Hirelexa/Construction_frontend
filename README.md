# Construction Platform

Frontend prototype for the construction platform, built with React, TypeScript,
Vite, and Tailwind CSS.

## Development

```sh
npm ci
npm run dev
```

## Git hooks

`npm ci` registers the hooks in `.githooks/` (through the `prepare` script). Two hooks run automatically:

- **pre-commit** runs the Prettier check, ESLint, the TypeScript check and the tests. A failing check refuses the commit.
- **pre-push** runs `npm run check`, the same command as CI, so a push that would fail CI is refused.

## Sign-in (connected to the backend)

The app opens at `/sign-in`; every other route needs a session. Sign-in calls the backend
(`POST /api/v1/auth/login`, see `Construction_backend/docs/AUTH_REQUIREMENTS.md`):

- The **access token** (15 minutes) is held in memory only. Nothing about the session is stored in
  `localStorage` or `sessionStorage`.
- The **refresh token** is an HttpOnly cookie that scripts cannot read. On every page load
  `restoreSession()` (in `src/shared/auth/session.ts`) trades it for a new access token, so a reload
  keeps the person signed in, and the token is refreshed automatically a minute before it expires.
- Use `authedFetch` (`src/shared/auth/authedFetch.ts`) for authenticated requests: it adds the token and,
  if the server says it expired, refreshes once and retries.
- Sign out revokes the session on the server and clears the cookie.
- The route guard only controls what the UI shows; the backend enforces access on every request.

To run it locally, start the backend (`Construction_backend`: migrate, then `uv run python -m app.cli seed-dev`,
then the API on port 8000) and sign in with the account the seed command prints. `VITE_API_URL` (see
`.env.example`) points the frontend at the API; the backend must list the frontend's origin in `CORS_ORIGINS`.

The sign-in page always shows the animated welcome panel (CSS 3D scene) beside the form.

## Quality checks

```sh
npm run check
```

This runs ESLint, the test suite, TypeScript checking, and a production build.
The test step collects V8 coverage and writes an HTML report to `coverage/`.
Run `npm run test:coverage` to collect coverage without running the other checks.

## Source structure

- `src/app/` owns app composition, providers, and route definitions.
- `src/modules/` contains feature modules. Each module exposes its app-facing
  API through `index.ts`; modules must not import one another's internals.
- `src/shared/` contains reusable UI, layout, design tokens, and utilities.
- Tests live beside the code they cover; shared test setup is in `src/test/`.

The `@shared/*` and `@modules/*` aliases are configured in Vite and
`tsconfig.json`. Keep those mappings in sync when adding aliases.

Reusable colors, typography, radii, and layout spacing belong in
`src/shared/styles/theme.css`. Use those tokens for repeated design values and
keep one-off geometry local to the component that owns it.

The shared Vitest setup in `src/test/setup.ts` configures Testing Library
cleanup and matchers; keep it while tests depend on those defaults.
