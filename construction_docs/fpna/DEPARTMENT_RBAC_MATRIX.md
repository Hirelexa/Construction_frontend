# Department and role access matrix (superseded by RC4_ROLE_ACCESS_MATRIX.md)

> RC4.3 is published and integrated; the current matrix, read from the live backend, is `RC4_ROLE_ACCESS_MATRIX.md`, and the guide is `DEPARTMENT_ACCESS_USER_GUIDE.md`. What follows is the earlier text.

Grants read from the live backend on 23 December 2026 (`GET /projects/{project}/fpna/context`, the synthetic accounts, Birch for the Marketing and Finance Heads who belong to that project only, Cedar for the others). The permission names for the new submit keys follow `RC4_2/permissions-matrix.md`; the synthetic accounts had not been granted them when this was read, so "Submit" shows as not granted for every role except where noted below.

| Grant                       | what it allows                      | Administrator | Marketing Head | Finance Head | Accounts Maker | Accounts Checker | Viewer | Sales |
| --------------------------- | ----------------------------------- | ------------- | -------------- | ------------ | -------------- | ---------------- | ------ | ----- |
| `fpna_budget:view`          | View budgets                        | yes           | yes            | yes          | yes            | yes              | yes    | —     |
| `fpna_budget:edit`          | Draft budgets                       | yes           | yes            | —            | yes            | yes              | —      | —     |
| `fpna_budget:submit`        | Submit budgets                      | —             | yes            | —            | —              | —                | —      | —     |
| `fpna_budget:act`           | Decide budgets                      | yes           | —              | yes          | —              | —                | —      | —     |
| `fpna_transfer:create`      | Propose movements                   | yes           | yes            | —            | yes            | yes              | —      | —     |
| `fpna_transfer:submit`      | Submit movements                    | —             | yes            | —            | —              | —                | —      | —     |
| `fpna_transfer:act`         | Decide movements                    | yes           | —              | yes          | —              | —                | —      | —     |
| `fpna_fundtransfer:view`    | View project transfers              | yes           | yes            | yes          | yes            | yes              | yes    | —     |
| `fpna_fundtransfer:create`  | Create and submit project transfers | yes           | —              | —            | yes            | yes              | —      | —     |
| `fpna_fundtransfer:act`     | Decide project transfers            | yes           | —              | yes          | —              | —                | —      | —     |
| `fpna_fundtransfer:record`  | Record transfers                    | yes           | —              | yes          | yes            | yes              | —      | —     |
| `fpna_fundtransfer:reverse` | Reverse transfers                   | yes           | —              | yes          | —              | —                | —      | —     |
| `fpna_bank:view`            | View bank rows                      | yes           | —              | yes          | yes            | yes              | yes    | —     |
| `fpna_bank:match`           | Propose matches                     | yes           | —              | —            | yes            | yes              | —      | —     |
| `fpna_bank:act`             | Submit and decide matches           | yes           | —              | yes          | —              | —                | —      | —     |
| `fpna_debt:record`          | Record debt events                  | yes           | —              | —            | yes            | yes              | —      | —     |
| `fpna_debt:act`             | Decide debt                         | yes           | —              | yes          | —              | —                | —      | —     |
| `fpna_close:prepare`        | Prepare a close                     | yes           | —              | —            | yes            | yes              | —      | —     |
| `fpna_close:act`            | Decide close and reopening          | yes           | —              | yes          | —              | —                | —      | —     |
| `fpna_report:export`        | Export                              | yes           | —              | yes          | —              | —                | —      | —     |
| `fpna_setup:manage`         | Manage sources and lenders          | yes           | —              | yes          | —              | —                | —      | —     |
| `fpna_access:organization`  | Organization scope                  | yes           | —              | —            | —              | —                | —      | —     |

Sales has no FP&A access at all (context 403). The Marketing Head can read `/lead-sources` (it needs `marketing:view`).

## How the screens use the grants

- A button is shown only when the server lists the action for that record **and** the person holds the grant: Submit and Cancel need the submit grant or the act grant; Approve, Return, Reject and Activate need the act grant. Edit never implies submit, and Administrator never implies approval: the server also requires the approver to be the holder of the Checker role of that project's workflow and not the submitter, and it refuses otherwise (403) with a message the screen shows.
- Fund transfers are decided only from the source project; the receiving project shows no decision button and says why.
- Menu entries, routes and tabs follow the same grants (a route a role may not open shows "You do not have access to this page").
- Switching project or signing in as someone else empties the cached answers, so another person's figures are never shown.

## Department scope

Not available yet. The backend's design (`RC4_2_DEFECT_RESOLUTION.md`) adds `fpna_department_scopes` so a Marketing Head edits and submits only marketing lines (422 `department_out_of_scope`) and the lookups offer only their departments. It belongs to RC4.3, whose contract is not published. Until then every user with a budget grant can see and draft every department's lines; the frontend does not filter departments itself, because filtering in the browser is not security.

When the RC4.3 contract is published this page gets one row per department and role, taken from the server, and the Department selectors show only the departments the server lists.
