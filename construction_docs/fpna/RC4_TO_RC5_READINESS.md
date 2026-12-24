# RC4 to RC5 readiness

> **Reading this document:** sections are appended in date order and earlier sections are kept as history. Where they differ, the **latest dated section governs** (for example: approval maximum inclusive; distinct retain, reserve, surrender and lapse with a central pool; F22 28/29; F24 blocked as of the final round).


Nothing from RC5 is implemented. F09 and every procurement-dependent case stay blocked until a procurement source exists.

## Blocked on RC5

- F09: ₹10 lakh purchase order, ₹6 lakh bill, ₹4 lakh cleared.
- Committed material spend, supplier payment schedules, vendor invoices and other liabilities come back as `unavailable` coverage on every forecast, with the dependency named by the server (procurement module, accounts-payable module, liabilities register). The frontend shows them as missing sources, not as zero.

## Already in place for RC5

- The source registry, coverage display and freshness bar take new sources from server data.
- Budget, commitment, forecast and reconciliation screens show procurement figures as unavailable with the server's reason.
- Contractor claims and certified bills work live and are the nearest equivalent to F09.

## Needed before the partial cases close

See the partial-case table in `RC4_FINAL_UAT_REPORT.md`, plus backend fixes D1, D2, D3, D5, D6 and D7.

## Update, 23 December 2026 (later)

- Still blocked on RC5, unchanged: F09 and the sources `procurement`, `supplier_payment_schedules`, `vendor_invoices`, `other_liabilities`. No procurement data was simulated.
- Before RC5 starts, the open backend items that affect cash and approvals are defects 1, 8 and 9 and the question Q1 in `BACKEND_DEFECT_HANDOFF.md`; RC5 adds payables to the same cash register, so defect 9 (transfer legs counted as ordinary cash) should be settled first.
- The frontend is ready to show payables as new sources: coverage, the freshness bar and the cash register take them from server data.

## Update after RC4.3 (23 December 2026, evening)

RC4.3 is integrated (`RC4_3_INTEGRATION_REPORT.md`). Still not started and still blocked on RC5: procurement and accounts payable, and with them F09. What RC5 should find in place: the bank match maker-checker (payables will be matched through the same workflow), department scope (a payables screen must be closed or filtered for a limited person), forecast versions (a payables source will appear in a snapshot's fingerprint and assumptions), and the Forecast history screen. Before RC5, settle backend defect 9 (transfer legs in the organization cash register) and defect 1 (past-dated plan lines in the FP&A forecast's automatic refreshes), and decide the business questions in `RC4_BUSINESS_SIGNOFF.md`.

## Update after RC4.3.1 (23 December 2026, night)

Nothing from RC5 was started; F09 and procurement, supplier invoices and payables stay blocked. What RC5 inherits: default-deny department access (a payables screen must be closed or filtered for a person with no department or limited to departments), bank-match ownership and reassignment (payables will be matched through the same workflow), forecast versions with month-by-month comparison, and the generated API inventory (`scripts/api-inventory.mjs`), which will list any new server operation as missing. Before RC5: backend defects 1 and 9 (unchanged today), a non-administrator holder of `fpna_bank:assign`, the people lookup for roles that manage access, download of one's own export, and the answers in `RC4_PENDING_BUSINESS_DECISIONS.md` (D-02, D-06, D-07, D-10, D-11 block).

## Update after the corrected backend (23 December 2026, night)

Backend defects 1 and 9 are corrected and verified live: F24 and F22 pass (`F24_FINAL_VALIDATION.md`, `F22_FINAL_VALIDATION.md`), and F10 passes on the loaded fixture. The generated inventory is unchanged (192 operations, 0 missing). Still before RC5: the six reassignment steps (accounts rate-limited, a supervisor role and a second Accounts Maker needed), fixtures F03 and F11 as demo projects, F17 running six rules on the demo, a model provider or a business decision on F18, and the business answers that block (D-06, D-10, D-11, and the rolling-forecast part of D-02). The backend states it has already changed limited-person budget reconciliation, the people lookup and own-export download; the running instance did not show them when checked. RC5 itself is not started.

## Update, 24 December 2026 (approved decisions)

All fifteen business decisions are approved. Frontend: D-01, D-05, D-06, D-08 done; D-02, D-03, D-04, D-07, D-09, D-12, D-14 partial; D-10, D-11, D-13 blocked on the RC4.3.2 contract, which is not yet published. The reassignment journey, F22, F24 and F10 pass; F03, F11, F17, F18 remain partial (fixtures not on the demo); F09 remains the RC5 dependency. See `RC4_BUSINESS_POLICY_IMPLEMENTATION_MATRIX.md` and `RC4_FINAL_KNOWN_LIMITATIONS.md`. **RC5 has not been started.** Before RC5: publish RC4.3.2 and build the approval policy, employee register and access-request screens against it; load F03 and F11; run six insight rules on the demo; create the Accounts Supervisor role and the browser project access for the second maker.

## Update, 24 December 2026 (RC4.3.2)

The proposed RC4.3.2 contract (27 operations) is integrated; its screens (Approval policies, Employee register, Access requests, Collections by original date, By classification, Your prepared reports, Retain or surrender, Unused-budget policies, Budget recommendations, Insight rule runs, Annual reconciliation) wait for the backend to serve it. **Before RC5:** the backend publishes the runtime-verified RC4.3.2 contract and passes the acceptance scenarios; the frontend pins the new hash and verifies each screen live; a role is granted `fpna_policy:*`; the worker refresh is re-confirmed for F24; fixtures F03, F11, F17, F18 are loaded; dedicated Supervisor, Maker A and Maker B accounts exist with browser access to a common project. RC5 has not been started.

## Update 2026-12-24

RC4.3.2 is runtime-verified and integrated (217 unique operations). RC5 has not been started. Blocking RC4 acceptance: policy permission accounts for D-04, D-13 and the unused-budget policies; fixtures for F03, F11, F17, F18. F09 remains the RC5 dependency.

## Update 2026-12-24 (second)

RC5 not started. Before RC4 business acceptance: the approver lookup for policy managers, boundary-rule confirmation, F03/F11/F17/F18 fixtures, unused-budget semantics and expiry, and a final backend regression. F09 stays the RC5 dependency.

## Update 2026-12-24 (third)
RC5 not started. RC4 acceptance still needs: approver lookup and boundary fix, unused-budget semantics, F03/F17/F18 fixtures, a running demo worker, then a re-run of F24 and the policy journey (`e2e/fpna-policy-browser.mjs` is ready and stops at BLOCKED until then). F09 stays the RC5 dependency.

## Final (2026-12-24)
RC4 frontend is implemented against all 34 RC4.3.2 operations (226 unique). Business acceptance is pending for every decision. Blocking before acceptance: the backend items in `RC4_FINAL_KNOWN_LIMITATIONS.md` (D-03 persistence, F24 migration and worker, F22 reversal, F03 fixture, F17/F18 data, D-11). RC5 has not started; F09 remains its dependency.
