# End-to-end test results

Legend: **PASS-MOCK** = passed with a mocked transport (component or browser-with-route-mocks); **PASS-STATIC** = checked against the contract documents only; **BLOCKED** = needs a live backend or an unpublished contract; **UNTESTED** = nothing was run.
**There are no real-backend results.** No synthetic live data was created.

## Business workflow
| Step | Frontend built | Result |
|---|---|---|
| Project setup → inventory | existing screens; picker lookups for tower/unit/bank account | BLOCKED (live) |
| Sales planning (wizard, preview, approve, activate) | yes | PASS-MOCK (list, detail, wizard unsaved warning, retry key, stale 409); live BLOCKED |
| Workbook check ₹302,628,000 / 123,738,050 to April / 163,682,550 to June | acceptance fixture in `planning.test.ts` (client arithmetic) | PASS-MOCK. **Not compared with backend responses** (BLOCKED) |
| Marketing projections | editor with exact ratios, preview, submit | PASS-MOCK (assumptions, workbook reader); live BLOCKED |
| CRM leads → booking → agreement | existing screens, unchanged | UNTESTED here |
| Milestone certification | Certificates tab (preview impact, issue, revoke) | PASS-MOCK (list, create gated by certification:certify); impact preview and revoke UNTESTED; live BLOCKED |
| Billing batches (preview, create, submit, approve, issue) | yes, certificate picker | PASS-MOCK; live BLOCKED |
| Customer payments, proof, verification, clearance | yes | PASS-MOCK (form validation, gating); live BLOCKED |
| Bank reconciliation | refund bank-line match; legacy reconciliation unchanged | UNTESTED |
| Collections, follow-ups, promises | yes | PASS-MOCK (register, create validation, permission); live BLOCKED |
| Cash-flow forecast, scenarios | yes | PASS-MOCK (pending/empty/list); live BLOCKED |
| Management dashboard, action center | yes | PASS-MOCK (drill-down links by role, mark-read does not call an action) |

## Scenarios requested
| Scenario | Result |
|---|---|
| Partial payments and overdue collections | PASS-MOCK for display (ageing, overdue totals); logic is server-side, BLOCKED |
| Payment proof verification | PASS-MOCK (action filtering by permission); live BLOCKED |
| Disputes and attachments | dispute action built; **attachments not possible** (contract gap); live BLOCKED |
| Loans, refunds | PASS-MOCK (create validation, refund reject with reason, approve disabled by role); live BLOCKED |
| Cancellations | UNTESTED |
| Forecast scenarios | PASS-MOCK (list, New scenario gated) |
| Excel import/export | PASS-MOCK (mapping, duplicate and row checks, kinds, export date validation); no real file upload through a server — BLOCKED |
| Approval and rejection | PASS-MOCK (billing, refund) |
| Notification and action states | PASS-MOCK |
| Permission restrictions | PASS-MOCK (see RBAC_TEST_MATRIX.md); server enforcement BLOCKED |
| Cross-project data isolation | BLOCKED (needs two projects live). Frontend keys every query by project ID and drops results when the project changes; not verified against a server |
| Persistence after refresh | BLOCKED (`e2e/live-smoke.mjs` does this, never run). Client-side: URL-held filters and the remembered forecast ID survive reload (unit-level only) |
| Idempotency (replay, changed body → 409) | client side PASS-MOCK; server side BLOCKED |

## Counts
- Unit and component tests: 1538 passed, 12 failed (the 12 fail identically on the base commit f97028f).
- Browser (mocked API): 96 page loads, 0 defects remaining.
- Real backend: 0 tests run.
