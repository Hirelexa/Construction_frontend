# F24 final validation (23 December 2026, after RC4.3.1)

**Status: PARTIAL. Not marked passed.** The automatic refresh of the FP&A cash flow forecast still loses the November to January receipts (backend defect 1). Everything else in F24 passes, including the automatic refresh of the sales-plan collection forecast.

The brief asked for F24 to be repeated "after the updated backend is available". The backend's published readiness notes (`RC4_runtime/RC4_FINAL_READINESS.md`) do not list a fix for defect 1, and the live reads below show it unchanged, so the complete workbook flow was **not** repeated in the browser today (it would reproduce the same result). The browser flow passed on 23 December earlier in this work and is kept in `F24_HISTORICAL_VALIDATION.md` and `e2e/fpna-workbook-ui-results.json`. The numbers below were read from the live backend today, over HTTP, with exact snapshot ids.

## Workbook, per month (customer collections)

| Month    |   Workbook (₹) |
| -------- | -------------: |
| Nov 2026 |   52,52,075.00 |
| Dec 2026 | 1,00,09,925.00 |
| Jan 2027 | 2,28,06,462.50 |
| Feb 2027 | 2,49,07,450.00 |
| Mar 2027 | 2,83,19,512.50 |
| Apr 2027 | 3,24,42,625.00 |
| May 2027 | 2,20,79,475.00 |
| Jun 2027 | 1,78,65,025.00 |

Cumulative: to April **₹12,37,38,050**, to June **₹16,36,82,550**.

## Required checks

| Check                                                         | Sales-plan collection forecast (Collection matrix, Finance Rolling forecast)                                                                              | FP&A Rolling cash flow forecast                                                                                        |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| All 24 collection cells (3 stages x 8 months)                 | **pass**: manual historical snapshot `9d43ff3c`, 8 of 8 months equal (booking + agreement + construction-linked), read today                              | n/a (one figure per month)                                                                                             |
| All eight forecast months, manual generation                  | **pass** (earlier browser run, 12 of 12 steps on a clean replay project)                                                                                  | correct on the first calculation only (earlier browser run)                                                            |
| Recalculation                                                 | **pass**: the original snapshot is unchanged, a new snapshot follows it; its eight months still equal the workbook (browser, `fpna-rc43-versions-ui.mjs`) | not repeated                                                                                                           |
| Automatic source-triggered refresh                            | **pass**: automatic historical snapshot `90270231` (as of 1 Nov 2026, pinned), 8 of 8 months equal, cumulative April and June exact, read today           | **FAIL**: newest automatic historical snapshot `2c248793`: 5 of 8 months equal; Nov ₹0, Dec ₹47,57,850, Jan ₹96,76,275 |
| Browser refresh / reopening the historical snapshot by its id | **pass** (earlier browser run: same snapshot id on reload and on identical re-run)                                                                        | the snapshot reopens by id; its figures are the short ones above                                                       |
| Historical comparison                                         | **pass**: two stored snapshots compared month by month in the browser, every month equal to the stored figure (`fpna-rc431-compare-ui.mjs`)               | same screen; compares the short figures faithfully                                                                     |
| Current rolling forecast                                      | separate from the historical one (earlier browser run)                                                                                                    | as-of today; shows actual receipts as well, so it is not expected to equal the workbook                                |
| Cumulative April ₹12,37,38,050 and June ₹16,36,82,550         | **pass**: ₹12,37,38,050.00 and ₹16,36,82,550.00                                                                                                           | **FAIL**: ₹10,01,03,712.50 (short ₹2,36,34,337.50) and ₹14,00,48,212.50 (short ₹2,36,34,337.50)                        |

## The one remaining defect, with numbers

Newest automatic **historical** FP&A snapshot `2c248793` (project Workbook Acceptance, as of 1 November 2026, pinned):

| Month      | Stored (₹) |   Workbook (₹) | Equal |
| ---------- | ---------: | -------------: | ----- |
| Nov 2026   |       0.00 |   52,52,075.00 | no    |
| Dec 2026   |  47,57,850 | 1,00,09,925.00 | no    |
| Jan 2027   |  96,76,275 | 2,28,06,462.50 | no    |
| Feb to Jun |      equal |          equal | yes   |

The three short months total ₹2,36,34,337.50 (the plan lines dated before the plan was activated are moved to the activation date or not created, so they leave the cash register the FP&A forecast reads). Reproduce: `GET /projects/2383ab15-faba-45f8-820b-8b8d328bddd8/fpna/forecast-versions?kind=planning`, open any version with `as_of` 2026-11-01, then `GET …/fpna/forecasts/{forecast_id}` and compare `periods[].collected`. The same table is in `BACKEND_DEFECT_HANDOFF.md` item 1.

## What the frontend does about it

It shows the server's figures and never corrects them. The Rolling cash flow screen labels a forecast Historical or Rolling, says "Refreshed automatically since you calculated this" with a link back to the original calculation, and the Forecast history screen keeps every snapshot, so the short refreshed figures and the correct original can be compared side by side. **F24 can be marked passed only when the automatic refresh of the FP&A forecast keeps all eight months.** Business decision D-02 (`RC4_PENDING_BUSINESS_DECISIONS.md`) must also be answered, because the fix depends on it.

## Evidence files

`e2e/fpna-workbook-ui-results.json`, `e2e/fpna-f24-historical-results.json`, `e2e/fpna-f24-legacy-results.json`, `e2e/fpna-rc43-versions-results.json`, `e2e/fpna-rc431-compare-results.json`, `F24_HISTORICAL_VALIDATION.md`, screenshots in `screenshots/live/` and `screenshots/live-2/`.
