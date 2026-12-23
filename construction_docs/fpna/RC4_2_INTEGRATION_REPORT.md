# RC4.2 integration report (frontend)

Contract sha256 `888319521a30e36939a941d9c948fe90f210c936b68e468ed498213089731e3a`, 12 operations, replacing the temporary RC4.1.1 addendum. Types are generated into `src/shared/api/planning/rc4_2.generated.ts`.

| Area                   | Operation(s)               | Frontend                                                                                                                                                                                                            | Evidence                                                                                                           |
| ---------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| People lookup          | `rc41ResolvePeople`        | `useUserNames()` batches ids (repeated `ids` params), caches, falls back to "A colleague"                                                                                                                           | Unit test; a viewer saw real names with no 403                                                                     |
| Forecast freshness     | `rc41GetForecastFreshness` | Freshness bar: last updated, calculated time, data freshness, pending / running / completed / failed, missing sources; polls every 15 s while pending or running; FP&A reads also reload after any saved FP&A write | Unit tests. Not yet demonstrated live without clicking Run                                                         |
| Debt evidence          | `rc41UploadDebtEvidence`   | Typed `Document` response; dedicated upload on Facilities                                                                                                                                                           | Used in the live facility draw                                                                                     |
| Transfers              | nine `rc42` operations     | New screen S26 "Fund transfers": register with filters, new-transfer panel with live preview, drawer with legs and history, submit / cancel / approve / return / reject, record, reconcile, reverse                 | 6 unit tests. Lifecycle exercised live through the API; the screen has not been run against live data in a browser |
| Consolidated           | transfer elimination       | Panel on Consolidated: transfers in effect, fully matched ones left out, `internal_transfers` coverage                                                                                                              | Unit test                                                                                                          |
| marketing_plan mapping | RC4.1 mappings             | Module kept choosable when editing a source                                                                                                                                                                         | Runtime enum still lacks it (D6)                                                                                   |
| Milestone workflows    | milestone templates        | Apply to tower; mapping removal with `expected_version`                                                                                                                                                             | Works on fresh towers; 500 on a tower that already has milestones (D2)                                             |

## Transfer lifecycle, live API

Same-project and wrong-account previews return blocking issues; duplicate reference 409; maker cannot approve (403); return, resubmit and independent approval give two planned legs and status `committed`; viewer cannot record (403); record makes both legs `recorded`; maker or recorder cannot reverse (403) while an independent reversal works; history is recorded; the destination project shows its own leg; a matched source leg gives `partially_reconciled`; reverse is refused (409) while a leg is matched. Destination match is blocked by a missing approval workflow (503 `approval_unavailable`).

Gating: `VITE_RC4_OPERATIONS=all` covers RC4, RC4.1 and RC4.2. New permission module `fpna_fundtransfer` (view, create, act, record, reverse) added to admin config; `fpna_access` gained `organization`.

## Revision of the RC4.2 contract (later on 23 December 2026)

The backend republished `Implementation_References/RC4_2/Bonsai_RC4_2_OpenAPI.json` (sha256 `9f6d1d8714f5efb2613a1883b45ef4d8dd9b72ff098459d954326a24c90bb019`, 17 operations). Both hashes are pinned in `scripts/gen-rc2-types.mjs`; the repository copy and `rc4_2.generated.ts` are regenerated. Added: `rc41ListMappings`, `rc41CreateMapping`, `rc41UpdateMapping`, `rc41DeleteMapping` (module enum now includes `marketing_plan`) and `rc42CompareForecast`.

| Change                          | Frontend                                                                             | Result                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `marketing_plan` mapping module | Sources screen lists it like any other module; the workaround for editing it is gone | works against the runtime                                     |
| Mapping types from RC4.2        | `fpna.setup.mappings` uses the RC4.2 types                                           | tests pass                                                    |
| `rc42CompareForecast`           | wired as `fpna.forecasts.compare`; no screen yet                                     | the server answers 404 for every forecast (backend defect 10) |
| Transfer operations             | marked "runtime-verified by backend tests"; no shape change                          | unchanged behaviour                                           |

Also this phase: the forecast screen reopens an exact forecast by id and labels historical forecasts; the cash register marks internal transfer legs; the payment-rule form chooses tower, unit and stage; transfer decisions are offered only from the source project.

## Integration of the backend's resolution of the seven defects (23 December 2026, evening)

Read: `RC4_runtime/RC4_2_DEFECT_RESOLUTION.md`, `HISTORICAL_FORECAST_VALIDATION.md`, `F22_TRANSFER_VALIDATION.md`, `F14_SYNTHETIC_FIXTURE.md`, `READY.md`; the published contract has the same hash as the revision already integrated (17 operations).

| Backend change | Frontend work | Verified live |
|---|---|---|
| Forecast list newest first, stable pages | one page of 100 instead of up to ten pages re-sorted; the forecast a person ran or pinned is preserved | list order seen newest first; tests updated |
| Historical forecasts are pinned; rolling ones follow the day | Finance Rolling forecast sends the chosen as-of date (it always sent today before); Historical and Rolling labels on both forecast screens; reopening by id | Collection matrix exact for as-of 2026-11-01, repeated, reloaded, and apart from a rolling forecast |
| `marketing_plan` mapping module | Sources screen offers it as a normal module | live list and dropdown |
| `fpna_budget:submit`, `fpna_transfer:submit`; the route admits submit, act or edit per action | Submit and Cancel shown for the submit or act grant, every decision for the act grant, only when the server also lists the action; the permission catalogue lists the new keys | unit tests for each combination; the browser role walkthrough |
| `GET /lead-sources` accepts `marketing:view` | nothing to change; the Marketing Head can read it | 200 |
| Milestone template apply: 409 with a reason, and `add-missing` | the apply dialog offers add missing (safe to repeat), refuse, or replace unapproved | browser: refused, safe repeat, fresh tower, repeat refused |
| Importer gives each line its tower's plan | not re-tested yet | |
| Approval workflows for the Isolation, Birch, F14 and Workbook projects | none needed; fund-transfer reconciliation now works on both projects | F22 run in the browser |
| `GET /fpna/forecast-comparison` | `fpna.forecasts.compare`; "Forecast against actual collections" panel with a percentage computed from the two figures the server supplies | answers for the sales-plan collection forecast id; 404 for an FP&A forecast id |
| Department scope, bank-match submit grant | not built by the backend yet (RC4.3) | |

Two things in the backend notes did not match the running server: the flag `add_missing` of `/apply` does not exist (it is the separate `add-missing` call), and the comparison takes a sales-plan collection forecast id.
