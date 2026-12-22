# FP&A (RC4 and RC4.1) - implementation status

Contract RC4: Bonsai_RC4_OpenAPI.json sha256 `9113bc79f4a1c24958cb774765e0a15f00769b66ce4320430ce64774b081132e` (61 operations, 81 schemas).
Contract RC4.1: Bonsai_RC4_1_OpenAPI.json sha256 `67440c1a7c32888d80dd35c3ac5500b12c75f2be265b4a41e020bae0bf912954` (11 operations; additive).
Runtime: `../Implementation_References/RC4_runtime/openapi.json` sha256 `db0f29cb03bc4d723c1b488389e0ab5663bdecd7270849fc71c7e7e6adec5ff0`; backend readiness PARTIAL.
Frontend: http://127.0.0.1:5173/crm/finance/fpna (use 127.0.0.1, not localhost). API: http://127.0.0.1:8099 (local synthetic database only).

## Summary
- 25 screens: the 22 RC4 screens, the organization consolidated forecast (S17b) and two RC4.1 setup screens (S24 lenders, S25 financial sources).
- 61/61 RC4 operations and 11 RC4.1 operations have a typed adapter generated from the contracts; every RC4 operation was called live at least once. Responses of 33 of the 36 GET operations were validated field by field against the contract schema (0 differences); the other 3 (get cash, insight, match by id) returned 200 without a schema check.
- `check_rc4.py --runtime` passed the inventory check.
- Operations stay gated by `VITE_RC4_OPERATIONS` (set to `all` in the ignored local env file) until a deployment confirms them.
- Checks: eslint clean, tsc clean, prettier clean on all files changed here, production build OK, FP&A tests 59 + 6 setup tests pass.
- Full suite: 79 failures, all also failing on untouched HEAD 8176003 (93 there); 0 new. The date-sensitive workerDocuments test is a flake: it passes and fails on the untouched HEAD at the same fixed date.

