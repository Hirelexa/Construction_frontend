# Backend defect handoff (found by the RC4 / RC4.2 frontend verification)

Local synthetic environment only: API `http://127.0.0.1:8099/api/v1`. Every case below was seen against the real running backend, not a mock. Account names refer to the synthetic accounts in the local credentials file. Nothing here was worked around by widening a permission.

## Status after the backend's RC4.2 resolution (frontend re-test, 23 December 2026, evening)

| #   | Item                                                               | Status                                                                                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Plan lines dated before activation lost from cash and the forecast | **Partly resolved.** The sales-plan collection forecast and the Collection matrix are now exact for a historical as-of date (checked in the browser). The FP&A "Rolling cash flow" forecast still reads the cash register and is short by ₹2,36,34,337.50 for November to January |
| 2   | Milestone template apply returns 500 on a tower with milestones    | **Resolved**: 409 with a clear message; the safe repeat is `POST …/add-missing`, a separate call. The defect note described an `add_missing` field of `/apply`, which the runtime rejects (422 extra input); the live `openapi.json` tags `add-missing` as RC4.3                  |
| 3   | Importer ignores tower-scoped plans                                | Not re-tested in the browser yet                                                                                                                                                                                                                                                  |
| 4   | Forecast list oldest first                                         | **Resolved** (newest first; the frontend no longer pages)                                                                                                                                                                                                                         |
| 5   | `marketing_plan` mapping module                                    | **Resolved**                                                                                                                                                                                                                                                                      |
| 6   | Edit cannot submit; Accounts Checker holds no act                  | Submit grants exist (`fpna_budget:submit`, `fpna_transfer:submit`); the frontend honours them. Match submit still needs `fpna_bank:act`; department scope not built (RC4.3)                                                                                                       |
| 7   | Queue offers an action the server refuses                          | Not re-tested                                                                                                                                                                                                                                                                     |
| 8   | Reversing a bank match needs versions that cannot be read          | **Open**                                                                                                                                                                                                                                                                          |
| 9   | Organization cash register counts matched transfer legs            | **Open**                                                                                                                                                                                                                                                                          |
| 10  | Forecast comparison 404                                            | **Resolved for the sales-plan collection forecast id**; it answers 404 for an FP&A forecast id. The contract text says "forecast"; please state which kind                                                                                                                        |
| Q1  | Payment-rule milestone meaning                                     | answered from the code; built; please confirm                                                                                                                                                                                                                                     |

The numbered sections below keep the original reproduction steps.

## 1. Plan lines dated before activation are dropped from cash and the forecast

- **Project:** "Workbook Acceptance (synthetic)" (`2383ab15-faba-45f8-820b-8b8d328bddd8`), approved sales plan `91d2eb61-8164-40bc-aacc-301b351cf8cd` (November 2026 to April 2027), activated on 23 December 2026.
- **Request:** `POST /projects/{project}/fpna/forecasts/run` with `{"scope":"project","as_of":"2026-11-01","start":"2026-11-01","months":12,"grain":"month","opening_source_id":"8ee2aa25-c2c8-434c-bdce-bc579925cb2e","reserve":"0.00","include_financing":true}`, then `GET …/forecasts/{result_id}`. Browser evidence: jobs `4a7c51c5-1130-456e-a79b-9f2d9083e039` and `179197f5-d9e7-4243-83e0-127a7daf2401`, forecasts `fd45888c-0e35-4ee1-9c54-68b9d14df9d8` and `9590d76a-cbb6-4fae-8117-b512d01edc8b`.
- **Expected:** collected per month equals the plan: Nov 52,52,075; Dec 1,00,09,925; Jan 2,28,06,462.50; Feb 2,49,07,450; Mar 2,83,19,512.50; Apr 3,24,42,625; May 2,20,79,475; Jun 1,78,65,025 (through April 12,37,38,050; through June 16,36,82,550).
- **Actual:** Nov 0.00; Dec 47,57,850; Jan 96,76,275; Feb to Jun exact. Both runs identical. The same request matched all eight months once, a few seconds before the plan was activated (04:22 UTC); every later run differs.
- **Evidence of cause:** `GET …/fpna/cash?start=2026-11-01&end=2027-01-31&scope=project&direction=in` after activation lists "planned sales of Dec 2026: booking receipts" ₹47,57,850 with `due_on` **2026-12-23** (the plan date is 2026-12-01) and nothing for November. So plan lines dated before the activation date are moved to the activation date or not created, and ₹2,36,34,337.50 of planned receipts disappear from the forecast. They are in neither a month nor `unscheduled` (₹13,89,45,450, unchanged).
- **Impact:** F24's November to January cannot pass. The frontend asserts all eight months and reports BLOCKED.
- **Needed:** keep the plan date for overdue amounts (as overdue), or refuse activation, and make the behaviour documented.

