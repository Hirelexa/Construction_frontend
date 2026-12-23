# Fixtures requested from the backend session (frontend, 23 December 2026)

The F14 fixture project made the scenario checkable in the browser in minutes. The same is needed for the remaining partial scenarios. Please publish, in `RC4_runtime/`, a dedicated synthetic project per case with its ids (project, accounts, budget, forecast) in a JSON file like `f14-synthetic.json`.

| Scenario | Fixture (from `RC4_Acceptance.md`)                                                                                                                                        | Expected                                                                                         |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| F03      | April budget ₹10,00,000; a paid expense of ₹6,00,000 consuming it; a distinct unpaid invoice of ₹1,00,000; a ₹1,00,000 commitment not yet billed                          | consumed ₹7,00,000, committed ₹1,00,000, cleared ₹6,00,000, transferable ₹2,00,000               |
| F10      | a ₹1 crore sale; ₹45 lakh demanded; ₹30 lakh cleared; ₹5 lakh pending                                                                                                     | ₹10 lakh unreceived + ₹5 lakh pending + ₹55 lakh unbilled = ₹70 lakh future; revenue unavailable |
| F11      | a ₹5 crore company facility; a ₹2 crore draw cleared; a ₹1 crore customer collection on a ₹50 lakh opening                                                                | ₹3.5 crore cash before expenses; outstanding ₹2 crore; undrawn ₹3 crore; no loan revenue         |
| F17      | low spend, excess forecast costs, delayed collections, a reserve breach, an inefficient channel and borrowing dependency in one project; and a project with zero bookings | one insight per condition with evidence and period; no invented cost per booking                 |

Also needed: the insight rules for forecast cost excess, delayed collections, reserve breach, channel efficiency and borrowing dependency (only `collection_risk` and `underspend` exist today).

## Added 23 December 2026 (evening)

| Case                          | Fixture                                                                                                                                                                                                                         | Expected                                                                                                                                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workflow A (marketing budget) | a project where an annual marketing budget of ₹1,20,00,000 is active with ₹10,00,000 a month, a marketing spend source mapping in place, and a current-month line with ₹6,00,000 of recorded marketing spend and no commitments | available ₹4,00,000 for that month; carry-forward, redistribution, transfer to another authorized budget, retain and lapse each tested on its own copy; the annual total unchanged unless a revision is approved; no cash expenditure created by any movement |
| Workflow E (insights)         | the six insight conditions of F17 plus an upcoming loan repayment and an unusual expenditure                                                                                                                                    | one rules-based insight each, with evidence                                                                                                                                                                                                                   |

## RC4.3 (not published yet)

The frontend is waiting for `Implementation_References/RC4_3/` with `Bonsai_RC4_3_OpenAPI.json`, `RC4_3_CHANGELOG.md`, `RC4_3_PERMISSIONS_MATRIX.md`, `RC4_3_FRONTEND_INTEGRATION_GUIDE.md` and `RC4_3_ACCEPTANCE_SCENARIOS.md`. It also found `POST /milestone-templates/{id}/add-missing` already served and described as RC4.3 in the live `openapi.json`; please confirm it is part of that contract (the defect note called it an `add_missing` flag of `/apply`, which the runtime rejects).

## Added 23 December 2026 (RC4.3.1)

- A second Accounts Maker account (the ownership checks used the Project Manager as the second preparer).
- A supervisor role holding `fpna_bank:assign` that is not the Administrator.
- A role holding `fpna_report:export` and `planning:download` and a department assignment, to test a department-limited export.
- Fixtures for F03, F10, F11 (as above), four more insight rules for F17 and a model provider for F18.
