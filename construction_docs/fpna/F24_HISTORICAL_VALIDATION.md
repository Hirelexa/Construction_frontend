# F24 historical validation

Project "Workbook Acceptance (synthetic)" (`2383ab15-faba-45f8-820b-8b8d328bddd8`), sales plan `91d2eb61-8164-40bc-aacc-301b351cf8cd`, forecast as-of 2026-11-01. Scripts: `e2e/fpna-workbook-ui.mjs` (steps 1 to 12), `e2e/fpna-f24-historical-ui.mjs` (steps 10 to 15, with the evidence kept in `e2e/fpna-f24-historical-results.json`).

## Result: partial (backend blocked)

Every frontend step passes. The forecast months November to January do not equal the workbook, and the failing assertion is kept. The monthly values are reproducible and identical across runs, so the cause is in the data the backend builds before the forecast reads it.

## Steps

| Step                                      | Result              | Evidence                                                                                                                                                                                                                                                   |
| ----------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Import workbook                         | pass                | scan passed, 18 rows accepted, 0 rejected                                                                                                                                                                                                                  |
| 2 Tower mapping                           | pass                | towers A, B, C matched by name                                                                                                                                                                                                                             |
| 3 Inventory eligibility                   | pass                | 18 flats, 37,800 sq ft                                                                                                                                                                                                                                     |
| 4 Payment rules                           | pass, with a caveat | rules exist for A (line 3), B (line 3) and C (lines 3 to 6). In this project they were created by the setup script. In "Workbook Acceptance UI (synthetic)" the same six rules were created in the browser through the new tower, unit and stage selectors |
| 5 Preview                                 | pass                | ₹30,26,28,000                                                                                                                                                                                                                                              |
| 6 Save                                    | pass                | draft plan                                                                                                                                                                                                                                                 |
| 7 Submit                                  | pass                | status submitted                                                                                                                                                                                                                                           |
| 8 Independent approval                    | pass                | approved by a different user                                                                                                                                                                                                                               |
| 9 Activate                                | pass                | active                                                                                                                                                                                                                                                     |
| 10 Generate historical forecast           | pass                | run 1 below                                                                                                                                                                                                                                                |
| 11 Verify all eight months                | **fail (backend)**  | see the table                                                                                                                                                                                                                                              |
| 12 Refresh the browser                    | pass                | the screen still shows a forecast with the same inputs                                                                                                                                                                                                     |
| 13 Reopen the same forecast               | pass                | `?forecast=<id>` opens exactly that forecast and keeps it                                                                                                                                                                                                  |
| 14 Second forecast, identical inputs      | pass                | different forecast id, identical request                                                                                                                                                                                                                   |
| 15 Compare by exact id                    | pass                | both return identical months                                                                                                                                                                                                                               |
| 16 Collection matrix and dashboard totals | partial             | see below                                                                                                                                                                                                                                                  |

## The two runs (browser, captured from the network)

Request (both runs): `POST /projects/{project}/fpna/forecasts/run` with `{"scope":"project","as_of":"2026-11-01","start":"2026-11-01","months":12,"grain":"month","opening_source_id":"8ee2aa25-c2c8-434c-bdce-bc579925cb2e","reserve":"0.00","include_financing":true}`.

| Run | Job                                    | Forecast id                            | Calculated (UTC)    |
| --- | -------------------------------------- | -------------------------------------- | ------------------- |
| 1   | `4a7c51c5-1130-456e-a79b-9f2d9083e039` | `fd45888c-0e35-4ee1-9c54-68b9d14df9d8` | 2026-12-23 08:10:16 |
| 2   | `179197f5-d9e7-4243-83e0-127a7daf2401` | `9590d76a-cbb6-4fae-8117-b512d01edc8b` | 2026-12-23 08:11:06 |

Source snapshot: 21 sources, each read at 08:10:16 (run 1). Calculation version, scenario and a snapshot id are not returned by the contract; the scenario is `scope: project`.

| Month         | Workbook        | Forecast (both runs) | Difference      |
| ------------- | --------------- | -------------------- | --------------- |
| Nov 2026      | 52,52,075.00    | 0.00                 | −52,52,075.00   |
| Dec 2026      | 1,00,09,925.00  | 47,57,850.00         | −52,52,075.00   |
| Jan 2027      | 2,28,06,462.50  | 96,76,275.00         | −1,31,30,187.50 |
| Feb 2027      | 2,49,07,450.00  | 2,49,07,450.00       | 0               |
| Mar 2027      | 2,83,19,512.50  | 2,83,19,512.50       | 0               |
| Apr 2027      | 3,24,42,625.00  | 3,24,42,625.00       | 0               |
| May 2027      | 2,20,79,475.00  | 2,20,79,475.00       | 0               |
| Jun 2027      | 1,78,65,025.00  | 1,78,65,025.00       | 0               |
| Through April | 12,37,38,050.00 | 10,01,03,712.50      | −2,36,34,337.50 |
| Through June  | 16,36,82,550.00 | 14,00,48,212.50      | −2,36,34,337.50 |

The two runs are identical, so the shortfall is not random and not caused by the frontend. The same request matched all eight months once, at 04:22 UTC on the same day, a few seconds before the plan was activated.

## Cause (evidence for the backend)

On the project's Cash inflows screen the register shows what the activation created: "planned sales of Dec 2026: booking receipts", amount ₹47,57,850, **due 2026-12-23** (the plan says 2026-12-01), and no entry at all for November. So plan lines dated before the activation date were either moved to the activation date or never created, and ₹2,36,34,337.50 of planned receipts (November, December and January) are missing from the forecast, neither in a month nor in the "not yet dated" total (₹13,89,45,450, unchanged). This is backend defect 1.

## Collection matrix and totals (step 16)

- The planned receipts of the approved plan, month by month and stage, equal the workbook from November to April before and after a refresh (plan page, `e2e/fpna-workbook-ui.mjs`).
- The FP&A "How collections are calculated" panel lists the plan's receipts by stage from the forecast's obligations, so it shows the shortfall above, not the workbook.
- The older Finance "Collection matrix" and "Rolling forecast" screens need a scenario created from the plan page, which only a role that can create scenarios may do (Accounts cannot), and the Project Manager account is locked by the daily sign-in limit; they were not exercised.

## Historical against rolling

- A forecast whose as-of date is before today is labelled "Historical: figures as of <date>" in the freshness bar; one with today's date is labelled "Rolling".
- After a person runs a forecast the screen follows that run's own parameters. The server's automatic recalculations with the same parameters replace it; automatic forecasts with other parameters (today's rolling forecast) do not.
- `?forecast=<id>` pins an exact forecast; nothing newer replaces it, and the screen says so.
- The contract's new forecast comparison (`GET /fpna/forecast-comparison?forecast_id=`) is wired as `fpna.forecasts.compare` but the running server answers 404 "Forecast not found" for every forecast tried (backend defect 10), so no screen uses it yet.
