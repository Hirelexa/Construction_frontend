# F24 historical validation

Project "Workbook Acceptance (synthetic)" (`2383ab15-faba-45f8-820b-8b8d328bddd8`), sales plan `91d2eb61-8164-40bc-aacc-301b351cf8cd`, forecast as-of 2026-11-01. Scripts: `e2e/fpna-workbook-ui.mjs` (import to activation), `e2e/fpna-f24-legacy-ui.mjs` (historical forecast and collection matrix), `e2e/fpna-f24-historical-ui.mjs` (the FP&A forecast), `e2e/fpna-workbook-mappings-ui.mjs` and `e2e/fpna-template-apply-ui.mjs` (payment rules and milestone template). Evidence files: `e2e/fpna-f24-legacy-results.json`, `e2e/fpna-f24-historical-results.json`.

## Result

| What is measured                                                                                                                           | Result                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sales-plan collection forecast and Collection matrix (Finance Rolling forecast and Collection matrix screens), historical as of 2026-11-01 | **pass**: all eight months, by stage, equal the workbook to ₹0.01; through April ₹12,37,38,050 and through June ₹16,36,82,550                                                                                                                                                                                                                                                                                                           |
| FP&A Rolling cash flow forecast ("collected" per month), the calculation a person runs                                                     | **pass** on the clean replay below: all eight months equal the workbook before and after a refresh (April ₹12,37,38,050, June ₹16,36,82,550)                                                                                                                                                                                                                                                                                            |
| The automatic snapshots the server adds to that forecast afterwards                                                                        | **short**: November 0, December 47,57,850, January 96,76,275 (February to June exact; ₹2,36,34,337.50 missing). The original snapshot is never changed, but every later automatic refresh carries the shifted figures. The backend's fix covers the sales-plan collection forecast and the planning cash forecast; this forecast reads the cash register, where plan lines dated before the activation date are re-dated or not created |

F24 is recorded as **partial**: the acceptance figures are met by the plan, the collection matrix and the calculation a person runs; the automatic refreshes of the FP&A cash forecast still shift (backend defect 1, remaining part). The screen now says when what it shows is a later automatic snapshot and links to the original calculation, so a refreshed figure never silently replaces the one the person asked for.

## Full replay on a clean project, entirely in the browser

"Workbook Acceptance UI (synthetic)" (`df7779b7-2a2c-4422-94d5-ed5201bad279`), created by the setup script without payment rules; the six rules then created on Billing & payment rules, and `e2e/fpna-workbook-ui.mjs` run against it (`e2e/fpna-workbook-ui-project-results.json`):

| Step                                                                                                                                                                                                                          | Result                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| Payment rules listed (tower, unit and stage chosen by name)                                                                                                                                                                   | pass                     |
| Milestone templates and tower milestones present                                                                                                                                                                              | pass                     |
| Import the original workbook and map its columns (scan passed)                                                                                                                                                                | pass                     |
| Preview: 18 accepted, 0 rejected, ₹30,26,28,000                                                                                                                                                                               | pass                     |
| Save as a draft; the script's check that each tower's lines carry that tower's own plan ran and passed (whether the importer set them by itself was not recorded separately, so the importer fix is not counted as re-tested) | pass                     |
| Totals: 18 units, 37,800 sq ft, ₹30,26,28,000                                                                                                                                                                                 | pass                     |
| Submit (maker), approve (a different person), activate                                                                                                                                                                        | pass                     |
| Planned receipts November to April equal the workbook to the paisa, before and after a refresh                                                                                                                                | pass                     |
| FP&A forecast, eight months equal the workbook to the paisa, before and after a refresh                                                                                                                                       | pass (first calculation) |

Not done in the browser on that project: the milestone dates (set by the setup script; the screens to edit them exist) and the tower and unit creation.

## Steps

