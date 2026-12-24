# D-11 Department access impact: integration preparation

Status on 24 December 2026: **blocked, no operation**. Nothing was built and no endpoint is assumed. This note says what the backend documents, where the report would appear, what it would show, and the steps to take once a read operation is published.

## 1. No verified operation exists

| Source                                                                     | Checked                                                                                                                                                                              | Result                                                                                                       |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `contract/Bonsai_RC4_3_2_OpenAPI.json` (version 4.3.2, 34 operations)      | every path, summary, description and operationId searched for `impact` and `migrat`                                                                                                  | no match. The nearest operations are `access-people` and `access-requests`, which are not the impact report. |
| Live `GET http://127.0.0.1:8099/openapi.json` (830 paths, 1101 operations) | paths matching `access`, `impact`, `migrat`, `provenance`, `department-scope`; operation text matching `access impact`, `migration`, `0130`, `0131`, `provenance`, `all_departments` | no access-impact or migration operation. `billing-certificates/{id}/impact` is unrelated (billing).          |

Related operations that exist and are **not** the D-11 report:

- `GET /fpna/department-scopes/me`: the signed-in person's own scope.
- `GET /fpna/department-scopes/effective?user_id=`: the effective access (`all`, `departments` or `none`) of one person.
- `GET /fpna/department-scopes/changes`: the history of grants and revocations.

These show one person at a time and only after the fact. D-11 asks for a review per role before the migration is applied.

## 2. What the backend documents

Sources: `Implementation_References/RC4_runtime/MIGRATION_ACCESS_IMPACT.md` and `DEPARTMENT_ACCESS_IMPACT_REPORT.md`. The backend script `scripts/report_fpna_access_impact.py` was read, not run.

- **Migration 0130** gives `fpna_access:all_departments` to every CRM role that holds a cross-department planning key: forecast, bank, debt, revenue, close, fund transfer, report, reconcile, setup or organization scope.
- Roles that hold only budget, movement, cash line, insight or approval keys do not get the grant. Their people see only the departments assigned to them, and see nothing until a department is assigned (default-deny).
- **Migration 0131** records which grants the rule wrote, in `fpna_access_grant_provenance`. A rollback then removes only those grants and keeps grants that were given independently (business decision D-11).
- Limits:
  - A grant given by hand to a role the rule also covers cannot be told apart from the migration's grant.
  - Provenance for databases upgraded before 0131 is inferred.
- **The impact report is a local dry-run script, not an API.** It writes a Markdown table. For each organization and CRM role with an FP&A key, it shows:
  - the number of active people;
  - whether the role has the grant now;
  - whether the migration rule would grant it;
  - for roles the rule would not grant: how many people have a department assignment, and how many would see no department.
- It never prints names or emails.
- **Demo result (synthetic):**
  - 7 people are in planning roles. 5 keep all-departments access and 2 are limited to their assignments.
  - Marketing: 1 person, no grant, 1 assignment, so 0 would see nothing.
  - Viewer: 1 person, no grant, 0 assignments, so 1 would see nothing.
  - Accounts, Administrator, Finance (2 people) and Project manager: the grant now and after.
- **Mandatory production review** (from the backend document):
  1. Snapshot `module_role_permissions`.
  2. Run the report against a copy.
  3. The finance owner decides for every custom role (and any Project Manager or Administrator default): grant all departments, assign departments, or leave the role without access.
  4. Apply 0130 and 0131 in a maintenance window, then re-run the report and check the counts match the review.
  5. Keep the snapshot for rollback.

## 3. Where it would appear in the UI

**FP&A › Configuration and access › Department financial access** (screen S27, `/crm/finance/fpna/department-access`, `src/modules/crm/finance/fpna/screens/DepartmentAccess.tsx`).

The screen already has these panels: "Your own access on this project", "People with a department assigned", "Check a person's effective access" and "Access change history". The report would be a new read-only panel called **"Access impact before migration"**. It would sit after "Your own access on this project" and be shown only to people the server allows to read it.

Today `needs` for S27 is `fpna_setup:view`. The permission for the new panel must come from the published operation, not be guessed. The backend names the Administrator and the finance owner as the audience.

## 4. Fields to show (from the documented report)

| Column                             | Meaning                                                             | Note                                                              |
| ---------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Organization                       | organization name                                                   | only when the operation spans organizations                       |
| Role                               | CRM role name                                                       | custom roles flagged, since each needs a recorded decision        |
| People                             | active members of the role                                          | a count, never names                                              |
| Has the grant now                  | `fpna_access:all_departments` held today                            | yes or no                                                         |
| Migration grants it                | the rule would grant it (a cross-department planning key)           | yes or no                                                         |
| People with an assignment          | for roles not granted: people with at least one department assigned | a count                                                           |
| People who would see no department | for roles not granted: people minus those assigned                  | a warning when more than 0: the "nobody should see nothing" check |

Summary line: people in planning roles; how many keep all-departments access; how many are limited to assignments.

If the operation returns them, the panel should also show the report's as-of time, the database or migration revision it describes, and whether provenance was recorded or inferred. These are not in today's report and must not be made up.

Action: **"Export the impact table"** (RC4_BUSINESS_POLICY_SCREEN_GAPS.md, D-11). Add it only if the operation, or an export kind in the export register, supports it.

## 5. Steps once an operation is published

1. The backend publishes the operation in a versioned contract (`Implementation_References/RC4_x/…OpenAPI.json`) with its permission key and response schema, and serves it in the live `openapi.json`.
2. Confirm that the contract and the runtime agree (method, path, parameters, schema). `node scripts/api-inventory.mjs <runtime openapi.json>` will list the new operation as missing until it is integrated.
3. Generate the client types for the new contract (same pattern as `src/shared/api/planning/rc4_3_2.generated.ts`) and add a typed call to `fpna`. Do not write the call before the contract exists.
4. Add the read-only panel to S27, put its operationId in the screen's `operations`, and gate it on the published permission. A 403 shows the standard "not available for your role" state. An empty list shows "No planning roles found".
5. Show every count and yes/no exactly as returned. Do not compute anything on the client except the summary line, and that only if the server does not return it.
6. Unit test: render from a fixture of the published schema, including the "would see no department" warning row.
7. Live check, read-only, as the Administrator and as a person without the permission:
   - The panel matches the operation's response row by row.
   - On the demo it matches `DEPARTMENT_ACCESS_IMPACT_REPORT.md` (Marketing 1/no/no/1/0, Viewer 1/no/no/0/1, total 7, kept 5, limited 2), unless the data has changed since that report.
   - The second person is refused.
8. Update `RC4_BUSINESS_POLICY_IMPLEMENTATION_MATRIX.md` (D-11 from Blocked) and `RC4_FINAL_KNOWN_LIMITATIONS.md`.

**Owner of the blocker:** backend. The dry-run report must be served as a read operation in a published contract. The finance owner (business) separately records the decision for every custom role before production; the application cannot make that decision.
