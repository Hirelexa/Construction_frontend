# RC4 role access matrix (read from the live backend, 23 December 2026)

Grants are what `GET /projects/{project}/fpna/context` returns for the synthetic accounts (Birch for the Marketing and Finance Heads, who belong to that project only; Cedar for the others). The Sales executive has no FP&A access at all (context 403). The department limit is the server's own answer (`rc43MyScope`).

| Grant                         | Allows                        | Administrator | Marketing Head       | Finance Head                    | Project Manager | Accounts Maker | Accounts Checker                | Viewer      |
| ----------------------------- | ----------------------------- | ------------- | -------------------- | ------------------------------- | --------------- | -------------- | ------------------------------- | ----------- |
| `fpna_budget:view`            | View budgets                  | yes           | yes                  | yes                             | yes             | yes            | yes                             | yes         |
| `fpna_budget:edit`            | Draft budgets                 | yes           | yes                  | —                               | yes             | yes            | —                               | —           |
| `fpna_budget:submit`          | Submit budgets                | —             | yes                  | yes                             | —               | yes            | yes                             | —           |
| `fpna_budget:act`             | Decide budgets                | yes           | —                    | yes                             | yes             | —              | yes                             | —           |
| `fpna_transfer:create`        | Propose movements             | yes           | yes                  | —                               | yes             | yes            | —                               | —           |
| `fpna_transfer:submit`        | Submit movements              | —             | yes                  | yes                             | —               | yes            | yes                             | —           |
| `fpna_transfer:act`           | Decide movements              | yes           | —                    | yes                             | yes             | —              | yes                             | —           |
| `fpna_fundtransfer:view`      | View project transfers        | yes           | yes                  | yes                             | yes             | yes            | yes                             | yes         |
| `fpna_fundtransfer:create`    | Create and submit transfers   | yes           | —                    | —                               | yes             | yes            | —                               | —           |
| `fpna_fundtransfer:act`       | Decide transfers              | yes           | —                    | yes                             | yes             | —              | yes                             | —           |
| `fpna_fundtransfer:record`    | Record transfers              | yes           | —                    | yes                             | yes             | yes            | yes                             | —           |
| `fpna_fundtransfer:reverse`   | Reverse transfers             | yes           | —                    | yes                             | yes             | —              | yes                             | —           |
| `fpna_bank:view`              | View bank rows                | yes           | —                    | yes                             | yes             | yes            | yes                             | yes         |
| `fpna_bank:match`             | Prepare and correct matches   | yes           | —                    | yes                             | yes             | yes            | yes                             | —           |
| `fpna_bank:submit`            | Send or withdraw matches      | —             | —                    | yes                             | —               | yes            | yes                             | —           |
| `fpna_bank:act`               | Decide matches                | yes           | —                    | yes                             | yes             | —              | yes                             | —           |
| `fpna_close:act`              | Decide close and reopening    | yes           | —                    | yes                             | yes             | —              | yes                             | —           |
| `fpna_forecast:run`           | Run and recalculate forecasts | yes           | —                    | —                               | yes             | yes            | —                               | —           |
| `fpna_report:export`          | Export                        | yes           | —                    | yes                             | yes             | —              | yes                             | —           |
| `fpna_setup:view`             | See department limits         | yes           | yes                  | yes                             | yes             | yes            | yes                             | yes         |
| `fpna_setup:manage`           | Set department limits         | yes           | —                    | yes                             | —               | —              | yes                             | —           |
| `fpna_access:organization`    | Organization scope            | yes           | —                    | —                               | yes             | —              | —                               | —           |
| `fpna_access:all_departments` | Never department-limited      | —             | —                    | yes                             | —               | —              | yes                             | —           |
| **Department limit**          | `GET /department-scopes/me`   | not limited   | limited to Marketing | all departments (never limited) | not limited     | not limited    | all departments (never limited) | not limited |

## What each screen does with them

- A button appears only when the server lists the action on that record **and** the person holds the grant. Submit and Cancel need the submit grant or the act grant; Approve, Return, Reject and Activate need the act grant. Edit never implies submit and Administrator never implies approval.
- The maker of a bank match, budget or movement is never offered the decision on it, and the server refuses it (403) if tried.
- A department-limited person is not offered the screens that mix departments: Rolling cash flow, Consolidated forecast, Scenarios, Forecast history, Fund transfers, Bank reconciliation, Company facilities, Debt schedule, Revenue planning, Month close, Budget reconciliation and Lenders; a direct link says why it is closed; the organization scope is not offered. The server refuses every one of them as well (403).
- Fund transfers are decided only from the source project.
- The Accounts Checker, the Finance Head and the Administrator hold the all-departments grant here; the Marketing Head is the only limited person.

## Verified in the browser and over HTTP

| Check                                                                                                                                                                          | Result                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| Marketing Head: banner "Limited access", closed screens not offered, open screens offered, no organization scope                                                               | pass                                                  |
| Marketing Head: direct links to forecast, forecast history, fund transfers, bank reconciliation and month close                                                                | closed with the reason (pass)                         |
| Marketing Head: forecasts, forecast versions, bank rows, transfers over HTTP                                                                                                   | 403 each (pass)                                       |
| Finance Head: every screen the grants allow, no banner                                                                                                                         | pass                                                  |
| Administrator: adds a department limit for a person from the Department access screen; the server then reports that person limited; removes it; the server reports not limited | pass                                                  |
| Administrator cannot change their own access from the screen                                                                                                                   | the dialog refuses (the person is the signed-in user) |
| Accounts Maker: prepares, corrects, submits, is offered no decision on the match, cannot approve it (403)                                                                      | see `RC4_FINAL_UAT_REPORT.md`                         |
| Finance Head returns and approves; the maker corrects a returned match and resubmits                                                                                           | see `RC4_FINAL_UAT_REPORT.md`                         |
| Viewer: read only                                                                                                                                                              | pass                                                  |
| Sales executive: no FP&A access                                                                                                                                                | pass                                                  |
| Session and cache isolation: one person's loaded answers are dropped when another signs in                                                                                     | unit test `useAsync.test.tsx`                         |

## Not tested here

Multiple role assignments on one person (the demo accounts hold one role each), a limit on a second project for the same person, export restrictions for a limited person in the browser (the server's rule: budget and cash reports only, filtered), and a limited person's search results. Each is listed in `FPNA_REMAINING_GAPS.md`.
