# FP&A screen inventory (25 screens)

Local synthetic environment only. UI: http://127.0.0.1:5173/crm/finance/fpna (use `127.0.0.1`, not `localhost`). API: http://127.0.0.1:8099. Contract RC4 sha256 `9113bc79f4a1c24958cb774765e0a15f00769b66ce4320430ce64774b081132e`; RC4.1 sha256 `67440c1a7c32888d80dd35c3ac5500b12c75f2be265b4a41e020bae0bf912954`.

| Code | Screen | URL | Menu | Components | Permission (any of) | Operations |
|---|---|---|---|---|---|---|
| S01 | CFO overview | http://127.0.0.1:5173/crm/finance/fpna/overview | Overview | Overview.tsx (src/modules/crm/finance/fpna/screens/) | fpna_dashboard:view | rc4GetContext, rc4GetOverview, rc4ListInsights |
| S02 | Annual planner | http://127.0.0.1:5173/crm/finance/fpna/budgets | Budgets | Planner.tsx, planParts.tsx (src/modules/crm/finance/fpna/screens/) | fpna_budget:view | rc4ListLookups, rc4ListBudgets, rc4CreateBudget, rc4PreviewBudget, rc4GetBudget, rc4ActBudget |
| S03 | Department allocations | http://127.0.0.1:5173/crm/finance/fpna/departments | Budgets | Departments.tsx, Allocations.tsx (src/modules/crm/finance/fpna/screens/) | fpna_budget:view | rc4ListAllocations, rc4ListUtilization |
| S04 | Project allocations | http://127.0.0.1:5173/crm/finance/fpna/projects | Budgets | ProjectsView.tsx, Allocations.tsx (src/modules/crm/finance/fpna/screens/) | fpna_budget:view | rc4ListAllocations, rc4ListUtilization |
| S05 | Twelve-month grid | http://127.0.0.1:5173/crm/finance/fpna/monthly | Budgets | Grid.tsx, BasisPicker.tsx, gridModel.ts (src/modules/crm/finance/fpna/screens/) | fpna_budget:view | rc4ListLookups, rc4PreviewBudget, rc4CreateBudget, rc4GetBudget, rc4ListUtilization |
| S06 | Budget utilisation | http://127.0.0.1:5173/crm/finance/fpna/utilization | Budgets | Utilization.tsx (src/modules/crm/finance/fpna/screens/) | fpna_budget:view | rc4ListUtilization |
| S07 | Carry-forward and redistribution | http://127.0.0.1:5173/crm/finance/fpna/carry | Budgets | CarryView.tsx, Movements.tsx (src/modules/crm/finance/fpna/screens/) | fpna_transfer:view | rc4ListUtilization, rc4PreviewAdjustment, rc4CreateAdjustment, rc4ListAdjustments, rc4GetAdjustment, rc4ActAdjustment |
| S08 | Transfers and supplements | http://127.0.0.1:5173/crm/finance/fpna/transfers | Budgets | TransfersView.tsx, Movements.tsx (src/modules/crm/finance/fpna/screens/) | fpna_transfer:view | rc4ListUtilization, rc4PreviewAdjustment, rc4CreateAdjustment, rc4ListAdjustments, rc4GetAdjustment, rc4ActAdjustment |
| S09 | Revision history | http://127.0.0.1:5173/crm/finance/fpna/revisions | Budgets | Revisions.tsx (src/modules/crm/finance/fpna/screens/) | fpna_budget:view | rc4GetBudget, rc4ReviseBudget, rc4ListVersions, rc4ListAdjustments, rc4ListAudit |
| S10 | Revenue planning | http://127.0.0.1:5173/crm/finance/fpna/revenue | Cash & treasury | Revenue.tsx (src/modules/crm/finance/fpna/screens/) | fpna_revenue:view | rc4ListRevenue, rc4CreateRevenuePlan, rc4ListRevenuePlans, rc4ActRevenuePlan, rc4GetRevenuePlan |
| S11 | Cash inflows | http://127.0.0.1:5173/crm/finance/fpna/inflows | Cash & treasury | Inflows.tsx, CashRegister.tsx (src/modules/crm/finance/fpna/screens/) | fpna_cash:view | rc4ListCash, rc4GetCash |
| S12 | Cash outflows | http://127.0.0.1:5173/crm/finance/fpna/outflows | Cash & treasury | Outflows.tsx, CashRegister.tsx (src/modules/crm/finance/fpna/screens/) | fpna_cash:view | rc4ListCash, rc4GetCash |
| S13 | Company facilities | http://127.0.0.1:5173/crm/finance/fpna/facilities | Cash & treasury | Facilities.tsx, CustomRows.tsx (src/modules/crm/finance/fpna/screens/) | fpna_debt:view | rc4ListLookups, rc4ListFacilities, rc4CreateFacility, rc4GetFacility, rc4ActFacility, rc4CreateDebtEvent, rc4ListDebtEvents, rc4ActDebtEvent |
| S14 | Debt schedule | http://127.0.0.1:5173/crm/finance/fpna/schedules | Cash & treasury | Schedule.tsx, CustomRows.tsx (src/modules/crm/finance/fpna/screens/) | fpna_debt:view | rc4GetFacility, rc4SimulateDebt, rc4GetSchedule, rc4ListDebtEvents, rc4GetDebtEvent |
| S15 | Bank reconciliation | http://127.0.0.1:5173/crm/finance/fpna/matching | Cash & treasury | Matching.tsx (src/modules/crm/finance/fpna/screens/) | fpna_bank:view | rc4ListCash, rc4GetCash, rc4ListBankRows, rc4ProposeMatch, rc4ListMatches, rc4ActMatch, rc4ListChecks, rc4GetMatch, rc4ListExceptions, rc4ActException |
| S16 | Budget reconciliation | http://127.0.0.1:5173/crm/finance/fpna/reconciliation | Controls | BudgetRecon.tsx (src/modules/crm/finance/fpna/screens/) | fpna_reconcile:view | rc4ListChecks, rc4ListExceptions, rc4ActException |
| S17 | Rolling cash flow | http://127.0.0.1:5173/crm/finance/fpna/forecast | Forecasts | Forecast.tsx, RunPanel.tsx, ForecastView.tsx (src/modules/crm/finance/fpna/screens/) | fpna_forecast:view | rc4ListChecks, rc4RunForecast, rc4GetJob, rc4ListForecasts, rc4GetForecast, rc4ListEntries, rc4ListExceptions, rc4ActException |
| S17b | Consolidated forecast | http://127.0.0.1:5173/crm/finance/fpna/consolidated | Forecasts | Consolidated.tsx, consolidatedModel.ts (src/modules/crm/finance/fpna/screens/) | fpna_access:organization + all of: fpna_forecast:view, fpna_cash:view | rc4RunForecast, rc4GetJob, rc4ListForecasts, rc4GetForecast, rc4ListEntries, rc4ListUtilization, rc4ListLookups |
| S18 | Scenarios | http://127.0.0.1:5173/crm/finance/fpna/scenarios | Forecasts | Scenarios.tsx (src/modules/crm/finance/fpna/screens/) | fpna_forecast:view | rc4CreateScenario, rc4ListScenarios, rc4RunForecast, rc4GetJob, rc4ListForecasts, rc4GetForecast, rc4ListEntries |
| S19 | AI insights | http://127.0.0.1:5173/crm/finance/fpna/insights | Forecasts | Insights.tsx (src/modules/crm/finance/fpna/screens/) | fpna_insight:view | rc4PreviewAdjustment, rc4CreateAdjustment, rc4Analyse, rc4ListInsights, rc4GetInsight, rc4ReviewInsight |
| S20 | Financial approvals | http://127.0.0.1:5173/crm/finance/fpna/approvals | Controls | Approvals.tsx (src/modules/crm/finance/fpna/screens/) | fpna_approval:view | rc4ActBudget, rc4GetAdjustment, rc4ActAdjustment, rc4ActRevenuePlan, rc4ActFacility, rc4ActDebtEvent, rc4ActMatch, rc4ActClosure, rc4ListApprovals, rc4ListAudit, rc4GetRevenuePlan, rc4GetMatch, rc4GetDebtEvent, rc4GetClosure |
| S21 | Month close | http://127.0.0.1:5173/crm/finance/fpna/close | Controls | Close.tsx (src/modules/crm/finance/fpna/screens/) | fpna_close:view | rc4ListChecks, rc4ListClosures, rc4PrepareClose, rc4ActClosure, rc4GetClosure, rc4ListExceptions, rc4ActException, rc4RequestReopen |
| S22 | Audit and reports | http://127.0.0.1:5173/crm/finance/fpna/reports | Controls | Reports.tsx (src/modules/crm/finance/fpna/screens/) | fpna_audit:view, fpna_report:export | rc4ListChecks, rc4ListAudit, rc4CreateExport |
| S24 | Lenders | http://127.0.0.1:5173/crm/finance/fpna/lenders | Controls | Lenders.tsx (src/modules/crm/finance/fpna/screens/) | fpna_setup:view | rc41ListLenders, rc41CreateLender, rc41UpdateLender |
| S25 | Financial sources | http://127.0.0.1:5173/crm/finance/fpna/sources | Controls | Sources.tsx (src/modules/crm/finance/fpna/screens/) | fpna_setup:view | rc41ListSources, rc41ListMappings, rc41CreateMapping, rc41UpdateMapping, rc41DeleteMapping |

