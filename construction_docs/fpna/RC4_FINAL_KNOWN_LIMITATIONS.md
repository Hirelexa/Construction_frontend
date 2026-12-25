# RC4 final known limitations (24 December 2026, after the RC4.3.2 integration)

> **Reading this document:** sections are appended in date order and earlier sections are kept as history. Where they differ, the **latest dated section governs** (for example: approval maximum inclusive; distinct retain, reserve, surrender and lapse with a central pool; F22 28/29; F24 blocked as of the final round).


## RC4.3.2 is proposed, not served

The frontend integrated the 27 proposed RC4.3.2 operations (types, registry, adapters) and built their screens and panels. **The running backend serves none of them** (checked against its runtime `openapi.json`), and the backend's tracker lists the work as TODO. Nothing built on them has been verified against a running backend; the screens say "waiting for the server". When the backend publishes the runtime-verified contract, its hash must be pinned, the types regenerated and each screen verified (list in `RC4_BUSINESS_POLICY_IMPLEMENTATION_MATRIX.md`). No role holds `fpna_policy:view` or `fpna_policy:manage` yet, so even the Administrator is not offered the Approval policies screen.

## Environment (new)

- **The F24 worker refresh did not repeat:** after a source change, no new automatic historical snapshot appeared within seven minutes in two runs on 24 December (it appeared in 12 seconds earlier). Both Cedar and Workbook showed no new snapshot for about twenty minutes, which suggests the demo worker is idle or blocked while the backend's regression runs. The step is therefore recorded as unconfirmed on the latest run, not passed again.
- The Administrator no longer holds `fpna_bank:assign` (43 grants); the Accounts Checker and Finance Head do.

## Needs a backend contract (RC4.3.2 not yet published)

- **Approval Policy screens** (register, create and edit, validation, simulation, history): no operations exist. The frontend has not invented any.
- **Employee register fields** (code, roles, projects, designation), a lookup the access managers may use, **pending access requests**, independent authorization of organization-wide access changes, and a before-and-after effective-access preview.
- **Original planned date and overdue days** on a cash entry; revised expected date as its own field.
- **An access-impact report** (migration 0130) and a **list of earlier exports**.
- **Movement kinds** retain and surrender, redistribution by chosen percentages, and a policy check (cap, expiry) on a movement.

## Backend behaviour announced but not live when checked

Limited-person budget list agreeing with the overview; the people lookup for the Finance Head and Accounts Checker; own-export download for them. (`BACKEND_DEFECT_HANDOFF.md`.)

## Environment

- Accounts Maker Two can open only the three "F10 Acceptance (synthetic)" projects in the browser, not Birch or Cedar; the reassignment journey used the API for that maker.
- Marketing spend cannot be dated more than 730 days in the past or in the future, so the original D-14 example (April spend against a ₹1,20,00,000 budget) cannot be reproduced on an old or a future fiscal year; the carry-forward mechanics were verified without spend.
- F03 and F11 are not loaded as demo projects; F17 runs two insight rules on the demo; F18 has no model provider.
- Three projects are named "F10 Acceptance (synthetic)" (two empty).
- Login throttling (5 a minute, 40 a day per account) locked the Administrator and Accounts accounts earlier; browser sessions now reuse saved cookies.

## Frontend

- No separate "Accounts Supervisor" role exists to log in as; the Accounts Checker holds the reassign grant.
- The dedicated transfer filters (external, internal, all, unmatched, reversed) and the exports register are not built.
- The 65 baseline test failures belong to unrelated modules (dashboard, owners, HRMS, partners, admin access) and predate this work.

## Business

Open policy numbers: approval bands (D-13) and the carry-forward cap and expiry (D-14) have not been supplied, so nothing enforces them.

## Update 2026-12-24

- RC4.3.2 is served by the live backend; the proposed-only limitation is closed. The proposal's unused-action create/act operations were dropped by the backend.
- **Open:** no role holds `fpna_policy:view` or `fpna_policy:manage`, so approval policy and unused-budget policy screens cannot be verified live. No dedicated policy manager or viewer account exists.
- **Open:** `RUNTIME_READY.md`, the final permissions fixtures and synthetic account references for RC4.3.2 are not yet published.
- Open as before: F03, F11, F17, F18 fixtures; browser walkthrough with separate Maker A, Maker B and Supervisor (an `accounts_supervisor` account now exists but has no FP&A reads, and Maker B can open only the F10 projects); Marketing Head budget list; own-export download; D-11 access-impact report.
- **Closed:** F24 automatic worker refresh (18/18).

## Update 2026-12-24 (second)

- **Backend:** policy managers cannot search people or roles, so no approver can be chosen on the Approval Policies screen (user lookup 403; no role lookup). Needed: names-only user lookup for `fpna_policy:manage`, or a role lookup.
- **Backend / business:** a policy's maximum amount is exclusive in the server's coverage test (an amount equal to the maximum is a gap); confirm whether this is intended.
- **Backend:** carry-forward expiry not implemented; retain/surrender/reserve/lapse semantics under review; F03, F11, F17, F18 fixtures not loaded; the date-sensitive backend tests fail between 00:00 and 05:30 IST.
- **Frontend:** Maker B's edit and the Finance Head's decision in the role walkthrough were done through the API; the new-owner notification is not verified.
- **Closed:** dedicated Supervisor and Maker B reach Cedar; forecast snapshots are stable (7/7).

## Update 2026-12-24 (third)
- Approver lookup for `fpna_policy:manage` still 403; the maximum-amount boundary is still exclusive (₹10,00,000.00 not covered).
- Retain = reserve and surrender = lapse in storage; no central pool; no expiry extension action; carried-balance validity shown but no demo carry has an expiry.
- F03: consumed and committed figures of the fixture are not reflected in utilization (₹4,00,000 transferable, not ₹2,00,000).
- The approved access request granted the Marketing Head an organization-wide department grant on the demo; revoke it from Department financial access if the demo state must be restored.
- F24 automatic refresh could not be re-confirmed: the demo worker process is not running.
- F17 and F18 are not seeded. Full regression: 78 failures, identical to the upstream development branch.

## Final RC4 stabilization (2026-12-24)
Backend dependencies:
- Release-condition change does not persist (D-03).
- Forecast refresh fails (`refund_requests.settled_on` missing) and no worker runs (F24).
- F22 reversal leaves Workbook inflow +₹1,26,000.
- F03 worked example rows fall in May.
- F17 demo data for all six rules; F18 provider cases only in backend tests.
- Marketing Head's approved organization-wide grant not reflected in `scope/me`; Cedar FY2026 Marketing view empty.
- D-11 has no operation.
Frontend notes:
- pm can call the payment-rules API but its session lacks the billing-rules permission, so the screen redirects it (confirm intended).
- The Policy Administrator sees "New unused-budget policy" but cannot list them without `fpna_budget:view` (server permissions).
- A carried balance's frozen amount appears only after the `carry_expiry` automation runs; the screen treats a passed expiry date as expired before that.
- Synthetic data changed today: retain and reserve records and two carry balances on the F03 project (one extended to 2027-01-31, one expired and frozen); rejected and approved access requests; all synthetic policies retired.
