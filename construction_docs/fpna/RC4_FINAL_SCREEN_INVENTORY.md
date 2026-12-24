# RC4 final screen inventory (FP&A, 29 screens)

Base address `http://127.0.0.1:5173/crm/finance/fpna/<path>`. Reached from **Finance & Collections > FP&A**; the section groups follow business functions (below). Screens are listed once; none is duplicated. "Needs" is the minimum grant (any one); "Also needs" must all be held. "Closed to limited" means a person limited to departments is not offered the screen and the server answers 403. A person with no department assigned is shown one message instead of any screen. S29 is new in this release; several existing screens gained panels (marked in the second table).

| Code | Screen                           | Group                      | Path                | Needs                              | Also needs                        | Closed to limited | Operations used |
| ---- | -------------------------------- | -------------------------- | ------------------- | ---------------------------------- | --------------------------------- | ----------------- | --------------: |
| S01  | CFO overview                     | Financial overview         | `overview`          | fpna_dashboard:view                | —                                 | no                |               3 |
| S02  | Annual planner                   | Budgets                    | `budgets`           | fpna_budget:view                   | —                                 | no                |               6 |
| S03  | Department allocations           | Budgets                    | `departments`       | fpna_budget:view                   | —                                 | no                |               2 |
| S04  | Project allocations              | Budgets                    | `projects`          | fpna_budget:view                   | —                                 | no                |               2 |
| S05  | Twelve-month grid                | Budgets                    | `monthly`           | fpna_budget:view                   | —                                 | no                |               5 |
| S06  | Budget utilisation               | Budgets                    | `utilization`       | fpna_budget:view                   | —                                 | no                |               1 |
| S07  | Carry-forward and redistribution | Budgets                    | `carry`             | fpna_transfer:view                 | —                                 | no                |               6 |
| S08  | Transfers and supplements        | Budgets                    | `transfers`         | fpna_transfer:view                 | —                                 | no                |               6 |
| S09  | Revision history                 | Budgets                    | `revisions`         | fpna_budget:view                   | —                                 | no                |               5 |
| S10  | Revenue planning                 | Collections and payments   | `revenue`           | fpna_revenue:view                  | —                                 | yes               |               5 |
| S11  | Cash inflows                     | Collections and payments   | `inflows`           | fpna_cash:view                     | —                                 | no                |               2 |
| S12  | Cash outflows                    | Collections and payments   | `outflows`          | fpna_cash:view                     | —                                 | no                |               2 |
| S13  | Company facilities               | Loans and financing        | `facilities`        | fpna_debt:view                     | —                                 | yes               |               8 |
| S14  | Debt schedule                    | Loans and financing        | `schedules`         | fpna_debt:view                     | —                                 | yes               |               5 |
| S26  | Fund transfers                   | Bank and transfers         | `fund-transfers`    | fpna_fundtransfer:view             | —                                 | yes               |               9 |
| S15  | Bank reconciliation              | Bank and transfers         | `matching`          | fpna_bank:view                     | —                                 | yes               |              10 |
| S16  | Budget reconciliation            | Period closure and reports | `reconciliation`    | fpna_reconcile:view                | —                                 | yes               |               3 |
| S17  | Rolling cash flow                | Cash flow and forecasts    | `forecast`          | fpna_forecast:view                 | —                                 | yes               |               8 |
| S17b | Consolidated forecast            | Cash flow and forecasts    | `consolidated`      | fpna_access:organization           | fpna_forecast:view,fpna_cash:view | yes               |               7 |
| S18  | Scenarios                        | Cash flow and forecasts    | `scenarios`         | fpna_forecast:view                 | —                                 | yes               |               7 |
| S19  | Financial insights               | Approvals and insights     | `insights`          | fpna_insight:view                  | —                                 | no                |               6 |
| S20  | Financial approvals              | Approvals and insights     | `approvals`         | fpna_approval:view                 | —                                 | no                |              14 |
| S21  | Month close                      | Period closure and reports | `close`             | fpna_close:view                    | —                                 | yes               |               8 |
| S22  | Audit and reports                | Period closure and reports | `reports`           | fpna_audit:view,fpna_report:export | —                                 | no                |               3 |
| S24  | Lenders                          | Loans and financing        | `lenders`           | fpna_setup:view                    | —                                 | yes               |               3 |
| S25  | Financial sources                | Configuration and access   | `sources`           | fpna_setup:view                    | —                                 | no                |               5 |
| S27  | Department financial access      | Configuration and access   | `department-access` | fpna_setup:view                    | —                                 | no                |               4 |
| S28  | Forecast history                 | Cash flow and forecasts    | `forecast-history`  | fpna_forecast:view                 | —                                 | yes               |               4 |
| S29  | Approval policies                | Configuration and access   | `approval-policies` | fpna_policy:view                   | —                                 | yes               |              12 |