## Roles per screen (default roles of a new organization, from the backend permissions matrix)
| Screen | Administrator | Project manager | Accounts | Viewer |
|---|---|---|---|---|
| S01 CFO overview | yes | yes | yes | yes |
| S02 Annual planner | yes | yes | yes | yes |
| S03 Department allocations | yes | yes | yes | yes |
| S04 Project allocations | yes | yes | yes | yes |
| S05 Twelve-month grid | yes | yes | yes | yes |
| S06 Budget utilisation | yes | yes | yes | yes |
| S07 Carry-forward and redistribution | yes | yes | yes | yes |
| S08 Transfers and supplements | yes | yes | yes | yes |
| S09 Revision history | yes | yes | yes | yes |
| S10 Revenue planning | yes | yes | yes | yes |
| S11 Cash inflows | yes | yes | yes | yes |
| S12 Cash outflows | yes | yes | yes | yes |
| S13 Company facilities | yes | yes | yes | yes |
| S14 Debt schedule | yes | yes | yes | yes |
| S15 Bank reconciliation | yes | yes | yes | yes |
| S16 Budget reconciliation | yes | yes | yes | yes |
| S17 Rolling cash flow | yes | yes | yes | yes |
| S17b Consolidated forecast | yes | yes | — | — |
| S18 Scenarios | yes | yes | yes | yes |
| S19 AI insights | yes | yes | yes | yes |
| S20 Financial approvals | yes | yes | yes | yes |
| S21 Month close | yes | yes | yes | yes |
| S22 Audit and reports | yes | yes | — | yes |
| S24 Lenders | yes | yes | yes | yes |
| S25 Financial sources | yes | yes | yes | yes |