## 2. Applying a milestone template to a tower that already has milestones returns 500

- **Request:** `POST /projects/{project}/milestone-templates/{template}/apply` with `{"tower_id": "<tower that already has milestones>"}` (Cedar tower A). Request id `06b62398…`.
- **Expected:** 409 "Tower already has milestones" (as for a different template), or an idempotent 200.
- **Actual:** 500. A fresh tower works.

## 3. The sales-plan importer ignores tower-scoped payment plans

- **Steps:** create payment plans scoped to towers A, B, C (`tower_id` set), make A the default, import the original workbook.
- **Expected:** each imported line takes the plan of its tower.
- **Actual:** every imported line gets the project's default plan. Tower C (seven stages) needed its lines patched to its own plan afterwards.

## 4. `GET /fpna/forecasts` returns oldest first

- **Request:** `GET /projects/{project}/fpna/forecasts?scope=project&limit=1`.
- **Expected (contract):** newest first.
- **Actual:** the oldest forecast. The frontend reads up to 10 pages of 100 and sorts by `generated_at`; with hundreds of automatic forecasts per project this is costly. A `sort`/`order` parameter or a real newest-first order is needed.

## 5. (Resolved) The RC4.1 mapping enum had no `marketing_plan`

- **Resolved:** the revised RC4.2 contract and the runtime both list `marketing_plan`; the Sources screen offers it.

## 6. Edit and submit grants do not line up

- **Budgets:** `marketing_head` holds `fpna_budget:edit`, creates a draft (201), then `POST …/budgets/{id}/actions {"action":"submit"}` returns 403. Only a role with `fpna_budget:act` can submit.
- **Bank matches:** `accounts` proposes a match (`POST …/transfers/{id}/reconcile`) and is then offered no action on it; submit needs another role (`pm`).
- **Transfers:** `accounts_checker` holds `fpna_fundtransfer:create` but is never offered approve, return or reject; only `pm` and `finance_head` decide.
- **No department scope:** a marketing user sees and drafts for every department.
- **Expected:** a documented rule for who submits what, and a checker role that can check.
- **Note:** the frontend offers exactly what the server lists and never widens a permission.

## 7. The approvals queue offers an action the server then refuses

- **Steps:** project Cedar, a bank match submitted by `pm`. `GET …/fpna/approvals` as `admin` lists `allowed_actions: ["approve","return","reject"]`. `POST …/fpna/matches/{id}/actions {"action":"approve", …}` as `admin` returns 403 `forbidden` "Only the people holding the role for Checker can decide." (request id `8054c438fe1e4473bfb287a06a1b9390`). The same call as `finance_head` returns 200.
- **Expected:** `allowed_actions` omit actions the caller cannot take.
- **Same pattern on transfers:** `POST …/transfers/{id}/actions` from the destination project returns 403 "A transfer is decided from its source project." (request id `91eb8a4f6f2b4752af2c73b6db7ae18a`) while the transfer is listed with actions there. The frontend now hides decisions on the receiving side.

## 8. Reversing a bank match needs versions that no read returns

- **Steps:** approve a bank match (a transfer leg, project Cedar), then propose its reversal with the `data` of the original (`POST …/fpna/matches` with `reversal_of`, as the Matching screen does).
- **Expected:** the reversal is accepted, or the current versions can be read.
- **Actual:** 409 `stale_version` "The bank row changed since you opened it." (the row version rose from 1 to 2); after correcting it, 409 "A cash entry changed since you opened it." The cash entry's current version is not returned by `GET …/cash/{id}` or the list (no `version` field). It succeeded only with the cash version set to the original plus one.
- **Impact:** the Matching screen's Reverse cannot succeed for an approved match.

