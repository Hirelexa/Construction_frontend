# Modules

One folder per module (crm, hrms, projects, ...). Everything specific to that
module lives inside it: pages, components, data/api, hooks.

Rules

- Import UI building blocks from `@shared/components` and `@shared/utils/...`.
- Use semantic design tokens from `src/shared/styles/theme.css` for reusable
  colors, typography, spacing, and radii. Keep one-off layout values local.
- Need a reusable visual treatment? Add it to `src/shared/styles/theme.css`
  or `src/shared/components/` so every module gets it.
- Modules should not import from other modules; promote shared pieces to `src/shared`.
- Expose each module's supported API from its `index.ts`; app-level code should
  not import module internals directly.

Layout of a module (see `overview/`):

    modules/overview/
      index.ts
      OverviewPage.tsx
      data.ts
      components/

A module can group several features, each in its own folder with its own `index.ts`
(see `crm/`). Features inside one module do not import each other either.

App-level routing should import module pages from their public entry points.