Note: S17b (Consolidated forecast) needs `fpna_access:organization` together with `fpna_forecast:view` and `fpna_cash:view`. S24 and S25 use the RC4.1 `fpna_setup` grants, which existing roles are not given automatically (the demo roles were granted on the test database only).

## Shared behaviour on every screen
- Breadcrumb `Finance & Collections › FP&A › <section> › <screen>` and a browser tab title naming the screen.
- Fiscal year selector; scope toggle (only for people holding the organization grant).
- Amounts in the Indian system (₹1,23,45,678); an unavailable figure is `—` with its reason, never ₹0.
- Loading, empty, error and "waiting for the server" states; a role without the grant sees "You do not have access to this screen".
- Every change sends an Idempotency-Key; a retry returns the first result; a stale version asks for a reload.

## The dedicated Marketing Head and Finance Head accounts
Marketing Head (`fpna_budget:edit`, `fpna_transfer:create`, view grants, `fpna_setup:view`): drafts budgets and proposes movements; cannot submit, decide, run forecasts or see bank, debt, close and revenue screens. Finance Head (`fpna_budget:act`, `fpna_transfer:act`, `fpna_bank:act`, `fpna_debt:act`, `fpna_close:act`, `fpna_close:reopen`, `fpna_revenue:act`, `fpna_report:export`, `fpna_setup:manage` and views): decides everything submitted by someone else; cannot draft, record, run forecasts or review insights.
