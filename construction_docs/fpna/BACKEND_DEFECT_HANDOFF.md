# Backend defect handoff (found by the RC4 / RC4.2 frontend verification)

Local synthetic environment only: API `http://127.0.0.1:8099/api/v1`. Every case below was seen against the real running backend, not a mock. Account names refer to the synthetic accounts in the local credentials file. Nothing here was worked around by widening a permission.

## 1. Forecasts move amounts dated before today, whatever `as_of` says

- **Project:** "Workbook Acceptance (synthetic)" (`2383ab15-faba-45f8-820b-8b8d328bddd8`), approved sales plan `91d2eb61-8164-40bc-aacc-301b351cf8cd` (November 2026 to April 2027).
- **Request:** `POST /projects/{project}/fpna/forecasts/run` with `{"scope":"project","as_of":"2026-11-01","start":"2026-11-01","months":8,"grain":"month","opening_source_id":"<bank account>","reserve":"0.00","include_financing":true}`, then `GET /projects/{project}/fpna/forecasts/{result_id}`.
- **Expected:** with `as_of` 2026-11-01 the collected amounts equal the sales plan's receipts: Nov 52,52,075; Dec 1,00,09,925; Jan 2,28,06,462.50; Feb 2,49,07,450; Mar 2,83,19,512.50; Apr 3,24,42,625; May 2,20,79,475; Jun 1,78,65,025.
- **Actual:** the first run (23 Dec 2026, 04:22) matched all eight months. The same request run later returns Nov 0.00, Dec 47,57,850, Jan 96,76,275 (Feb to Jun still match). The server appears to use the real clock to decide what is overdue and shifts those amounts, ignoring `as_of`. Automatic recalculations repeat the request with the same parameters and show the same shifted values.
- **Impact:** F24 forecast for November to January cannot be accepted. The frontend asserts all eight months and reports BLOCKED.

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

## 5. The RC4.1 mapping enum has no `marketing_plan`

- **Operations:** `rc41ListMappings`, `rc41CreateMapping`.
- **Expected:** `marketing_plan` is a valid module (the RC4.2 correction was promised).
- **Actual:** still absent from the enum; the RC4.2 file contains no mapping operations.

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

## Question for the backend

- **Q1. Payment rules and milestones.** `POST …/payment-milestone-mappings` accepts a unit-milestone id (created by applying a template to a tower), one per tower in the setup script. The application's rule form lists tower milestones from `GET …/milestones?tower_id=` (empty for these towers), so those rules cannot be created in the browser. Which id should a rule reference, and should it be one per unit, one per tower, or a template item?

## Also observed

- **Resolved by the backend:** the missing `fpna_transfers` table (workers stalled for minutes); the missing `fpna_match` approval workflow on the isolation project (reconciliation now works).
- **Marketing head** cannot list `/lead-sources` (403).
- **Login throttling** (5 a minute, 40 a day) locked the `admin` account for about 17 hours during testing; automated runs should use other accounts.