## 9. The organization cash register counts matched transfer legs as ordinary cash

- **Steps:** record a ₹3,28,000 transfer from Cedar to Isolation, match both legs and approve both matches; then `GET /projects/{cedar}/fpna/cash?start=2026-12-01&end=2026-12-31&scope=organization&direction=in` and `direction=out`.
- **Expected (changelog):** "the organization view leaves a matched pair out".
- **Actual:** both legs stay listed with `class: operating` (`obligation_key: transfer:<reference>`), raising organization inflows and outflows by ₹3,28,000 each, before and after matching. The organization forecast does leave them out (other_in, operating_out and closing unchanged); only the register does not. See `F22_NUMERIC_ELIMINATION.md`.

## 10. `GET /fpna/forecast-comparison` answers 404 for every forecast

- **Request:** `GET /projects/{project}/fpna/forecast-comparison?forecast_id=<an existing forecast of the project>` (tried the F14 fixture forecast and the workbook forecast, as the Project Manager).
- **Expected:** 200 with `months` of forecast, actual and difference.
- **Actual:** 404 "Forecast not found." (request ids `2f976867d3744cfdbfd1c427982f9c60`, `adfe225c321641e2b6a92acce20e3d7d`). The route is served and listed in the runtime contract.

## Question Q1 (payment rules and milestones): answered from the code, please confirm

`PaymentMilestoneMapping.milestone_id` must be a `unit_milestones.id` of the project (the validator selects from `unit_milestones`). A billing certificate carries the same id and releases every booking the rule's scope (project, tower or unit) covers for that plan line. So a tower rule waits for the certificate of one unit's stage. The frontend now chooses tower, then unit, then stage, and shows names, status and dates, never ids. Please confirm that one reference unit per tower is the intended design, or add a template-item reference that spans units.

## Also observed

- **Resolved by the backend:** the `marketing_plan` mapping module; the source-mapping operations now in RC4.2 (contract revision hash `9f6d1d87…`); the missing `fpna_transfers` table (workers stalled for minutes); the missing `fpna_match` approval workflow on the isolation project (reconciliation now works).
- **Marketing head** can now list `/lead-sources` (200); the earlier 403 is resolved.
- **Login throttling** (5 a minute, 40 a day) locked the `admin` account for about 17 hours during testing; automated runs should use other accounts.

## RC4.3 notes for the backend (23 December 2026, evening)