## Screens
| Code | Screen | Route | Components | Permission | Operations | Test | Observed result | Blocker |
|---|---|---|---|---|---|---|---|---|
| S01 | CFO overview | /crm/finance/fpna/overview | Overview.tsx | fpna_dashboard:view | rc4GetContext, rc4GetOverview, rc4ListInsights | fpna.test.tsx | Live: renders real figures, incomplete banner lists unavailable sources, recognized revenue shown as "—" (never 0). | none |
| S02 | Annual planner | /crm/finance/fpna/budgets | Planner.tsx, planParts.tsx | fpna_budget:view | rc4ListLookups, rc4ListBudgets, rc4CreateBudget, rc4PreviewBudget, rc4GetBudget, rc4ActBudget | fpna.test.tsx (decisions, stale, draft note) | Live: lists real budgets; UI create (preview then save) returned 201 and opened the draft. | none |
| S03 | Department allocations | /crm/finance/fpna/departments | Departments.tsx, Allocations.tsx | fpna_budget:view | rc4ListAllocations, rc4ListUtilization | none (rendering checked live) | Live: renders; no component test. | none |
| S04 | Project allocations | /crm/finance/fpna/projects | ProjectsView.tsx, Allocations.tsx | fpna_budget:view | rc4ListAllocations, rc4ListUtilization | none (rendering checked live) | Live: renders; no component test. | none |
| S05 | Twelve-month grid | /crm/finance/fpna/monthly | Grid.tsx, BasisPicker.tsx, gridModel.ts | fpna_budget:view | rc4ListLookups, rc4PreviewBudget, rc4CreateBudget, rc4GetBudget, rc4ListUtilization | gridModel.test.ts, money.test.ts | Live: UI preview 200 and create 201 for a one-line FY2033 budget; request used YYYY-MM months and UUID line keys (two defects found by this run and fixed). Basis methods use server snapshots. | none |
| S06 | Budget utilisation | /crm/finance/fpna/utilization | Utilization.tsx | fpna_budget:view | rc4ListUtilization | fpna.test.tsx | Live: renders real rows; response schema-validated. | none |
| S07 | Carry-forward and redistribution | /crm/finance/fpna/carry | CarryView.tsx, Movements.tsx | fpna_transfer:view | rc4ListUtilization, rc4PreviewAdjustment, rc4CreateAdjustment, rc4ListAdjustments, rc4GetAdjustment, rc4ActAdjustment | moveModel.test.ts | Live API: carry/spread/transfer/reserve/lapse/supplement/defer approved by a second person (F04-F07); UI: "Create a budget proposal" from an insight returns a server preview. | none |
| S08 | Transfers and supplements | /crm/finance/fpna/transfers | TransfersView.tsx, Movements.tsx | fpna_transfer:view | rc4ListUtilization, rc4PreviewAdjustment, rc4CreateAdjustment, rc4ListAdjustments, rc4GetAdjustment, rc4ActAdjustment | moveModel.test.ts | Live API as for carry; no component test. | none |
| S09 | Revision history | /crm/finance/fpna/revisions | Revisions.tsx | fpna_budget:view | rc4GetBudget, rc4ReviseBudget, rc4ListVersions, rc4ListAdjustments, rc4ListAudit | revisionCompare.test.ts | Live API: revision draft created (preview digest then revise); screen renders. | none |
| S10 | Revenue planning | /crm/finance/fpna/revenue | Revenue.tsx | fpna_revenue:view | rc4ListRevenue, rc4CreateRevenuePlan, rc4ListRevenuePlans, rc4ActRevenuePlan, rc4GetRevenuePlan | none (rendering checked live) | Live API: plan created, submitted, approved; recognized revenue null. | none |
| S11 | Cash inflows | /crm/finance/fpna/inflows | Inflows.tsx, CashRegister.tsx | fpna_cash:view | rc4ListCash, rc4GetCash | none (rendering checked live) | Live: renders real cash entries. | none |
| S12 | Cash outflows | /crm/finance/fpna/outflows | Outflows.tsx, CashRegister.tsx | fpna_cash:view | rc4ListCash, rc4GetCash | none (rendering checked live) | Live: renders real cash entries. | none |
| S13 | Company facilities | /crm/finance/fpna/facilities | Facilities.tsx, CustomRows.tsx | fpna_debt:view | rc4ListLookups, rc4ListFacilities, rc4CreateFacility, rc4GetFacility, rc4ActFacility, rc4CreateDebtEvent, rc4ListDebtEvents, rc4ActDebtEvent | customSchedule.test.ts | Live API: custom-schedule facility created, approved by a second person, activated with basis "contractual"; dedicated evidence upload, scan, draw event approved; draw above sanction refused (409). UI form opens with no overflow at 375/768/1440. | none |
| S14 | Debt schedule | /crm/finance/fpna/schedules | Schedule.tsx, CustomRows.tsx | fpna_debt:view | rc4GetFacility, rc4SimulateDebt, rc4GetSchedule, rc4ListDebtEvents, rc4GetDebtEvent | customSchedule.test.ts | Live: simulation (zero interest, nonzero, moratorium capitalized, partial draws, custom rows) and schedule on record. | none |
| S15 | Bank reconciliation | /crm/finance/fpna/matching | Matching.tsx | fpna_bank:view | rc4ListCash, rc4GetCash, rc4ListBankRows, rc4ProposeMatch, rc4ListMatches, rc4ActMatch, rc4ListChecks, rc4GetMatch, rc4ListExceptions, rc4ActException | none (rendering checked live) | Live API: split match 200000+100000 cleared once, replay idempotent, reversal restores unmatched (F13); version read from cash state. | none |
| S16 | Budget reconciliation | /crm/finance/fpna/reconciliation | BudgetRecon.tsx | fpna_reconcile:view | rc4ListChecks, rc4ListExceptions, rc4ActException | none (rendering checked live) | Live: renders checks. | none |
| S17 | Rolling cash flow | /crm/finance/fpna/forecast | Forecast.tsx, RunPanel.tsx, ForecastView.tsx | fpna_forecast:view | rc4ListChecks, rc4RunForecast, rc4GetJob, rc4ListForecasts, rc4GetForecast, rc4ListEntries, rc4ListExceptions, rc4ActException | compareForecasts.test.ts, useForecastRun.test.ts | Live: project run (worker), job polling, result rendered; incomplete states. | none |
| S17b | Consolidated forecast | /crm/finance/fpna/consolidated | Consolidated.tsx, consolidatedModel.ts | fpna_access:organization + fpna_forecast:view, fpna_cash:view | rc4RunForecast, rc4GetJob, rc4ListForecasts, rc4GetForecast, rc4ListEntries, rc4ListUtilization, rc4ListLookups | consolidatedModel.test.ts, fpnaSetup.test.tsx | Live: organization runs (with/without funding) complete=false because the second project has no opening source; screen shows nulls as "—", names missing coverage, lists both projects, never states a gap. Blocked for a complete consolidated result by missing synthetic opening balance. | Synthetic data: second project has no opening source (B3) |
| S18 | Scenarios | /crm/finance/fpna/scenarios | Scenarios.tsx | fpna_forecast:view | rc4CreateScenario, rc4ListScenarios, rc4RunForecast, rc4GetJob, rc4ListForecasts, rc4GetForecast, rc4ListEntries | none (rendering checked live) | Live API: scenario "delayed collections 45 days" shifted receipts only; base unchanged (F16). | none |
| S19 | AI insights | /crm/finance/fpna/insights | Insights.tsx | fpna_insight:view | rc4PreviewAdjustment, rc4CreateAdjustment, rc4Analyse, rc4ListInsights, rc4GetInsight, rc4ReviewInsight | fpna.test.tsx | Live: analyse from UI creates rule-based insights; review and proposal preview work; accounts role denied review (403). | none |
| S20 | Financial approvals | /crm/finance/fpna/approvals | Approvals.tsx | fpna_approval:view | rc4ActBudget, rc4GetAdjustment, rc4ActAdjustment, rc4ActRevenuePlan, rc4ActFacility, rc4ActDebtEvent, rc4ActMatch, rc4ActClosure, rc4ListApprovals, rc4ListAudit, rc4GetRevenuePlan, rc4GetMatch, rc4GetDebtEvent, rc4GetClosure | fpna.test.tsx | Live: queue lists decisions; maker cannot approve own record (403); return/resubmit/approve preserved reasons (F19). | none |
| S21 | Month close | /crm/finance/fpna/close | Close.tsx | fpna_close:view | rc4ListChecks, rc4ListClosures, rc4PrepareClose, rc4ActClosure, rc4GetClosure, rc4ListExceptions, rc4ActException, rc4RequestReopen | fpna.test.tsx, blockerRoute.test.ts | Live: UI prepare-close 201; blocked close refused (409); close, locked month (409 locked_period), independent reopen approval, snapshot survives (F20). | none |
| S22 | Audit and reports | /crm/finance/fpna/reports | Reports.tsx | fpna_audit:view, fpna_report:export | rc4ListChecks, rc4ListAudit, rc4CreateExport | none (rendering checked live) | Live: export prepared, authorized download, formula-like text neutralised with a leading apostrophe, other role denied (F23). | none |
| S24 | Lenders | /crm/finance/fpna/lenders | Lenders.tsx | fpna_setup:view | rc41ListLenders, rc41CreateLender, rc41UpdateLender | fpnaSetup.test.tsx | Live: list renders. Create/rename/deactivate covered by component tests with fixtures; not clicked live (would change the shared lender master). | none |
| S25 | Financial sources | /crm/finance/fpna/sources | Sources.tsx | fpna_setup:view | rc41ListSources, rc41ListMappings, rc41CreateMapping, rc41UpdateMapping, rc41DeleteMapping | fpnaSetup.test.tsx | Live: completeness table renders 9 sources with dependencies. Mappings list returns HTTP 500 from the backend (blocker B2). | Backend 500 on /source-mappings (B2) |

