# Forecast history and comparison user guide

What exists today (RC4.2). Version numbers, the calculation engine version, source snapshots and version-to-version comparison come with RC4.3 and are not shown until its contract is published; a forecast made before then has no version information and says so by showing none.

## Where

- FP&A, Forecasts, **Rolling cash flow** (`/crm/finance/fpna/forecast`): the projections of the whole project's cash, with a freshness bar above them.
- Finance & Collections, **Rolling forecast** and **Collection matrix**: the sales-plan collection forecast, by month and stage.
- **Consolidated forecast** and **Scenarios**: organization scope and what-if cases.

## Reading the freshness bar

| Item | Meaning |
|---|---|
| Calculated | when the forecast was made, and how long ago |
| Forecast `abcd1234` | its reference; "open exactly this one" keeps that forecast on screen |
| Historical / Rolling | Historical: the figures are taken as of a past date and keep that date when refreshed. Rolling: as of the day it was calculated; it follows the day |
| Sources read | the span of times the sources were read |
| Covers | this project or the organization, baseline or scenario, the period and grain, the as-of date, whether new financing is included, the reserve |
| Recalculation badge | up to date, pending (a source changed), in progress, completed or failed; the page checks every 15 seconds and shows the new forecast on its own |
| Sources | how many sources are complete, partial, missing or unavailable, and which |

## Choosing the as-of date

Rolling cash flow: "As of (the date the figures are taken)" on the run panel. Finance Rolling forecast: "As of (actuals up to)". Today gives a rolling forecast; an earlier date a historical one. The server never moves a historical date: a refresh adds a new snapshot beside it.

## Keeping a forecast in view

After you run a forecast the screen follows that run's inputs: a newer automatic recalculation with the same inputs replaces it, but the server's own rolling forecast (other inputs) does not. `?forecast=<reference>` pins one forecast; nothing newer replaces it, and the screen says so with a link to follow the newest again.

## Forecast against actual

On the Finance Rolling forecast, under the chart: month by month the forecast collections, the customer payments really recorded, the difference and the difference as a percentage of the forecast ("—" when nothing was forecast). A historical forecast is compared with everything since its date; a rolling one only with months that are over. Planned (budget) figures are not part of this comparison; the backend does not supply them.
