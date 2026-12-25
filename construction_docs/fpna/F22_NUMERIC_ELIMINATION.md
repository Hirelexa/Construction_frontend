# F22 numeric elimination (live, synthetic)

Two runs on 23 December 2026 against the local backend, no mocks:

1. **Through the browser, ₹1,75,000, Birch to Workbook Acceptance (synthetic)** (`e2e/fpna-f22-ui.mjs`, reference `F22UI-4yigt`), each step by the role that owns it, numbers read from the live API around every state. This is the primary evidence.
2. **Through the HTTP API, ₹3,28,000, Cedar to Isolation** (`e2e/harness/f22_numeric.py`, `f22_reverse.py`, reference `F22N-6a7876`), which also carries the reversal to the end and the cash-register view (below).

## Result: partial

The forecast behaves as accepted and every control passes. Two things stop a full pass: the Matching screen cannot reverse an approved match (backend defect 8), so the transfer could not be reversed from the browser, and the organization cash register counts matched legs as ordinary cash (backend defect 9). The Consolidated screen was not run for this transfer from Birch (an organization forecast is listed under one project only); the elimination is shown by the organization forecast numbers instead, and the Cedar run on the screen showed "Left out (matched)" for `UI-REC-6c2945`.

## Run 1: browser, ₹1,75,000 (December 2026)

| State                             |           Birch cash out |          Workbook cash in | Organization forecast: other_in | operating_out |      closing |
| --------------------------------- | -----------------------: | ------------------------: | ------------------------------: | ------------: | -----------: |
| S0 before                         |                    ₹0.00 |             ₹47,57,850.00 |                       ₹5,00,000 |    ₹14,97,000 | ₹5,25,39,099 |
| S1 approved, legs planned         | ₹1,75,000.00 (+1,75,000) | ₹49,32,850.00 (+1,75,000) |                       ₹5,00,000 |    ₹14,97,000 | ₹5,25,39,099 |
| S3 both legs matched and approved |             ₹1,75,000.00 |             ₹49,32,850.00 |                       ₹5,00,000 |    ₹14,97,000 | ₹5,25,39,099 |

- Source project movement −₹1,75,000; destination +₹1,75,000; organization effect ₹0 (the organization forecast, taken automatically after each change, is identical in all three states; it keeps following the as-of-today, financing-included family).
- A draft changed no cash (Birch out stayed ₹0.00 until approval).
- `internal_transfers` coverage stays partial throughout: "19 transfer(s) are not fully reconciled to the bank" (other synthetic transfers).

