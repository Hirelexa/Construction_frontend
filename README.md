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

## Sign-in (prototype)

The app opens at `/sign-in`; every other route needs a session. Credentials are checked in the browser
(`src/modules/auth/authService.ts`, one demo account shown on the sign-in page) and the session lives in
`src/shared/auth/session.ts`. When the backend has auth, replace `authenticate` with an API call. The
route guard only controls what the UI shows; authorisation must be enforced by the backend.

A first visit on a device shows the animated welcome screen; after one successful sign-in the device
gets the quiet sign-in card. Add `?welcome=1` or `?welcome=0` to `/sign-in` to force either one.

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
