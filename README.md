# Construction Platform

Frontend prototype for the construction platform, built with React, TypeScript,
Vite, and Tailwind CSS.

## Development

```sh
npm ci
npm run dev
```

## Commit checks

`npm ci` installs a git pre-commit hook (`.githooks/pre-commit`) that runs the Prettier check, ESLint,
the TypeScript check and the tests. A commit is refused if any of them fails. Run the same checks by hand
with `npm run format:check && npm run lint && npm run typecheck && npm test`.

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
