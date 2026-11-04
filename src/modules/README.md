# Modules

One folder per module (crm, hrms, projects, ...). Everything specific to that
module lives inside it: pages, components, data/api, hooks.

Rules

- Import UI building blocks and design tokens from `@shared/...` only. Never hard-code
  colours, font sizes, weights or button styles inside a module.
- Need a new look (colour, text size, button size)? Add it to `src/shared/styles/theme.css`
  or `src/shared/components/` so every module gets it.
- Modules should not import from other modules; promote shared pieces to `src/shared`.

Layout of a module (see `overview/`):

    modules/crm/
      CrmPage.jsx
      data.js
      components/