## Acceptance F01-F25
| ID | Class | Result | Evidence |
|---|---|---|---|
| F01 | Live | pass | Activated budget: 12 x 10,00,000 from one line; create replay with same key returns same record; changed body with same key 409. |
| F02 | Live | pass | 100.00 equal = 11 x 8.33 + 8.37; weights totalling 108% refused (policy_missing); seasonal without basis refused. |
| F03 | Fixture | pass (fixture) | Consumed/committed/cleared/transferable shown as given; overrun named with month. Not reproduced live (needs paid and unpaid spend set up). |
| F04 | Live | pass | Carry 2 lakh April to May: revised 8 lakh / 12 lakh, baselines 10 lakh each; replayed approval 409; one movement. |
| F05 | Live | pass | Spread 2 lakh over 11 months: ten 18,181.82 + 18,181.80; conserved. |
| F06 | Live | pass | 1.5 lakh to construction and 0.5 lakh to sales, nets to zero; change after preview 409 stale_preview with no record written; unbalanced legs refused. |
| F07 | Live | pass | Reserve, lapse, supplement and deferral approved; carry past March into next year refused 422; legs not matching authority refused. |
| F08 | Not run | not run | Concurrent allocation needs two parallel clients; the backend reports it passing in its own tests (test-results.md). |
| F09 | Not run | not run | No procurement source exists in this ERP (flagged unavailable). |
| F10 | Live (partial) | partial | Recognized revenue null with a reason, unreceived/pending/unbilled measures shown separately; the 1 crore worked figures were not rebuilt. |
| F11 | Live (partial) | partial | Seeded facility: sanctioned 5 crore, drawn 2 crore, undrawn 3 crore, outstanding 2 crore, no loan revenue; extra custom facility drawn 6 lakh. Cash-before-expenses arithmetic not rebuilt. |
| F12 | Live | pass | Zero-interest 1,20,000 over 12 = 10,000 monthly, final principal 0; nonzero, moratorium with capitalized interest, partial draws before first due, custom rows validated; wrong custom total rejected by the server. |
| F13 | Live | pass | 300000 bank row split 200000+100000 cleared once; replay with same key returns same match; reversal restores 300000 unmatched with 4 audit entries. |
| F14 | Not run | not run | Needs controlled opening and flows; backend tests cover it. |
| F15 | Live | pass | Organization forecast without the second project opening balance: complete=false, closing balances null, coverage names opening_balance as missing, no false zero. |
| F16 | Live | pass | 45-day delay shifted receipts only; total receipts equal; base forecast unchanged. |
| F17 | Live (partial) | partial | Insights cite evidence with source and as-of; confidence null; generated by rules. Not every seeded case was produced. |
| F18 | Live (partial) | partial | Unauthorized review 403; stale review 409; unknown insight on a proposal 404; expired and repeat conversion covered by fixtures; no model provider, so model timeout does not apply. |
| F19 | Live | pass | Self-approval 403; return with reason; resubmit; approve; audit lists created/submit/returned/return/submit/approved/approve. |
| F20 | Live | pass | Premature close 409; clean month closed; edit in closed month 409 locked_period; requester cannot approve own reopen; independent approval reopens; snapshot id survives. |
| F21 | Live | pass | Other project by URL: budget/facility/forecast/closure/job all 404; sales role 403 on everything; viewer cannot act; organization scope 403 scope_denied; export download 403 for another role. |
| F22 | Not run | not run | Needs two projects with a matched internal transfer; restricted role correctly denied organization totals (live). |
| F23 | Live | pass | Export of audit CSV with formula-like text is inert (leading apostrophe); role without grant denied; expiry is 24h ahead, expired download not waited for. |
| F24 | Not run | not run | Workbook paths belong to RC2/RC3 and were verified in the earlier phase, not repeated here. |
| F25 | Live | pass | All 25 routes at 375/390/768/1024/1440/1920 as admin: 150 loads, no horizontal overflow, no failed request except the backend 500 on source mappings; other roles at 375 and 1440; forms and dialogs opened at 375/768/1440; failed-POST retry covered by idempotency tests. |

