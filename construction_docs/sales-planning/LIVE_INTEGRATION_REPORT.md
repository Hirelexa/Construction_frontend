# Live integration report

**Status: BLOCKED. No test in this report ran against a real backend.** On 2026-12-21 nothing was listening on `localhost:8000` (`/api/v1/health` and `/docs` returned no response), and no backend start-up instructions or synthetic credentials had been published to `Implementation_References/`. The frontend was not pointed at any other server, and no data was read or written.

## What exists and is ready
| Item | State |
|---|---|
| Frontend dev server (Vite, `VITE_API_URL` default `http://localhost:8000`) | works; was run for the mocked browser pass |
| `e2e/live-smoke.mjs` + `e2e/README.md` | written, syntax-checked, **never executed**. Real browser, no request interception, refuses non-local backends, needs `LIVE_EMAIL`/`LIVE_PASSWORD` of a synthetic account. Loads 14 planning pages, reloads each (persistence), records failed `/api/v1` requests and script errors to `e2e/live-results.json`. |
| Contract match (static) | 79 operations (68 RC2 + 11 supplement) exist in the runtime export; see FRONTEND_BACKEND_CONTRACT_DIFF.md |

## What is verified only statically or with mocks (not live)
- Request/response shapes, paths, parameters, required query parameters (`as_of`, `forecast_id`, `source_id`, `date_from`/`date_to`).
- Idempotency: the client sends one UUID (36 chars, inside the runtime's 8–100) per command intent, reuses it for identical retries and mints a new one when the body changes; commands without a key fail before any network call. **Server behaviour (replay returns stored answer; changed body → 409) is unverified live.**
- Error handling for 409 stale version, 403, 404 and network timeouts (mocked).

## Blocked until a backend is reachable
Every item in END_TO_END_TEST_RESULTS.md marked BLOCKED, plus: login and refresh against the real auth endpoints; real approval workflows (backend README says submission fails closed with 503 `approval_unavailable` until workflows exist for `sales_plan`, `marketing_plan`, `billing_batch`, `refund_request`); forecast jobs (need the worker `run-forecasts`); file scanning (`scan-documents`); the actual field-level behaviour of supplement operations.

## Needed from the backend session to proceed
1. Base URL and how to start it, with a disposable database.
2. A synthetic organisation with one Administrator and one user per default role (Accounts, Project manager, Sales executive).
3. Seed (or a script) for: project, towers/units, payment plan, a workbook-matching sales plan (₹302,628,000 fixture), approval workflows for the four subject types, a bank account with a reconciled opening balance.
4. The worker commands running (`run-forecasts`, `process-outbox`, `scan-documents`).
5. Publication of the contract for the still-open gaps (below).

## Gaps the task asked to integrate once published — none is published yet
The runtime export keeps RC2 byte-for-byte (every RC2 schema matches by properties), and supplement 1 adds only the 11 operations above. So the following remain **not implemented, by design (no invented endpoints or fields)**:
| Gap | Current frontend behaviour |
|---|---|
| Marketing Excel server-side import | marketing workbook read in the browser into the editor; server `kind=marketing` not used |
| Collection Excel import | explained as unavailable |
| Dispute document attachments | no upload; explained in the follow-up drawer |
| Refund customer/booking details | refund list shows amount, status, reason only |
| Latest forecast retrieval | last-opened forecast ID kept in `localStorage` per project |
| Notification deep links | mapped client-side (`shared/notifications/links.ts`) |
| Salesperson / channel-partner allocations | not built |
| Inventory exclusion reasons | not built (billing exclusions from `previewBilling` are shown) |
| Revision history and reasons | plan/certificate `history` and audit lists are shown where the contract has them; no revision-reason timeline |
Resolved by supplement 1 (frontend done, untested live): certification permissions and certificates UI, planning user lookup.
