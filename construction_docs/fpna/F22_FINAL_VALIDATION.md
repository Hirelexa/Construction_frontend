# F22 final validation (23 December 2026, after RC4.3.1)

**Status: PARTIAL. Not marked passed.** The forecast and every control behave as accepted. The organization cash register still counts matched internal transfer legs as ordinary cash (backend defect 9).

The brief asked for F22 to be repeated with a fresh internal transfer "after the updated backend is available". The backend notes published so far do not list a fix for defect 9, so the full F22 flow was **not** repeated as a new transfer cycle; the complete browser run with reversal passed earlier on 23 December (₹1,75,000, Birch to Workbook Acceptance; `F22_NUMERIC_ELIMINATION.md`). What was done today is a fresh read of the register after the RC4.3.1 ownership runs, which created and matched new synthetic transfer legs on Birch, and it shows the defect unchanged.

## Today's evidence: organization register, 23 December 2026 window, read as the Project Manager

`GET /projects/{birch}/fpna/cash?start=2026-12-23&end=2026-12-23&scope=…&direction=…` (all pages):

| Scope        | Direction | Rows |   Total (₹) | Transfer legs listed | Of which matched (stage cleared) | Total without matched legs (₹) |
| ------------ | --------- | ---: | ----------: | -------------------: | -------------------------------: | -----------------------------: |
| Project      | in        |    1 |    5,00,000 |                    1 |                           0 (₹0) |                       5,00,000 |
| Project      | out       |    8 |    3,26,000 |                    7 |                    3 (₹1,23,000) |                       2,03,000 |
| Organization | in        |   36 | 1,37,81,700 |                   28 |                    3 (₹7,52,000) |                    1,30,29,700 |
| Organization | out       |   30 |   38,56,000 |                   28 |                   7 (₹10,00,000) |                      28,56,000 |

The organization view is expected to leave a fully matched pair out. It lists the matched legs, class `operating`, for example `OW1-ansq6` ₹41,000 and `OW2-ansq6` ₹42,000 (both cleared, both still listed). Taking external inflows and outflows from this register overstates them by the matched transfer amounts (₹7,52,000 of inflow and ₹10,00,000 of outflow in this window).

## Required checks

| Check                                                       | Result                                                                                                                                                                                                                         |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Fresh synthetic internal transfer                           | two fresh transfers created, approved and recorded today (₹41,000 and ₹42,000, Birch to Workbook Acceptance) as fixtures of the ownership run; the full ₹1,75,000 flow with browser reconciliation of both legs passed earlier |
| Both project registers (source out, destination in)         | pass: source project outflow and destination inflow rise by the transfer amount; organization forecast unchanged (earlier run, numbers in `F22_NUMERIC_ELIMINATION.md`)                                                        |
| Consolidated management totals                              | the organization forecast leaves matched pairs out (other_in, operating_out and closing unchanged in every state); the Consolidated screen was not run from Birch (organization forecasts are stored under one project)        |
| External inflows and outflows exclude eligible matched legs | **FAIL** in the cash register (table above); pass in the forecast                                                                                                                                                              |
| Transaction details preserved for audit                     | pass: history lists created, submit, approved, approve, recorded, reconcile_proposed; the legs keep `obligation_key transfer:<reference>` and stay listed, labelled "Internal transfer"                                        |
| Reversal restores the original balances                     | pass (earlier run: both matches, then the transfer, reversed; Birch out back to ₹0.00, Workbook in back to ₹47,57,850.00)                                                                                                      |
| Reversal while a leg is matched                             | refused with "reverse those matches first" (pass)                                                                                                                                                                              |
| Bank-match reversal from the browser (defect 8)             | fixed in the frontend: the dialog reads the current bank-row and cash versions, stays open with the server's message                                                                                                           |

## What the frontend does about it

The Cash register labels legs "Internal transfer" and says that the subtotal includes them, so nobody reads the figure as external cash. It does not filter or recompute the server's rows. **F22 can be marked passed only when the organization register leaves matched pairs out of external inflow and outflow totals** (business decision D-07, `RC4_PENDING_BUSINESS_DECISIONS.md`).

## Evidence files

`F22_NUMERIC_ELIMINATION.md`, `e2e/fpna-f22-ui-results.json`, `e2e/fpna-f22-reverse-ui-results.json`, `e2e/fpna-transfer-elimination-ui.mjs`, `e2e/fpna-rc431-ownership-results.json` (the two fresh transfers), `e2e/harness/`, screenshots in `screenshots/live/` and `screenshots/live-2/`.
