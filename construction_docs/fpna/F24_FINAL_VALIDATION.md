# F24 final validation (23 December 2026, corrected backend)

> **Reading this document:** sections are appended in date order and earlier sections are kept as history. Where they differ, the **latest dated section governs** (for example: approval maximum inclusive; distinct retain, reserve, surrender and lapse with a central pool; F22 28/29; F24 blocked as of the final round).


**Status: PASSED.** The backend corrected defect 1 (`RC4_runtime/F24_ROOT_CAUSE_ANALYSIS.md`, `F24_AUTOMATIC_REFRESH_FINAL_RESULTS.md`). The corrected runtime was verified before testing (`e2e/fpna-f24-final-ui.mjs`, 18 of 18). This replaces the earlier "partial" result.

## Reference identified before comparing

| Item                              | Value                                                                     |
| --------------------------------- | ------------------------------------------------------------------------- |
| Project                           | Workbook Acceptance (synthetic), `2383ab15-faba-45f8-820b-8b8d328bddd8`   |
| Historical cutoff                 | as of 2026-11-01, start 2026-11-01, 12 months, financing included, pinned |
| Scenario                          | none (the FP&A cash flow forecast of the workbook has no scenario)        |
| Engine                            | `fpna-forecast/3`                                                         |
| Opening source                    | bank account `8ee2aa25…`                                                  |
| Reference snapshot                | `14f80d65…`, equal to the workbook in 8 of 8 months before the test       |
| Earlier short snapshot (defect 1) | `2c248793…`, kept exactly as it was (snapshots are never edited)          |
| Running backend                   | Construction Backend 0.1.0, 802 paths                                     |

## The test

A synthetic ₹1,25,000 expense was recorded on the project (a changed source). The running worker then refreshed the forecast **by itself, within seconds** (two new automatic snapshots, each pinned, each following a parent, each still as of 2026-11-01).

## Expected, actual and variance, month by month (customer collections, ₹)

Taken from the newest automatic snapshot, after the worker refresh.

| Month   | Workbook (expected) |      Actual | Variance | Earlier short snapshot | Recovered by the correction |
| ------- | ------------------: | ----------: | -------: | ---------------------: | --------------------------: |
| 2026-11 |          5252075.00 |  5252075.00 |     0.00 |                   0.00 |                  5252075.00 |
| 2026-12 |         10009925.00 | 10009925.00 |     0.00 |             4757850.00 |                  5252075.00 |
| 2027-01 |         22806462.50 | 22806462.50 |     0.00 |             9676275.00 |                 13130187.50 |
| 2027-02 |         24907450.00 | 24907450.00 |     0.00 |            24907450.00 |                        0.00 |
| 2027-03 |         28319512.50 | 28319512.50 |     0.00 |            28319512.50 |                        0.00 |
| 2027-04 |         32442625.00 | 32442625.00 |     0.00 |            32442625.00 |                        0.00 |
| 2027-05 |         22079475.00 | 22079475.00 |     0.00 |            22079475.00 |                        0.00 |
| 2027-06 |         17865025.00 | 17865025.00 |     0.00 |            17865025.00 |                        0.00 |

**Cumulative:** to April ₹12,37,38,050.00 (expected ₹12,37,38,050), to June ₹16,36,82,550.00 (expected ₹16,36,82,550). Every one of the eight months equals the workbook to the paisa, in the reference snapshot and in every automatic snapshot of this run.

## The ₹2,36,34,337.50 discrepancy is resolved

Refreshed snapshot minus the earlier short snapshot (`2c248793…`), summed over the eight months: **₹2,36,34,337.50** exactly (November ₹52,52,075, December ₹52,52,075, January ₹1,31,30,187.50). The short snapshot is still on file, so the before and after can be compared side by side on Forecast history.

## Checks

| Check                                                                                                                                                           | Result                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| All eight months, manual generation                                                                                                                             | pass (reference snapshot, 8 of 8)                                   |
| Through the automatic worker refresh                                                                                                                            | pass (every snapshot of this run, 8 of 8)                           |
| Refresh keeps the historical cutoff, pinned status and a parent                                                                                                 | pass                                                                |
| Cumulative April and June                                                                                                                                       | pass                                                                |
| Reference and earlier snapshots unchanged by the refresh                                                                                                        | pass                                                                |
| Current rolling forecast stays separate (as of today, not pinned, not forced to equal the workbook)                                                             | pass                                                                |
| Browser: the short and the refreshed snapshots compared month by month on Forecast history; November rises from ₹0 to ₹52,52,075; same cutoff and same scenario | pass                                                                |
| Browser: the refreshed snapshot reopens by its exact id, labelled Historical, with the November to January figures, and survives a browser refresh              | pass                                                                |
| Collection forecast and Collection matrix (24 of 24 cells)                                                                                                      | unchanged and exact (checked again by the backend and earlier here) |

## Business decision D-02

The backend implemented the cutoff rule as "a past as-of reproduces the figures as that day saw them; today's view is separate". The business has not confirmed D-02 to the frontend. Its second part (what a **rolling** forecast does with plan dates before today) is still open: the backend notes that a rolling forecast reads the rescheduled date. See `RC4_PENDING_BUSINESS_DECISIONS.md`.

## Evidence files

`e2e/fpna-f24-final-ui.mjs`, `e2e/fpna-f24-final-results.json`, `F24_HISTORICAL_VALIDATION.md`, `screenshots/live-2/f24-final-*.png`, the backend's `F24_AUTOMATIC_REFRESH_FINAL_RESULTS.md`.