| Step                                                                                           | Who             | Result                                                                                                   |
| ---------------------------------------------------------------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------- |
| Create with a server preview: two cash effects, organization net ₹0                            | Accounts Maker  | pass                                                                                                     |
| Save as a draft that moves no money                                                            | Accounts Maker  | pass                                                                                                     |
| Submit                                                                                         | Accounts Maker  | pass                                                                                                     |
| Independent approval                                                                           | Finance Head    | pass, legs planned                                                                                       |
| Record the bank movement                                                                       | Accounts Maker  | pass                                                                                                     |
| Import both bank statements (synthetic feed, API)                                              |                 | 200 / 200                                                                                                |
| Reconcile: each leg offers only its own project's rows; both matches proposed, nothing cleared | Accounts Maker  | pass                                                                                                     |
| Source and destination match: submitted by the Finance Head, approved by the Project Manager   |                 | pass (each project's own workflow)                                                                       |
| Transfer reads "Reconciled", nothing remaining                                                 |                 | pass                                                                                                     |
| Reverse while a leg is matched                                                                 | Project Manager | refused with "reverse those matches first" (pass)                                                        |
| Audit history                                                                                  |                 | created, submit, approved, approve, recorded, reconcile_proposed (pass)                                  |
| Reverse a matched leg on the Matching screen                                                   | Accounts Maker  | **fail**: the dialog stays open with "This record changed on the server" (409 `stale_version`); defect 8 |
| Consolidated screen                                                                            | Project Manager | not run from Birch (see above)                                                                           |

Also covered by run 2 and the roles walkthrough: duplicate submission 409, stale version refused, self-approval 403, a role without the act grant 403, a decision from the receiving side 403, an Administrator refused as bank-match approver (403), and a stray bank row left unmatched.

## Run 2: API, ₹3,28,000 (full cycle including reversal)

## Result of run 2

**F22 stays partial.** The forecast behaves as accepted. The organization cash register does not: it counts both legs of a matched transfer as ordinary operating cash (backend defect 9).

## Numerical before-and-after reconciliation

### Cash register (obligation level, `GET /cash`, December)

| State                                              | Cedar out    | Isolation in | Organization in | Organization out | Organization net |
| -------------------------------------------------- | ------------ | ------------ | --------------- | ---------------- | ---------------- |
| S0 before                                          | 45,95,750.00 | 28,80,000.00 | 3,88,34,850.00  | 48,45,750.00     | 3,39,89,100.00   |
| S1 approved (legs planned)                         | 49,23,750.00 | 32,08,000.00 | 3,91,62,850.00  | 51,73,750.00     | 3,39,89,100.00   |
| S2 recorded, not matched                           | 49,23,750.00 | 32,08,000.00 | 3,91,62,850.00  | 51,73,750.00     | 3,39,89,100.00   |
| S3 both legs matched and approved                  | 49,23,750.00 | 32,08,000.00 | 3,91,62,850.00  | 51,73,750.00     | 3,39,89,100.00   |
| S5 after the matches and the transfer are reversed | 45,95,750.00 | 28,80,000.00 | 3,88,34,850.00  | 48,45,750.00     | 3,39,89,100.00   |

Source project movement −₹3,28,000 and destination +₹3,28,000 as expected; organization net unchanged (₹0 effect). But the organization gross inflows and outflows each rise by ₹3,28,000 and stay risen after matching: the matched pair is not left out of the register (each leg is `class: operating`, `obligation_key: transfer:<reference>`).

### Forecast (`as_of` 2026-12-23, December period)

| State       | Cedar operating_out | Cedar closing | Isolation other_in | Isolation closing | Organization other_in | Organization operating_out | Organization closing |
| ----------- | ------------------- | ------------- | ------------------ | ----------------- | --------------------- | -------------------------- | -------------------- |
| S0 before   | 46,27,000           | 2,76,51,249   | 28,80,000          | 38,80,000         | 5,00,000              | 14,97,000                  | 5,25,39,099          |
| S2 recorded | 49,55,000           | 2,73,23,249   | 32,08,000          | 42,08,000         | 5,00,000              | 14,97,000                  | 5,25,39,099          |
| S3 matched  | 49,55,000           | 2,73,23,249   | 32,08,000          | 42,08,000         | 5,00,000              | 14,97,000                  | 5,25,39,099          |
| S5 reversed | 46,27,000           | 2,76,51,249   | 28,80,000          | 38,80,000         | 5,00,000              | 14,97,000                  | 5,25,39,099          |

- Source project: operating out +₹3,28,000, closing −₹3,28,000.
- Destination project: inflow +₹3,28,000, closing +₹3,28,000.
- Organization: inflow, outflow and closing unchanged in every state. Neither leg inflates the group totals, whether or not it is matched.
- `internal_transfers` coverage stays `partial` throughout because other synthetic transfers in the organization are still unreconciled; the reason text counts them. The count of the one transfer cannot be isolated from it.

## Controls exercised (all passed)

| Control                                       | Observed                                                                                 |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Duplicate submission                          | second submit 409                                                                        |
| Stale version                                 | approve with an old version refused                                                      |
| Self-approval                                 | maker approve 403                                                                        |
| Role without the act grant (Accounts Checker) | approve 403                                                                              |
| Receiving-side decision                       | approve from the destination project 403 "A transfer is decided from its source project" |
| Independent approval                          | Finance Head 200, status approved, two legs planned                                      |
| Record                                        | recorded by the Accounts Maker, legs recorded                                            |
| Reconciliation                                | one match per leg, submitted, approved by the Checker (an Administrator was refused 403) |
| Reconciled                                    | both legs matched ₹3,28,000, remaining ₹0, status reconciled                             |
| Unmatched or mismatched                       | a stray ₹111 credit on the destination account stayed visible and unmatched              |
| Reverse while matched                         | 409                                                                                      |
| Reverse the matches                           | a compensating match for each leg proposed, submitted and approved                       |
| Reverse the transfer                          | 200, status reversed, both projects back to S0                                           |
| History                                       | created, submit, approved, approve, recorded, reconcile_proposed, reversed               |

Not exercised in this session: a closed period (the backend's own tests cover it: `409 locked_period` at create, submit, approve, record and reverse).

## What this exposed

- Backend defect 8: reversing a match needs the current bank-row version and the cash entry's current version, and no read returns the cash version (`GET /cash/{id}` has no version). The original proposal's versions are stale after approval, so the Matching screen's Reverse sends a request the server refuses (409 `stale_version`). The numbers above were obtained by sending the bank-row version from the row list and the cash version as the original plus one, which is a guess a client should not have to make.
- Backend defect 9: the organization cash register counts matched transfer legs as operating cash.
- Frontend: the cash register now marks each transfer leg as "Internal transfer" and states how many legs and how much the list includes.