## Known incomplete
- Milestone-based allocation: the server returns no milestone snapshot; the screen says so and nothing is invented.
- AI recommendation allocation uses a reviewed rule-based insight as the basis (the server does not validate that basis) and the person still sets the weights; the plan goes through normal approval.
- Seasonal/sales/history snapshots come from RC4.1 (`/basis-snapshots`); the history snapshot in the synthetic data is all zero weights.
- Internal-transfer elimination is the server's; the screen shows the difference between project rows and the consolidated figure rather than recomputing it.
- Lender and mapping create/edit were verified with fixtures, not clicked live.
- Not exercised live: F08, F09, F14, F22, F24; partially: F10, F11, F17, F18.
- 79 tests fail on this tree; the same 79 fail on the untouched HEAD 8176003 (project list mocks pinned to limit=100 while the app pages 20).

## Backend defects and contract notes found (not frontend)
- B1: `rc4RunForecast` jobs failed earlier with `column fpna_source_mappings.version does not exist` (demo database out of step); project and organization runs succeeded later.
- B2: `GET /fpna/source-mappings` still returns HTTP 500 (same table). A 500 carries no CORS headers, so the browser reports "Cannot reach the server" instead of the real error.
- B3: the second synthetic project has no opening source, so organization forecasts are incomplete.
- B4: viewer role gets 403 from `lookups?kind=user`; people appear as "A colleague" for that role.
- B5: `rc41UploadDebtEvidence` response schema is empty in the contract; the runtime returns `document_id`, `file_name`, `media_type`.
- B6: documents must be scanned before they can back a debt event; a one-off `scan-documents --trust` was run on the local synthetic database (the backend loop does not scan).
- Contract: `Rc4Reopen.expected_version` is the closure version (the description says "Facility version"); several integer fields reuse that wrong description.