## Navigation by business function

| Business function                                          | Group on screen            | Screens                                                                                                                                |
| ---------------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Financial Overview                                       | Financial overview         | CFO overview                                                                                                                           |
| 2 Annual and Monthly Budgets, 3 Department Budgets         | Budgets                    | Annual planner (with Monthly and annual reconciliation), Twelve-month grid, Department allocations, Project allocations                |
| 4 Budget Utilization                                       | Budgets                    | Budget utilisation (Unused budget by line)                                                                                             |
| 5 Budget Adjustments, 6 Carry-forward and Redistribution   | Budgets                    | Carry-forward and redistribution (Retain or surrender), Transfers and supplements, Revision history                                    |
| 7 Collections and Payments                                 | Collections and payments   | Revenue planning, Cash inflows (Collection status, Collections by original date, By classification), Cash outflows (By classification) |
| 8 Cash Flow Forecast, 9 Forecast History and Comparison    | Cash flow and forecasts    | Rolling cash flow, Consolidated forecast, Scenarios, Forecast history                                                                  |
| 10 Loans and Financing                                     | Loans and financing        | Company facilities, Debt schedule, Lenders                                                                                             |
| 11 Bank Reconciliation, 12 Inter-project Transfers         | Bank and transfers         | Bank reconciliation, Fund transfers                                                                                                    |
| 13 Financial Approvals, 14 Financial Insights              | Approvals and insights     | Financial approvals, Financial insights (Budget recommendations, Insight rule runs)                                                    |
| 15 Period Closure, 16 Reports and Exports                  | Period closure and reports | Month close, Budget reconciliation, Audit and reports (Your prepared reports)                                                          |
| 17 Financial Configuration, 18 Department Financial Access | Configuration and access   | Financial sources, Department financial access (Employee register, Access requests)                                                    |
| 19 Approval Policies                                       | Configuration and access   | **Approval policies** (S29): policies, preview of the approval path, unused-budget policies                                            |

**Panels added to existing screens in this release:** Budget utilisation (Unused budget by line), Cash inflows (Collection status column, Collections by original date), Cash inflows and outflows (By classification), Carry-forward and redistribution (Retain or surrender), Annual planner (Monthly and annual reconciliation), Financial insights (Budget recommendations, Insight rule runs), Audit and reports (Your prepared reports), Department financial access (Employee register, Access requests, organization-wide requests). Panels backed by RC4.3.2 operations say "waiting for the server" until the backend serves them.

## Changes in the final RC4.3.2 release (2026-12-24)
Still **29** FP&A screens; no route was added. Panels added or changed:
| Screen | Change |
|---|---|
| S29 Approval policies | Approver picker from the server's eligible list; band rule text (minimum excluded, maximum included); edit of an active policy saves a new version; money formatting in history |
| S07 Carry-forward and redistribution | Retain (record), reserve, surrender (to the pool), lapse; central budget pool and authority ledger with release to a line; carried budget validity with expiry, frozen amount and independently approved extension |
| S02 Annual planner | Reconciliation shows change from outside and the pool balance; notes are neutral, not alerts |
| S11 Cash inflows | Collections show basis of the original date, received date and bank-cleared date |
| Department financial access | "Waiting for another person" for requesters |
| Billing & payment rules (outside FP&A) | Release conditions panel (unit, tower, project) |
All dialogs: focus moves in, Tab stays inside, focus returns on close.
