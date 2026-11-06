# CRM module

Mounted at `/crm/*` by `src/app/App.tsx` through `@modules/crm` (`CrmModule`).

## Routes

| Path                                       | Page                                                                                                                                                   |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/crm`                                     | redirects to `/crm/leads`                                                                                                                              |
| `/crm/leads?tab=&page=&rows=&filters=`     | Leads list                                                                                                                                             |
| `/crm/leads/:leadId?tab=`                  | Lead detail (`activities`, `scoring`, `insights`, `reengaged`, `costsheet`, `sitevisits`, `tasks`, `notes`, `calls`, `emails`, `profile`, `documents`) |
| `/crm/opportunities?tab=&view=list\|board` | Opportunities list / kanban                                                                                                                            |
| `/crm/opportunities/:oppId?tab=`           | Opportunity detail (adds an `opportunity` tab)                                                                                                         |
| `/crm/bookings`, `/crm/bookings/:id`       | Bookings list / form detail                                                                                                                            |
| `/crm/documents`                           | Project documents                                                                                                                                      |

List state (tab, page, rows, filters) lives in the URL. Visible columns, custom tabs and
hidden system tabs are stored in `localStorage` per entity (`crm:*` keys).

## Structure

- `list/` – generic `DataListPage` (tabs, filters modal, column chooser, bulk actions, table,
  pagination). Leads and Opportunities are only configuration: `pages/leadConfig.tsx`,
  `pages/oppConfig.tsx`.
- `detail/` – generic `EntityDetailPage` (left `DetailPanel` + tabs), shared by lead and opportunity.
- `services/` – the mock service layer. Every mutation goes through these and writes activities
  via `activityService.logActivity`.
- `store.ts` + `seed.ts` – in-memory database (`useDb()` subscribes). Seed reproduces the
  reference counts (3328 leads, 321 opportunities, ...; asserted in `crm.test.tsx`).
- UI comes from `@shared/components` and the tokens in `src/shared/styles/theme.css`, which now
  carry the Section 0A look (colours, Inter, type scale, radii). Exact chip/avatar colours live in
  `Badge.tsx` and `Avatar.tsx`; CRM maps statuses to chip tones in `constants.ts`.

## Swapping the mock for a real API

Services are currently **synchronous** functions over `store.ts`. To go remote: make the
functions in `services/` async (fetch + cache), keep their names/signatures otherwise, and
replace `useDb()` with query hooks. Components do not touch the store directly except for
`useDb()` reads.

## TODO(design) – parts not in the reference screenshots

Add-lead form, bulk-import drawer, convert modal, booking initiation, lead-document and
project-document populated lists, cost sheet generator, kanban board, AI generator panel,
chatbot conversation panel, booking Joint Purchaser / Bank / Proof of Payment sections.

## Notes on the previously missing features

- Sidebar: lock/unlock toggle collapses to an icon rail (hover expands); state in `localStorage`.
- Tables: drag a header edge to resize columns; reorder columns by drag-and-drop (or arrows) in the Columns popover.
- Project switcher: Cedar holds all seed data; Maple and Birch start empty (`store.ts` scopes `useDb`).
- Import accepts CSV and XLSX (`read-excel-file`); Export offers CSV and XLSX (`write-excel-file`).
- Insights: `fetchInsights` is mocked; enabled via `INSIGHTS_ENABLED` in `constants.ts`.
- Booking detail renders joint purchasers, bank details, cost sheet items and payments from the booking form data.