| Step                                                    | Result  | Evidence                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Import the workbook                                     | pass    | scan passed, 18 rows accepted, 0 rejected                                                                                                                                                                                                                                    |
| Tower mapping                                           | pass    | towers A, B, C matched by name; each line takes its tower's own plan (the importer now does this)                                                                                                                                                                            |
| Unit inventory eligibility                              | pass    | 18 flats, 37,800 sq ft                                                                                                                                                                                                                                                       |
| Milestone template application (browser)                | pass    | an existing tower is refused with a clear message; adding only the missing stages is safe and repeats as a no-op; a fresh tower of two flats receives all 8 stages; applying again is refused (`e2e/fpna-template-apply-results.json`)                                       |
| Payment-rule configuration (browser)                    | pass    | the six tower-specific rules (A line 3, B line 3, C lines 3 to 6) were created on Billing & payment rules by choosing tower, unit and stage by name, in "Workbook Acceptance UI (synthetic)". The main workbook project's own rules were created earlier by the setup script |
| Preview, save, submit, independent approval, activation | pass    | ₹30,26,28,000; maker submits, a different user approves, status active                                                                                                                                                                                                       |
| Historical forecast                                     | pass    | request `as_of 2026-11-01`, labelled "Historical: as of 2026-11-01"                                                                                                                                                                                                          |
| Collection matrix                                       | pass    | the 24 cells (8 months × booking, agreement, construction-linked)                                                                                                                                                                                                            |
| Reopen after a browser refresh                          | pass    | same forecast, same matrix                                                                                                                                                                                                                                                   |
| Repeated calculation, identical inputs                  | pass    | the server answers with the forecast it already holds (same id `9d43ff3c-2ced-46fb-9207-5c894f1432bb`); the figures are identical                                                                                                                                            |
| Rolling forecast kept apart                             | pass    | as of today: labelled "Rolling", eight cells differ (overdue amounts move to today); the historical forecast is unchanged afterwards                                                                                                                                         |
| Dashboard totals                                        | partial | the FP&A CFO overview totals follow the cash register (see above)                                                                                                                                                                                                            |

## The captured calculation

Request: `POST /projects/{project}/cashflow-forecasts/recalculate` with `{"sales_plan_id":"91d2eb61-8164-40bc-aacc-301b351cf8cd","scenario_id":"ace61fd5-b873-46bf-aac2-c426fbf425d5","as_of":"2026-11-01","date_from":"2026-11-01","date_to":"2027-07-01","grain":"month","reserve":"0.00","opening_source_id":"8ee2aa25-c2c8-434c-bdce-bc579925cb2e","currency":"INR"}`. Forecast `9d43ff3c-2ced-46fb-9207-5c894f1432bb`. The scenario ("Baseline F24") was created in the browser from the plan page.

| Month    |   Booking | Agreement | Construction-linked |          Total |
| -------- | --------: | --------: | ------------------: | -------------: |
| Nov 2026 | 52,52,075 |         — |                   — |      52,52,075 |
| Dec 2026 | 47,57,850 | 52,52,075 |                   — |    1,00,09,925 |
| Jan 2027 | 49,18,425 | 47,57,850 |      1,31,30,187.50 | 2,28,06,462.50 |
| Feb 2027 | 51,48,550 | 49,18,425 |         1,48,40,475 |    2,49,07,450 |
| Mar 2027 | 50,37,350 | 51,48,550 |      1,81,33,612.50 | 2,83,19,512.50 |
| Apr 2027 | 51,48,550 | 50,37,350 |         2,22,56,725 |    3,24,42,625 |
| May 2027 |         — | 51,48,550 |         1,69,30,925 |    2,20,79,475 |
| Jun 2027 |         — |         — |         1,78,65,025 |    1,78,65,025 |

The expected figures are held in the test only, as data; the application computes nothing from them.

## Forecast against actual

`GET /fpna/forecast-comparison?forecast_id=` accepts the id of this sales-plan collection forecast (not an FP&A forecast id: those return 404). For `9d43ff3c…` it answers `kind: historical`, one row per month with forecast, actual and difference; no customer payment has been recorded for this synthetic plan, so every actual is ₹0.00 and the difference equals the forecast. The Finance Rolling forecast shows this under the chart.

## Historical and current

A forecast is labelled "Historical" when its as-of date is before today and "Rolling" when it is today. A person's own run is followed (newer automatic recalculations with the same inputs replace it; the server's rolling forecast with other inputs does not); `?forecast=<id>` pins one forecast.
