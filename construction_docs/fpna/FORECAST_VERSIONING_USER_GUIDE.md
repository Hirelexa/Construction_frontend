# Forecast history and versions user guide (RC4.3)

FP&A, Forecasts, **Forecast history** (`/crm/finance/fpna/forecast-history`). Needs `fpna_forecast:view`; recalculating needs `fpna_forecast:run`. Closed to a department-limited person.

## What it shows

Every forecast snapshot of the project, newest first, in two kinds: **cash flow forecasts** (the FP&A Rolling cash flow) and **sales-plan collection forecasts** (Finance Rolling forecast and Collection matrix). For each:

| Column              | Meaning                                                                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reference           | the first eight characters of the snapshot id; click to open its details                                                                          |
| Calculation version | the engine that made it, for example `cashflow-forecast/4`. **Version unknown** for a snapshot made before versions were kept: nothing is guessed |
| As of               | the date the figures are taken, with "Historical" (the date is kept when refreshed) or "Rolling" (follows the day)                                |
| Calculated          | when it was made                                                                                                                                  |
| How it was made     | manual, automatic or recalculation                                                                                                                |
| Follows             | the snapshot it was recalculated from                                                                                                             |

## A snapshot's details

Calculation version, as-of date and whether it is historical or rolling, when it was calculated, how it was made, whether a scenario was applied, opening and closing cash (cash flow forecasts; incomplete sources are flagged), the source fingerprint (a hash of the records it read), the assumptions it was made with, the versions of the source records, and what it follows. "Open this snapshot exactly as it was calculated" opens it on its own screen (Rolling cash flow, or the Collection matrix), pinned: nothing newer replaces it.

## Recalculate

**Recalculate** asks for confirmation and explains that a **new snapshot** is made with the same cutoff, scenario and settings, from the records as they are now. The original is never changed or replaced. The new snapshot appears after the server's next pass (the drawer looks again every few seconds and offers it when it appears); from it you can go back to the original through "Follows". A historical snapshot keeps its cutoff.

## Compare

Tick two snapshots of the same kind and choose **Compare the two selected**. The server says whether they are identical, and whether they share the cutoff, the scenario, the source records and the calculation version ("Unknown" for an older snapshot), then lists the figures that differ. A percentage is shown only where both figures are amounts and the earlier one is not zero.

## Forecast against actual

On the Finance Rolling forecast, under the chart: the collections expected each month beside the customer payments really recorded, with the difference and its percentage of the forecast.

## What is not shown, and why

The version API does not return the monthly collections, expenditure or financing of a snapshot, or a comparison month by month; the screen does not invent them. Open the snapshot to read them; compare two snapshots for the differences the server reports.
