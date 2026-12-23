# F24 historical validation

Project "Workbook Acceptance (synthetic)" (`2383ab15-faba-45f8-820b-8b8d328bddd8`), sales plan `91d2eb61-8164-40bc-aacc-301b351cf8cd`, forecast as-of 2026-11-01. Scripts: `e2e/fpna-workbook-ui.mjs` (import to activation), `e2e/fpna-f24-legacy-ui.mjs` (historical forecast and collection matrix), `e2e/fpna-f24-historical-ui.mjs` (the FP&A forecast), `e2e/fpna-workbook-mappings-ui.mjs` and `e2e/fpna-template-apply-ui.mjs` (payment rules and milestone template). Evidence files: `e2e/fpna-f24-legacy-results.json`, `e2e/fpna-f24-historical-results.json`.

## Result

| What is measured | Result |
|---|---|
| Sales-plan collection forecast and Collection matrix (Finance Rolling forecast and Collection matrix screens), historical as of 2026-11-01 | **pass**: all eight months, by stage, equal the workbook to ₹0.01; through April ₹12,37,38,050 and through June ₹16,36,82,550 |
| FP&A Rolling cash flow forecast ("collected" per month) | **still short**: November 0, December 47,57,850, January 96,76,275; February to June exact (₹2,36,34,337.50 missing in all). The backend's fix covers the sales-plan collection forecast and the planning cash forecast; this forecast reads the cash register, where plan lines dated before the activation date are re-dated to the activation date or not created |

F24 is therefore recorded as **partial**: the acceptance figures are met on the screens built for them (the plan and the collection matrix); the FP&A cash forecast does not yet carry the same collections (backend defect 1, remaining part).

## Steps

| Step | Result | Evidence |
|---|---|---|
| Import the workbook | pass | scan passed, 18 rows accepted, 0 rejected |
| Tower mapping | pass | towers A, B, C matched by name; each line takes its tower's own plan (the importer now does this) |
| Unit inventory eligibility | pass | 18 flats, 37,800 sq ft |
| Milestone template application (browser) | pass | an existing tower is refused with a clear message; adding only the missing stages is safe and repeats as a no-op; a fresh tower of two flats receives all 8 stages; applying again is refused (`e2e/fpna-template-apply-results.json`) |
| Payment-rule configuration (browser) | pass | the six tower-specific rules (A line 3, B line 3, C lines 3 to 6) were created on Billing & payment rules by choosing tower, unit and stage by name, in "Workbook Acceptance UI (synthetic)". The main workbook project's own rules were created earlier by the setup script |
| Preview, save, submit, independent approval, activation | pass | ₹30,26,28,000; maker submits, a different user approves, status active |
| Historical forecast | pass | request `as_of 2026-11-01`, labelled "Historical: as of 2026-11-01" |
| Collection matrix | pass | the 24 cells (8 months × booking, agreement, construction-linked) |
| Reopen after a browser refresh | pass | same forecast, same matrix |
| Repeated calculation, identical inputs | pass | the server answers with the forecast it already holds (same id `9d43ff3c-2ced-46fb-9207-5c894f1432bb`); the figures are identical |
| Rolling forecast kept apart | pass | as of today: labelled "Rolling", eight cells differ (overdue amounts move to today); the historical forecast is unchanged afterwards |
| Dashboard totals | partial | the FP&A CFO overview totals follow the cash register (see above) |

## The captured calculation

Request: `POST /projects/{project}/cashflow-forecasts/recalculate` with `{"sales_plan_id":"91d2eb61-8164-40bc-aacc-301b351cf8cd","scenario_id":"ace61fd5-b873-46bf-aac2-c426fbf425d5","as_of":"2026-11-01","date_from":"2026-11-01","date_to":"2027-07-01","grain":"month","reserve":"0.00","opening_source_id":"8ee2aa25-c2c8-434c-bdce-bc579925cb2e","currency":"INR"}`. Forecast `9d43ff3c-2ced-46fb-9207-5c894f1432bb`. The scenario ("Baseline F24") was created in the browser from the plan page.

| Month | Booking | Agreement | Construction-linked | Total |
|---|---:|---:|---:|---:|
| Nov 2026 | 52,52,075 | — | — | 52,52,075 |
| Dec 2026 | 47,57,850 | 52,52,075 | — | 1,00,09,925 |
| Jan 2027 | 49,18,425 | 47,57,850 | 1,31,30,187.50 | 2,28,06,462.50 |
| Feb 2027 | 51,48,550 | 49,18,425 | 1,48,40,475 | 2,49,07,450 |
| Mar 2027 | 50,37,350 | 51,48,550 | 1,81,33,612.50 | 2,83,19,512.50 |
| Apr 2027 | 51,48,550 | 50,37,350 | 2,22,56,725 | 3,24,42,625 |
| May 2027 | — | 51,48,550 | 1,69,30,925 | 2,20,79,475 |
| Jun 2027 | — | — | 1,78,65,025 | 1,78,65,025 |

The expected figures are held in the test only, as data; the application computes nothing from them.

## Forecast against actual

`GET /fpna/forecast-comparison?forecast_id=` accepts the id of this sales-plan collection forecast (not an FP&A forecast id: those return 404). For `9d43ff3c…` it answers `kind: historical`, one row per month with forecast, actual and difference; no customer payment has been recorded for this synthetic plan, so every actual is ₹0.00 and the difference equals the forecast. The Finance Rolling forecast shows this under the chart.

## Historical and current

A forecast is labelled "Historical" when its as-of date is before today and "Rolling" when it is today. A person's own run is followed (newer automatic recalculations with the same inputs replace it; the server's rolling forecast with other inputs does not); `?forecast=<id>` pins one forecast.
