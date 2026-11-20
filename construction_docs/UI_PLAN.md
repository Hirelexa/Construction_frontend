# Construction OS: UI Delivery Plan (v2)

Companion to [REQUIREMENTS.md](REQUIREMENTS.md). **Nothing is built yet; work starts only after the requirements are approved.** Goal: finish the UI on **mock data** first.

## 1. Where the repo is today

- React 19 + TS + Vite + Tailwind 4, `react-router-dom`, Vitest. Mock services over an in-memory store (`src/modules/crm/store.ts`, `seed.ts`, `useDb()`).
- Built: `overview` (to be retired from the main nav) and `crm` (Leads, Opportunities, Bookings, Documents, list/detail frameworks, import/export).
- Placeholders only: finance, store, projects, procurement, dashboards, documents, equipment, quality-safety, subcontractors, client-billing, hrms. The unneeded ones stay untouched.
- Shared kit available: Badge, Button, Card, DataTable, Drawer/Modal, Field, Tabs, Timeline, StatusTag, ProgressRing, Pagination, SearchField, Toast, Popover, MultiSelect, Avatar.
- Rules: modules never import each other; shared pieces go in `src/shared`; tokens from `theme.css`.
- Missing: charts, file upload, project context, a theme that matches the PDF.

## 2. Approach

1. **Foundations once**: theme from the PDF, shell, shared widgets, one consistent mock dataset.
2. **PDF is the design source**: follow it pixel by pixel; the PDF file is never edited.
3. **One mock dataset, derived numbers**: dashboards and totals are computed from units, leads, spend, invoices and bookings, so all pages agree.
4. **Reuse CRM patterns** (`DataListPage`, drawers, services + `useDb()`).
5. **One branch per module**; after Phase 0 the modules are independent and can be built in parallel.
6. Each module is done when: screens match the PDF, the 🔴 items for that module are built, empty/loading states exist, a smoke test passes, and `npm run check` is green.

Effort: **S** ≤ 1 day, **M** 2–3 days, **L** 4+ days for one developer (rough).

## 3. Phases

### Phase 0: Foundations, blocks the rest (M)
| # | Task |
|---|---|
| 0.1 | Approve requirements and answer open questions (module name, extended columns, reconciliation recording, "sold" definition) |
| 0.2 | **Theme tokens** measured from the PDF into `theme.css`; restyle shared components |
| 0.3 | **Shell**: top bar (logo, project switcher, Ctrl K search, bell), 6-item icon rail, routes `/dashboard /marketing /sales /inventory /finance /owners`; "Preview as" switch |
| 0.4 | **Shared widgets**: StatTile, SegmentedBar, FilterChips, FileUpload, Money/Indian-format helpers, Legend |
| 0.5 | **Charts**: decide library vs hand-built SVG for bars, bubble map, monthly cash flow, waterfall |
| 0.6 | **Mock dataset** with agreed types for units, parking, leads, channels, spend, bookings, owners, invoices, payments, cash entries, bank lines, documents (figures in REQUIREMENTS §10) |

### Phase 1: Inventory (name TBD) + Dashboard (L)
1.1 Unit model, counters, filters, elevation grid, list view (M) · 1.2 Selected-flat panel, Open-for-booking toggle and bulk action, Hold 48 h, Book-this-flat lead picker (M) · 1.3 Parking grid, basement switcher, list (S) · 1.4 Price list (S) · 1.5 Dashboard from the PDF, computed from the dataset, button wiring, Share update (M).

### Phase 2: Marketing (M/L)
2.1 Channel cards, KPI totals, insight banner, Newest leads (M) · 2.2 Value map + ranked table (S/M) · 2.3 Spend log + Add spend drawer (S) · 2.4 Connect-channel drawer, offline channels, by-channel filter (S) · 2.5 Lead source on lead list/detail, duplicate chip + log (S) · 2.6 Assets library + bulk campaign wizard (M).

### Phase 3: Finance (L)
3.1 Invoices & payments list + detail + received/pending (M) · 3.2 Raise invoice, Record payment with buyer search, printable invoice (M) · 3.3 Milestone setup (S/M) · 3.4 Cash flow: investment, inflow, outflow, Add investment/expense, forecast (M) · 3.5 P&L derived from data (S/M) · 3.6 Reconciliation incl. upload, matched, month-closed states; extra states from the recording (M).

### Phase 4: Owners (L)
4.1 Bookings list with the extended columns and permission hiding via "Preview as" (M) · 4.2 Booking detail + Add booking form (M) · 4.3 Owner directory cards + table + detail tabs (Profile, Units, Payments, Documents) (M) · 4.4 Documents upload (S) · 4.5 Contract template, generate/export, signed-scan upload (M) · 4.6 Send update dialog (S).

### Phase 5: Sales restyle and integration (S/M)
Restyle CRM to the new theme, wire the Inventory lead-picker hand-off, show source fields, point Sales Bookings and Owners Bookings at one dataset.

### Phase 6: Polish (S/M)
Empty/loading/error states, tablet layouts, export on lists, README updates, demo script, `npm run check` green.

## 4. Order and parallelism

```
Phase 0  ──►  Phase 1 Inventory+Dashboard ─┐
              Phase 2 Marketing  ──────────┼─► Phase 5 Sales integration ─► Phase 6 polish
              Phase 3 Finance    ──────────┤
              Phase 4 Owners     ──────────┘
```

**Fastest demo path if time is tight:** Phase 0 → Inventory 1.1–1.2 → Dashboard 1.5 → Owners 4.1–4.3 → Marketing 2.1–2.3 → Finance 3.1–3.2. Defer reconciliation extras, forecast, assets/campaign, contract generation.

## 5. Risks

- Restyling to the PDF theme touches every existing CRM screen. Do it first (0.2), not last.
- Reconciliation depth depends on the recording, which is not available yet.
- Derived numbers expose any inconsistency in the PDF (e.g. 154 vs 142 sold). Resolve before 0.6.
- Contract templates can balloon; keep v1 to placeholder substitution.
- The module rename can ripple (route, label, docs); keep the name in one constant.
- Repo hygiene: add new module paths to `format:check` in `package.json`. A `chore/migrate-npm-to-pnpm` branch exists and could conflict on lockfiles.

## 6. Next step

Review REQUIREMENTS.md §9 (checklist) and §11 (questions). On approval, start Phase 0. A Jira ticket key is needed before branching or committing, per workspace conventions.
