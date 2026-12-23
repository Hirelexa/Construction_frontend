# RC4 final UAT report (frontend, live)

Branch `feat/rc4-fpna-fe`, nothing committed. UI `http://127.0.0.1:5173/crm/finance/fpna`, API `http://127.0.0.1:8099`. Synthetic data only, no mocked responses as evidence, no direct database access. Credentials come from the local credentials file and appear nowhere in this report.

Contracts (sha256 pinned in `scripts/gen-rc2-types.mjs`): RC4 `9113bc79…` (61 operations), RC4.1 `67440c1a…` (11), RC4.2 `888319521a30e36939a941d9c948fe90f210c936b68e468ed498213089731e3a` (12). A runtime-versus-contract diff matched RC4.2's 12 operations; the only differences were the RC4.1 `marketing_plan` mapping enum (still missing) and the debt-evidence response schema (fixed in RC4.2).

## Result by scenario (F01–F25)

| Result  | Count | Scenarios                                                                      |
| ------- | ----- | ------------------------------------------------------------------------------ |
| Passed  | 16    | F01, F02, F04, F05, F06, F07, F08, F12, F13, F15, F16, F19, F20, F21, F23, F25 |
| Partial | 8     | F03, F10, F11, F14, F17, F18, F22, F24                                         |
| Blocked | 1     | F09 (procurement, RC5)                                                         |
| Failed  | 0     | none                                                                           |

Most pass results come from the earlier live run recorded in `FPNA_UAT_RESULTS.md`; they were not all re-executed in this final session. What was re-executed now: F24, F14 (forecast comparison), the transfer lifecycle, the role walkthrough (API level) and the code checks below.

## Financial verification (this session)

- **F24 workbook, through the UI.** Setup pages, milestone template and tower milestones checked; workbook import (scan passed), preview (18 accepted, 0 rejected), save, submit, independent approval and activation done in the browser. Totals 18 units, 37,800 sq ft, ₹30,26,28,000. Planned receipts November to April match the workbook to the paisa (booking, agreement, construction-linked, total), before and after a browser refresh. The live sales-plan preview gives ₹12,37,38,050 through April and ₹16,36,82,550 through June.
- **Forecast month by month.** A run with as-of 2026-11-01 matched all eight months exactly (Nov 52,52,075; Dec 1,00,09,925; Jan 2,28,06,462.50; Feb 2,49,07,450; Mar 2,83,19,512.50; Apr 3,24,42,625; May 2,20,79,475; Jun 1,78,65,025). The same request repeated later matches only February to June; November to January come back as 0, 47,57,850 and 96,76,275. The server appears to treat amounts dated before the real today (23 Dec 2026) as overdue and moves them. I did not find the cause in the backend. The UI forecast check therefore asserts February to June only. F24 stays partial.
- **F14, live.** I recorded a real ₹50,00,000 facility draw dated 2027-02-15, approved by an independent approver. Forecasts run with and without financing differ by exactly ₹50,00,000 in every month from February 2027 and by 0 before it. The exact scenario inputs (opening ₹50 lakh, collections ₹100 lakh, other receipts ₹5 lakh, outflows ₹120 lakh, closing ₹85 lakh / ₹35 lakh) were not reproduced on one project, so F14 stays partial.
- **Transfers (RC4.2), API level.** Preview, create, duplicate reference 409, self-approval 403, return, resubmit, independent approval, record, source-leg reconcile, reversal refused while matched (409), independent reversal and history all exercised. Destination-leg reconciliation is blocked (D7).

## Role-based walkthrough

Run against the live API with the Marketing Head, Finance Head and other accounts (log kept outside the repo). Steps 0–18 pass, including self-approval prevention, independent approvers, viewer read-only, a role with no access, and month-close lock and reopen. Two findings: the edit grant cannot submit (every action needs the act grant), and no department scope exists. I have not yet repeated this walkthrough by clicking through the UI.

## Not yet done in the browser

- Live demonstration of automatic forecast refresh from a source change without clicking Run (the freshness bar and its states are covered by unit tests, not demonstrated live).
- Six-width sweep and text audit of the new screens (S26 fund transfers, collection basis, freshness bar).
- Fund-transfer reconcile and elimination screens against live data.

## Partial cases and their exact remaining dependency

| Case | Remaining dependency                                                                                                               |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------- |
| F03  | The ₹1 lakh unpaid invoice and ₹1 lakh unbilled commitment were not rebuilt with the exact figures.                                |
| F10  | Revenue stays unavailable by design (no accounting evidence); the ₹1 crore case was not rebuilt.                                   |
| F11  | The ₹3.5 crore cash-before-expenses arithmetic was not rebuilt on exact inputs.                                                    |
| F14  | The exact 50/100/5/50/120 lakh inputs on a single project; only the ₹50 lakh financing difference was verified.                    |
| F17  | Not every seeded insight case could be produced.                                                                                   |
| F18  | No model provider exists, so model timeout does not apply; expiry and repeat conversion are covered by fixtures only.              |
| F22  | Destination-leg bank match returns 503 `approval_unavailable` because the isolation project has no `fpna_match` approval workflow. |
| F24  | Payment-rule mapping was created by the setup script through the API, not in the UI; forecast months before today differ (D1).     |

## Remaining defects (backend unless noted)

- D1: forecasts shift pre-today amounts even when `as_of` is earlier; automatic recalculations repeat the same parameters.
- D2: `POST /milestone-templates/{id}/apply` returns 500 on a tower that already has milestones.
- D3: the importer gives every line the project default payment plan and ignores tower-scoped plans.
- D4: `GET /forecasts` returns oldest first (the frontend sorts by `generated_at`).
- D5: the marketing head cannot list `/lead-sources`; the edit grant cannot submit; no department scope.
- D6: the RC4.1 mapping enum lacks `marketing_plan`.
- D7: no `fpna_match` workflow on the isolation project.
- D8: workers stalled for several minutes on a missing `fpna_transfers` table before migration (since resolved).
- Frontend: viewers get one 403 from `/payment-plans` on the collection basis panel.

## Code checks

`tsc -b` and eslint on `src/modules/crm/finance`, `src/shared/api/planning` and `e2e` report nothing. Vitest on `src/modules/crm/finance` and `src/shared/api/planning`: 172 passing in 26 files. A full-suite run earlier had 66 failures; 28 were fixed in my test files, the rest trace to upstream commit `113ce12` or flaky tests. I did not re-run the full suite or the production build in this final pass.

## Synthetic data left on the server

Project "Workbook Acceptance (synthetic)" with plan `91d2eb61-8164-40bc-aacc-301b351cf8cd`, transfers `SYN-TRF…`, `TR-UAT-*`, `TR-REC-*`, bank statements and rows, an extra ₹50,00,000 facility draw, and `WB-` flats, plans and templates in Cedar.
