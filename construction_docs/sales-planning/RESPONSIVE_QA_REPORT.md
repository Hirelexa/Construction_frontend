# Responsive QA report

**Type of test: real browser (Chrome via Playwright) against the Vite dev server, with the API *mocked in the browser* (`context.route`).** No backend was running, so this verifies layout and client behaviour, not server behaviour. Date: 2026-12-21.

## Result
- 16 pages × 6 widths (375, 390, 768, 1024, 1440, 1920 px) = **96 page loads**.
- Page-level horizontal overflow: **0**. Script errors: **0**. Elements wider than the viewport outside a scroll container: **0**.
- Screenshots reviewed at 375 (first pass), 390 and 1024 (second pass) and 1440 (first pass).

Pages: management overview, action center, sales plans list, plan detail, import/export (import and export tabs), customer payments (follow-ups, loans, refunds), rolling forecast, scenarios, customer statement, marketing projections, milestones billing, and `/crm/dashboard` as a control.

## Defects found and fixed
| # | Where | Defect | Fix |
|---|---|---|---|
| 1 | App shell, 768 px | Every page scrolled 32 px sideways: the search button in the top bar is `shrink-0` with `w-full` from `md`, so it pushed the user menu past the viewport. Reproduced on the existing `/crm/dashboard` too. | `md:min-w-0 md:shrink` on the button (`ProjectShell.tsx`). Re-measured: 768 px scroll width = 768. |
| 2 | Finance and Sales section tabs, 375 px | Labels wrapped to three lines inside the pill. | `whitespace-nowrap`; the bar already scrolls horizontally. |
| 3 | Import/export, 375 px | The "what to import" switch was wider than the screen. | Scrollable container. |
| 4 | Plan detail, compare, billing, marketing results | Raw ID fragments (tower, booking, owner, channel) shown in tables. | Names via `useDirectory`. |

## Not verified in the browser
- Modal and drawer dimensions, validation messages and permission-based visibility were exercised only in component tests (`spcfCredit`, `spcfWorkflows`, `rbacMatrix`), not by clicking in the browser.
- Loading, error and empty states: the mocked API always answered, so error states were not seen in the browser (they are covered in component tests).
- Real data volumes (hundreds of rows) were not rendered.
- Deep links were opened directly (every page above was loaded by URL, which is a deep link); redirects after sign-in were not tested.
