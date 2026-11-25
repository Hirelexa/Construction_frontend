# CRM module

Everything built for the Construction OS requirement lives here. The product UI never says "CRM":
it is the code-level name for this group of features.

| Feature     | Route         | Notes                                                                  |
| ----------- | ------------- | ---------------------------------------------------------------------- |
| `dashboard` | `/dashboard`  | Project overview computed from the shared mock dataset                 |
| `marketing` | `/marketing`  | Channels, lead sources, spend, cost per lead                           |
| `campaign`  | `/campaign/*` | Lists, segments, campaigns (plan, track), automations, analytics (API) |
| `sales`     | `/sales/*`    | Leads, opportunities, bookings, documents (own mock store)             |
| `inventory` | `/inventory`  | Flats and parking, open for booking                                    |
| `finance`   | `/finance/*`  | Invoices, payments, cash flow, P&L, reconciliation                     |
| `owners`    | `/owners/*`   | Bookings, owner directory, KYC, documents, contracts (API)             |

Rules

- App code imports only from `@modules/crm` (see `index.ts`), never from a feature folder.
- Features do not import each other. Shared data, selectors and UI live in `src/shared`
  (`@shared/data`, `@shared/components`, ...).
- Do not put "CRM" in user-visible text, URLs or storage keys.
- `sales` keeps its own README with its routes and the mock-service layer.