1. **People and department rows.** `GET /department-scopes` returns user and department ids only. The Department access screen resolves names through the `user` and `department` lookups, which list the first 100 options; an organization with more people needs a lookup by id, or the names in the scope row.
2. **Effective access of another person.** `rc43MyScope` answers only for the caller. An administrator cannot see another person's effective access (role grants plus `all_departments`), their employee code, other roles or assigned projects. The Department access screen therefore shows the rows and says that a person with no row is not limited. A read such as `GET /department-scopes/effective?user_id=` would complete the register the business asked for.
3. **Draft ownership.** Any holder of `fpna_bank:match` can correct any draft (the backend's own note). If drafts must be private to their maker, `PUT /matches/{id}` needs an owner check and `actions` should reflect it.
4. **Forecast versions carry metadata only.** No monthly collections, outflows or financing assumptions, and the comparison lists differing figures by key with no month structure.
5. **Organization forecasts are stored under one project.** `GET /forecasts?scope=organization` returns forecasts under the project path where they were run; the Consolidated screen of another project shows none until one is run from it.
6. **`add-missing`** is documented in RC4.2's defect note as a flag of `/apply`; the contract and the runtime have it as its own call. The frontend uses the call.
7. **Accounts Checker and approvals.** In the synthetic organization the Accounts Checker holds `fpna_bank:act` and the all-departments grant, but the approver role of the bank-match workflow is the Project Manager and Finance Head role. The Finance Head decided every match in the browser runs.

## RC4.3.1 notes for the backend (23 December 2026, night)

1. **Defects 1 and 9 unchanged.** FP&A automatic refresh of the Workbook forecast: newest automatic historical snapshot `2c248793` has 5 of 8 months equal (Nov 0.00, Dec 47,57,850, Jan 96,76,275); cumulative April ₹10,01,03,712.50 and June ₹14,00,48,212.50, each short ₹2,36,34,337.50. Organization register, 23 Dec window: 7 matched legs (₹10,00,000) in outflows and 3 (₹7,52,000) in inflows still listed as `operating`.
2. **Export without download.** Finance Head and Accounts Checker hold `fpna_report:export` and get 201 from `POST /fpna/exports`, then 403 from `GET /planning-files/{id}/download` on their own file (no `planning:download`).
3. **People lookup.** Finance Head and Accounts Checker hold `fpna_setup:manage` but get 403 on `GET /fpna/lookups?kind=user`, so they cannot find a person to assign and see assigned people as "A colleague". A lookup by id or names in scope rows would fix it.
4. **`fpna_bank:assign`** is held only by the Administrator role; no other synthetic account can reassign. Please give it to a supervisor role, and add a second Accounts Maker account.
5. **Mixed-department budget.** Marketing Head: overview and utilization show the Marketing slice (₹1,20,00,000 of ₹7,80,00,000) but `GET /budgets` returns none and `GET /budgets/{id}` is 404. Reproducible request table: `MARKETING_BUDGET_VISIBILITY_EVIDENCE.md`.
6. **Contract silence.** RC4.1 `rc41CreateLender`, `rc41GetCashState`, `rc41ListBasisSnapshots`, `rc41ListLenders`, `rc41ListSources`, `rc41UpdateLender` state no permission; the runtime enforces one.
7. **Permissions matrix** named for RC4.3.1 was not published (three files in `RC4_3_1/`).
8. **Login throttle.** The Administrator account is locked for about 8.7 hours and Accounts reached its limit; a higher limit for synthetic accounts would help automated runs.

## Verification of the corrected runtime and open items (23 December 2026, night)

- **Defect 1 and defect 9: confirmed fixed** in the running backend. F24: 8 of 8 months after a worker refresh, the earlier short snapshot differs by ₹2,36,34,337.50; F22: organization external totals unchanged in every state, legs kept in the audit listing. F10 fixture verified.
- **Announced as already changed but not visible in the running instance** (please check the running process uses the new code): (a) Marketing Head budget list still empty while overview and utilization show ₹1,20,00,000 (`MARKETING_BUDGET_VISIBILITY_EVIDENCE.md`); (b) Finance Head and Accounts Checker still get 403 on `GET /fpna/lookups?kind=user`; (c) their own export download still 403.
- **Three projects named "F10 Acceptance (synthetic)"** exist (two empty). Names are not unique; the frontend now selects by id.
- **Still needed:** a non-administrator holder of `fpna_bank:assign`, a second Accounts Maker, F03 and F11 as demo projects, the six insight rules on the demo project.

## Notes for the backend (24 December 2026, after the RC4.3.2 integration)

1. **RC4.3.2 not served.** None of the 27 operations is in the running `openapi.json`. The frontend is built against the proposed file (sha256 `e74dd465…`); please publish the runtime-verified file when ready.
2. **No role holds `fpna_policy:view` or `:manage`;** the Administrator has 43 grants and none of them.
3. **The F24 worker refresh did not run** after an expense in the Workbook project on 24 December (two runs, seven minutes each); the newest snapshots date from 17:49 UTC for both Cedar and Workbook. Earlier the same step took 12 seconds. If the demo worker is stopped during the regression, please restart it or say so.
4. **Marketing Head budget list** still empty against an overview showing ₹1,20,00,000.
5. **Accounts Maker Two** can open only the three "F10 Acceptance (synthetic)" projects in the browser (projects list); please give the maker accounts the same projects.
6. **`fpna_bank:assign`** is held by the Accounts Checker and the Finance Head, no longer by the Administrator; no separate Accounts Supervisor account yet.
7. **Role lookup:** the policy contract takes approvers as user or role ids, and no lookup of roles exists for FP&A; the screen chooses people only.
