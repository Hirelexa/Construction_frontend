# FP&A remaining gaps

Contract RC4: Bonsai_RC4_OpenAPI.json sha256 `9113bc79f4a1c24958cb774765e0a15f00769b66ce4320430ce64774b081132e` (61 operations, 81 schemas).
Contract RC4.1: Bonsai_RC4_1_OpenAPI.json sha256 `67440c1a7c32888d80dd35c3ac5500b12c75f2be265b4a41e020bae0bf912954` (11 operations; additive).
Runtime: `../Implementation_References/RC4_runtime/openapi.json` sha256 `db0f29cb03bc4d723c1b488389e0ab5663bdecd7270849fc71c7e7e6adec5ff0`; backend readiness PARTIAL.
Frontend: http://127.0.0.1:5173/crm/finance/fpna (use 127.0.0.1, not localhost). API: http://127.0.0.1:8099 (local synthetic database only).

## Waiting for the backend (published correction not yet live on 23 December)

| Gap                     | What is observed                                                                                                                                                                                  | What unblocks it                                                                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F24 collections         | construction-linked ₹7,56,57,000 against ₹10,31,56,950; through April ₹10,55,69,300 against ₹12,37,38,050; through June ₹13,61,82,600 against ₹16,36,82,550 (booking and agreement match exactly) | release by progress eligibility per tower in the plan engine                                                                                                        |
| F24 saving              | "The plan sells 6 flats of a tower that has 4 left" (tower C has none)                                                                                                                            | flat inventory that fits the workbook, tower C, plan persistence                                                                                                    |
| F14                     | with-funding minus operations-only closing differs from the new funding by ₹6,82,849.37 (debt service changes)                                                                                    | backend confirmation or correction; exact ₹50/100/5/50/120 lakh case                                                                                                |
| F22                     | consolidation of two projects works; internal-transfer elimination cannot be exercised                                                                                                            | a way to record an inter-project transfer, or a seeded case                                                                                                         |
| F03                     | paid-expense path exact; the unpaid-invoice and commitment composition cannot be created through an API                                                                                           | a seeded case or a contractor-bill API                                                                                                                              |
| Forecast list order     | `GET /forecasts` returns oldest first (contract: newest first); `limit=1` returns the oldest                                                                                                      | fix the order; the frontend sorts meanwhile                                                                                                                         |
| Automatic recalculation | observed (forecast pairs appear after changes) but undocumented in the contract and with no state field (pending, running, failed)                                                                | a contract field for the trigger and the state of a recalculation                                                                                                   |
| Permissions             | the edit grant cannot submit; no department scope; Marketing Head cannot list lead sources; Viewer cannot list users                                                                              | decide the intended rights: a `submit` grant or allowing the maker to submit, department scope, channel list for the marketing role, the `people` lookup (proposed) |
| Contract gaps           | `marketing_plan` mapping module and the debt-evidence response schema (proposed changes exist)                                                                                                    | accept the proposal                                                                                                                                                 |

## Blocked by the missing source

- **F09 procurement**: no purchase-order, goods-receipt or supplier-invoice source exists. See `RC4_TO_RC5_INTEGRATION_DEPENDENCIES.md`. The contractor equivalent passes and is not procurement coverage.

## Not built (by design or contract)

- Milestone-based allocation (no milestone snapshot from the server); AI-recommended allocation uses a reviewed rule-based insight whose existence the server does not verify; recognized revenue (no accounting source); free-text search on lists (the contract has none); inter-project transfers.
- The server supplies no construction-progress percentage or cumulative eligibility figure; the collections basis says so and shows only the stages, demands, receipts and schedules that it supplies.
- "Current eligible demand" and "previous valid demands" of a billing run are in the billing preview (Milestones › Billing); the FP&A panel links to it rather than repeating it.

## Left behind on the local test server (synthetic)

Test budgets in several fiscal years (including FY2034), extra facilities and draws, a Tower C and a bank account on the Isolation project, disposable lenders, spend and payment entries dated 22 and 23 December 2026, and the unmatched/matched bank rows from the runs.

## Tests

- Failing tests are classified in `FPNA_UAT_RESULTS.md` section 6; none is a regression from this work. Several FP&A screens (departments, projects, revenue, cash registers, reconciliation, reports) are covered by live checks and the text audit but have no dedicated component test.

## Gaps after the final stabilisation phase (23 December 2026)

| Gap                                                                                             | Owner             | Detail                                                            |
| ----------------------------------------------------------------------------------------------- | ----------------- | ----------------------------------------------------------------- |
| Plan lines dated before activation are dropped from the forecast                                | backend           | defect 1; F24                                                     |
| Reversing an approved bank match from the Matching screen is refused                            | backend           | defect 8                                                          |
| The organization cash register counts matched transfer legs as cash                             | backend           | defect 9; F22                                                     |
| Forecast comparison returns 404                                                                 | backend           | defect 10; no screen uses it                                      |
| Four insight rules missing                                                                      | backend           | F17                                                               |
| F03, F10, F11 exact fixtures                                                                    | backend           | `FRONTEND_FIXTURE_REQUESTS.md`                                    |
| The Accounts Checker holds no approval grant; edit does not include submit                      | business decision | `RC4_BUSINESS_SIGNOFF.md`                                         |
| The older Finance "Collection matrix" and "Rolling forecast" screens were not exercised for F24 | frontend          | need a scenario from the plan page and a role that can create one |
| Closed-period transfer checks were not repeated in the browser                                  | frontend          | covered by the backend's own tests                                |
| Procurement and accounts payable                                                                | RC5               | F09                                                               |

## Update, evening of 23 December 2026

Closed: forecast list order, historical forecast for the collection forecast and matrix, `marketing_plan`, submit grants, milestone template repeat, lead sources for the Marketing Head, the destination-project approval workflow. Still open:

| Gap                                                                                                          | Owner                          |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| FP&A Rolling cash flow collections for November to January (cash register re-dates or drops past plan lines) | backend                        |
| Reversing an approved bank match from the screen (versions cannot be read)                                   | backend                        |
| Organization cash register counts matched transfer legs                                                      | backend                        |
| Match submit needs `fpna_bank:act` (an Accounts Maker cannot send their own match)                           | backend, RC4.3                 |
| Department scope; bank-reconciliation maker-checker screens; forecast versioning                             | backend, RC4.3 (not published) |
| F03, F10, F11, Workflow A and E fixtures; four insight rules                                                 | backend                        |
| The importer's tower plans, and the queue's `allowed_actions` for a non-Checker, not re-tested               | frontend                       |
| Procurement and accounts payable                                                                             | RC5                            |

## After RC4.3 (evening of 23 December 2026)

Closed: bank match maker-checker screens, department access (screen and enforcement of what the server closes), forecast versioning (history, recalculation, comparison), reversal of an approved match from the screen, the Reverse dialog's stale versions. Open on the frontend: export, search and browser-history checks for a department-limited person, multiple role assignments on one person, the Consolidated screen for a transfer run from a project with no organization forecast, and the dashboard totals in the browser for a limited person. Open on the backend: the employee register columns and effective access of another person, a per-person draft owner for matches, monthly figures in forecast versions, and defects 1 and 9 of `BACKEND_DEFECT_HANDOFF.md`.
