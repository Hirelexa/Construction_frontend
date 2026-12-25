# F22 final validation (23 December 2026, corrected backend)

> **Reading this document:** sections are appended in date order and earlier sections are kept as history. Where they differ, the **latest dated section governs** (for example: approval maximum inclusive; distinct retain, reserve, surrender and lapse with a central pool; F22 28/29; F24 blocked as of the final round).


**Status: PASSED.** The backend corrected defect 9 (`RC4_runtime/F22_ROOT_CAUSE_ANALYSIS.md`); the corrected runtime was verified before testing (`e2e/fpna-f22-final-ui.mjs`, 29 of 29). This replaces the earlier "partial" result.

## What was verified, and against what

- **Running backend:** Construction Backend 0.1.0, 802 paths, answering at `http://127.0.0.1:8099`. The backend's own analysis says the fix is the rule `Rc4Base.internal_transfer_legs`; the behaviour below was observed live, not assumed.
- **Fresh synthetic transfer:** ₹1,75,000.00, Birch (synthetic) to Workbook Acceptance (synthetic), reference `F22FINAL-djp68`, date 2026-12-23. Maker: Project Manager. Approver: Finance Head (the maker's own approval was refused, 403). Recorder: Accounts Checker. Both bank statement rows imported; each project's match proposed by the maker and approved by the Finance Head; reversal of both matches; reversal of the transfer by the Finance Head (neither maker nor recorder).
- **Two kinds of figure are kept apart**, as the backend defines them:
  - **Audit-register transactions** (every leg, for history): `GET /cash?scope=project`, or `scope=organization&source_module=fpna`.
  - **Consolidated external totals** (what leaves or enters the group): `GET /cash?scope=organization` without `source_module=fpna`, the organization overview and the organization export.

## Numbers at every state (23 December 2026, ₹)

Birch and Workbook columns are the project registers (`scope=project`); the organization columns are the consolidated external figures.

| State                             | Birch cash out | Workbook cash in | Legs listed (Birch / Workbook) | Org external out | Org external in | Org audit legs | Org overview actual out |
| --------------------------------- | -------------: | ---------------: | :----------------------------: | ---------------: | --------------: | -------------: | ----------------------: |
| S0 before                         |      501000.00 |       5218850.00 |             0 / 0              |        191000.00 |     13615700.00 |              0 |              1652000.00 |
| S0b draft (no cash effect)        |      501000.00 |       5218850.00 |             0 / 0              |        191000.00 |     13615700.00 |              0 |              1652000.00 |
| S1 approved, legs planned         |      676000.00 |       5393850.00 |             1 / 1              |        191000.00 |     13615700.00 |              2 |              1652000.00 |
| S2 recorded                       |      676000.00 |       5393850.00 |             1 / 1              |        191000.00 |     13615700.00 |              2 |              1652000.00 |
| S3 both legs matched and approved |      676000.00 |       5393850.00 |             1 / 1              |        191000.00 |     13615700.00 |              2 |              1652000.00 |
| S4 matches reversed               |      676000.00 |       5393850.00 |             1 / 1              |        191000.00 |     13615700.00 |              2 |              1652000.00 |
| S5 transfer reversed              |      501000.00 |       5218850.00 |             0 / 0              |        191000.00 |     13615700.00 |              0 |              1652000.00 |

Reading it:

- **Source and destination move by exactly the transfer.** Birch out and Workbook in each rise by ₹1,75,000.00 at approval (S1) and fall back at reversal (S5): `501000.00` and `5218850.00` before and after. A draft moves nothing (S0b equals S0).
- **Matched internal transfers do not inflate gross financial activity.** The organization external outflow (`191000.00`), external inflow (`13615700.00`) and overview actual outflow (`1652000.00`) are **identical in all seven states**, including while both legs are approved and matched (S3). No leg of this transfer is counted in them. Before the correction the register counted both legs (the earlier run: ₹7,52,000 of inflow and ₹10,00,000 of outflow of matched legs in one window were included).
- **Audit is preserved.** From approval to the end the organization audit listing shows both legs (2); after reversal the legs no longer exist (0). Each project's own register lists its leg, labelled "Internal transfer". The transfer history reads created, submit, approved, approve, recorded, reconcile_proposed, reversed.
- **Reversal restores the original balances** (S5 equals the state before this transfer, to the paisa), and it is refused while a leg is matched (409), as before.

## In the browser (Project Manager, 23 December 2026)

- **Cash outflows, this project, 23 December:** lists the leg, labelled "Internal transfer" (`screenshots/live-2/f22-final-project-register.png`).
- **Cash outflows, scope Organization, same day:** the leg is **not** listed (`f22-final-organization-register.png`).

## Not changed by this validation

The earlier browser run (₹1,75,000 including bank reconciliation of both legs on the Matching screen, defect 8 fix) and its numbers are kept in `F22_NUMERIC_ELIMINATION.md`. A synthetic residue of the first, failed attempt of this script is left in place (a second ₹1,75,000 transfer, `F22FINAL-dj4d1`, approved and matched, not reversed); it is why the "before" balance of this run is ₹5,01,000, and it never moves the organization figures.

## Evidence files

`e2e/fpna-f22-final-ui.mjs`, `e2e/fpna-f22-final-results.json`, `F22_NUMERIC_ELIMINATION.md`, `screenshots/live-2/f22-final-*.png`, the backend's `F22_ROOT_CAUSE_ANALYSIS.md`.
