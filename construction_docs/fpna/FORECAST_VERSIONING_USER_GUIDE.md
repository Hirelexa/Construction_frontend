# Forecast history and versions user guide (RC4.3, month-by-month comparison added in RC4.3.1)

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

### Month by month

Under the server's comparison, **Month by month** shows the figures of the two snapshots side by side with the **variance amount and percentage**. The figures are read from each snapshot's own stored result (the forecast the snapshot names); nothing is recalculated from today's data.

- **Summary:** for each figure, the earlier snapshot, the later one and the variance. A flow is the total of the months; the opening balance is the first month's and the closing balance is the last month's.
- **Each month:** choose a figure ("Show each month for") to see it month by month with the variance. A month that only one snapshot has says "Month not in this snapshot". A percentage is not shown when the earlier figure is zero.

| Figure                                             | Cash flow forecast                              | Sales-plan collection forecast                                             |
| -------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------- |
| Opening balance, Closing balance                   | yes                                             | yes                                                                        |
| Customer collections                               | yes                                             | yes (booking, agreement and construction-linked receipts, and their total) |
| Other receipts, Financing received                 | yes                                             | yes                                                                        |
| Operating expenditure, Investing expenditure, Fees | yes                                             | one total outflow per month                                                |
| Loan repayments, Interest                          | yes                                             | not stored separately                                                      |
| Marketing expenditure, Contractor expenditure      | **not stored separately: marked not available** | not stored separately: marked not available                                |

A figure a snapshot did not keep reads "Not stored". If a snapshot's monthly figures cannot be read (it is not available to the role, or no longer exists) the panel says so for that snapshot instead of showing zeros. A snapshot made before versions were kept is compared like any other and its calculation version is shown as "Unknown (an older snapshot)".

## Forecast against actual

On the Finance Rolling forecast, under the chart: the collections expected each month beside the customer payments really recorded, with the difference and its percentage of the forecast.

## What is not shown, and why

The version API itself (`rc43GetForecastVersion`, `rc43CompareForecasts`) returns how a snapshot was made and which figures differ, with no monthly figures. The monthly figures come from the stored forecast each snapshot points at (read by its exact id). The stored cash flow forecast keeps one operating outflow per month, so marketing and contractor expenditure are not available for any snapshot; the screen says so and does not estimate them.

## Checked in a real browser

`e2e/fpna-rc431-compare-ui.mjs` (17 of 17): the monthly figures of two stored snapshots equal the API's stored months for every month; the variance and percentage are recomputed independently in the script; older snapshots without a recorded version are compared without failure. `e2e/fpna-rc43-versions-ui.mjs` covers the list, details, confirmed recalculation (the original unchanged, its eight months still equal to the workbook) and the server comparison.
