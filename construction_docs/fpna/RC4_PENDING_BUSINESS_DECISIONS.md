# RC4 pending business decisions

Prepared 23 December 2026, after RC4.3.1. It collects every unresolved question from `RC4_BUSINESS_SIGNOFF.md`, the backend defect handoff and this release. **No decision below has been made on the business's behalf.** Each entry says what the application does today, the alternatives, what is recommended and why, and whether anything is stopped waiting for the answer. Recommendations are advice, not a policy: where a question concerns approval limits, carry-forward, department authority or accounting treatment, the owner is the business.

"Blocks implementation" means the frontend or backend cannot finish the item until the answer is given. "No" means the present behaviour is safe and complete; the decision only confirms or changes it.

## Status after the corrected backend (23 December 2026, night)

- **D-02 and D-07:** the backend corrected the underlying defects (historical cutoff reproduces what that day saw; matched internal transfer pairs are left out of every consolidated total, with the legs kept for audit). F22 and F24 now pass. The remaining policy questions are the **rolling** forecast's treatment of plan dates before today (the backend notes a rolling forecast reads the rescheduled date) and whether "matched" or "approved" pairs are excluded (the backend excludes in every state). They are still the business's to confirm.
- **D-09, D-10, D-12:** the backend's `RC4_BUSINESS_POLICY_GAP_ANALYSIS.md` says it already changed limited-person budget reconciliation, widened the people lookup for access management and made an export downloadable by its creator. **The running backend did not show these changes when re-checked** (Marketing Head budget list still empty with the overview showing ₹1,20,00,000; Finance Head and Accounts Checker people lookup still 403; own export download still 403). They are therefore still open until they are live.
- The backend's analysis also states a proposed rule for each decision (for example an Accounts Supervisor role for D-06). None has been confirmed to the frontend, so none is treated as decided.

## Summary

| ID   | Decision                                                                | Area                 | Blocks implementation               |
| ---- | ----------------------------------------------------------------------- | -------------------- | ----------------------------------- |
| D-01 | Who is the Checker of the bank-match workflow                           | Approval authority   | No                                  |
| D-02 | Plan lines dated before activation                                      | Accounting           | **Yes** (backend)                   |
| D-03 | What a payment-rule milestone means                                     | Collections          | No                                  |
| D-04 | Who may assign departments, and whether a second person approves        | Department authority | No                                  |
| D-05 | Who may submit a budget or a movement                                   | Approval authority   | No                                  |
| D-06 | Who may reassign a bank match                                           | Approval authority   | **Yes** (a role)                    |
| D-07 | Whether matched internal transfers leave the organization cash register | Accounting           | **Yes** (backend)                   |
| D-08 | Whether a department-limited person may ever see forecasts              | Department authority | No                                  |
| D-09 | What a mixed-department record does for a limited person                | Department authority | No                                  |
| D-10 | Which employee data the access register shows                           | Department authority | **Yes** (backend)                   |
| D-11 | Review of custom roles before the department migration is applied       | Department authority | **Yes** (before any production use) |
| D-12 | Who may prepare an export and who may download it                       | Reporting            | No                                  |
| D-13 | Approval limits (amounts) for budgets, movements, transfers, matches    | Approval authority   | No (none exists today)              |
| D-14 | Budget carry-forward policy                                             | Budgeting            | No                                  |
| D-15 | Accounting treatment of the headline distinctions                       | Accounting           | No                                  |

## D-01 Who is the Checker of the bank-match workflow

- **Question.** The account called Accounts Checker holds the decision grant (`fpna_bank:act`) and the all-departments grant, but the approver role of the bank-match approval workflow is the Project Manager and Finance Head role. Which role should decide a bank match?
- **Today.** The Finance Head decided every match in every browser run. The backend's two notes disagree on whether the Accounts Checker is also a member of the workflow's approver role (the handoff observed the Project Manager and Finance Head role; the test-account guide lists the Accounts Checker too), and the Accounts Checker's decision was deliberately not tried on a live match, because a successful approval would have changed the match under test. The frontend shows a decision only when the server lists it for the person.
- **Alternatives.** (a) Keep: Finance Head and Project Manager decide. (b) Make the Accounts Checker the level-one approver, with the Finance Head above a threshold. (c) Both at one level.
- **Recommended.** (b) if the business wants day-to-day matching checked by accounts staff; otherwise (a). Either way keep "never the person who prepared, corrected, held or sent it", which the server enforces.
- **Financial impact.** None on amounts; changes who can clear cash against a bank row.
- **Workflow impact.** Approvals queue contents, who sees "Bank match" items, turnaround.
- **Roles affected.** Accounts Maker, Accounts Checker, Finance Head, Project Manager.
- **Blocks implementation.** No.

## D-02 Plan lines dated before activation

- **Question.** A sales plan activated in December with November receipts: should those receipts stay as overdue amounts, move to today, or should activation be refused?
- **Today.** The sales-plan (collection) forecast and the Collection matrix keep them in their own months (checked: all 24 cells equal the workbook). The FP&A "Rolling cash flow" forecast's _automatic_ refreshes still lose ₹2,36,34,337.50 for November to January of the workbook (backend defect 1, re-read on 23 December: 5 of 8 months equal).
- **Alternatives.** Keep as overdue (recommended); move to the activation date (hides that they are late); refuse activation until the plan is dated forward.
- **Recommended.** Keep as overdue: it keeps the forecast equal to the plan and shows the lateness as an exception. Whatever is chosen, it must be the same on both forecasts.
- **Financial impact.** Large: ₹2,36,34,337.50 of expected receipts for the workbook's first three months.
- **Workflow impact.** Forecast refresh, exception list, activation.
- **Roles affected.** Finance Head, Project Manager, Sales planners.
- **Blocks implementation.** **Yes, on the backend** (defect 1); the frontend shows whatever the server returns and now labels historical and rolling forecasts.

## D-03 What a payment-rule milestone means

- **Question.** A payment rule that waits for a milestone waits for one unit's stage certificate, and then releases the line for everything the rule covers (project, tower or unit). Is "one reference unit per tower" the intended meaning?
- **Today.** The rule form chooses tower, then unit, then stage, and shows names, status and dates. Confirmed from the backend code (question Q1 in the handoff).
- **Alternatives.** Keep; or add a template-item reference that spans units (backend change).
- **Recommended.** Keep unless towers complete stage by stage unit by unit; then request the spanning reference.
- **Financial impact.** Timing of demands and collections for every booking under the rule.
- **Workflow impact.** Milestone certification, demand generation.
- **Roles affected.** Sales planners, Post-sales CRM, Finance.
- **Blocks implementation.** No.

## D-04 Who may assign departments, and whether a second person approves

- **Question.** Assigning or removing a department is one grant (`fpna_setup:manage`), audited by the server, with no second approval. Is that enough?
- **Today.** The Finance Head and the Accounts Checker hold it; the Project Manager does not. Nobody can assign themselves (403). The change history names who did what.
- **Alternatives.** Keep; require a second approver for removing or adding an all-project assignment; limit the grant to one role.
- **Recommended.** Keep for project-level assignments; consider a second approver for "every project" assignments, because they widen access everywhere.
- **Financial impact.** None directly; controls who can see which department's money.
- **Workflow impact.** Onboarding, role changes, leavers.
- **Roles affected.** Finance Head, Accounts Checker, every department user.
- **Blocks implementation.** No.

## D-05 Who may submit a budget or a movement

- **Question.** A person who drafts a budget (`fpna_budget:edit`) cannot submit it unless they also hold the submit grant. The backend now has separate submit grants (`fpna_budget:submit`, `fpna_transfer:submit`). Who should hold them?
- **Today.** Marketing Head, Accounts Maker, Accounts Checker and Finance Head hold submit; Project Manager and Administrator do not (they decide).
- **Alternatives.** Keep; let only a department head submit; let nobody submit their own draft.
- **Recommended.** Keep, and keep the rule that nobody decides what they prepared.
- **Financial impact.** None directly; it sets who can put a budget forward.
- **Workflow impact.** Budget cycle length.
- **Roles affected.** Marketing Head, Accounts Maker, Finance Head.
- **Blocks implementation.** No.

## D-06 Who may reassign a bank match

- **Question.** Reassigning a draft needs `fpna_bank:assign`, which only the Administrator role holds. Which supervisor role should hold it, and who may receive a reassigned draft?
- **Today.** Administrator only. The frontend offers Reassign only to a holder; the receiving person must be able to prepare matches (server rule); a reason is mandatory; the previous owner is then refused, and anyone who touched the match can never approve it.
- **Alternatives.** Keep; give it to the Finance Head or an Accounts supervisor role; give it to the Accounts Checker.
- **Recommended.** A named accounts supervisor role. The Administrator should not be the day-to-day reassigner. Do not give it to a role that also approves, because a reassigner can never approve that match.
- **Financial impact.** None directly; it affects how fast stuck reconciliation work moves.
- **Workflow impact.** Leave cover, workload balancing.
- **Roles affected.** Accounts Maker(s), Accounts Checker, Finance Head, Administrator.
- **Blocks implementation.** **Yes, for testing and use:** with the grant held only by the Administrator, the success path could not be run in a browser by any other account.

## D-07 Whether matched internal transfers leave the organization cash register

- **Question.** The organization _forecast_ leaves a fully matched internal transfer out (both legs are the same money). The organization cash _register_ still lists both legs as ordinary operating cash. Should the register leave them out too?
- **Today.** The register lists them (re-read on 23 December: the matched legs of a fresh transfer are listed in the organization outflows as `operating`). Totals taken from the register overstate organization inflows and outflows by the transfer amount; the forecast and the Consolidated screen do not. The Cash register labels them "Internal transfer" and says the subtotal includes them (backend defect 9).
- **Alternatives.** Leave matched pairs out of the organization register (recommended, as the forecast does); keep them listed but flagged and excluded from totals.
- **Recommended.** Exclude eligible matched pairs from external inflow and outflow totals; keep the rows visible, marked, for audit.
- **Financial impact.** Overstates organization cash movement by each transfer amount (₹41,000 and ₹42,000 in the latest check, ₹1,75,000 in F22).
- **Workflow impact.** Management reporting, reconciliation of the register to the forecast.
- **Roles affected.** Finance Head, Project Manager, Administrator (organization scope).
- **Blocks implementation.** **Yes, on the backend** (defect 9).

## D-08 Whether a department-limited person may ever see forecasts

- **Question.** The server closes forecasts, bank, debt, revenue, transfers, closes and audit to a person limited to departments, whole, never filtered partway.
- **Today.** Closed. The screens are not offered; a direct link says "This screen is closed to you".
- **Alternatives.** Keep; build a department-filtered forecast (backend and design work).
- **Recommended.** Keep until a department forecast is a business need; a partial forecast is easy to misread.
- **Financial impact.** None.
- **Workflow impact.** Department heads cannot see their own cash forecast.
- **Roles affected.** Marketing Head and any department-assigned person.
- **Blocks implementation.** No.

## D-09 What a mixed-department record does for a limited person

- **Question.** A budget or plan whose lines span departments is closed whole to a limited person (the backend documents it: "split it per department if a limited person needs a share").
- **Today.** The Marketing Head sees the Marketing slice in the overview totals (₹1,20,00,000 of ₹7,80,00,000 on Cedar) but the budgets list is empty for them, because the one project budget is mixed.
- **Evidence.** `MARKETING_BUDGET_VISIBILITY_EVIDENCE.md` (identical requests; the frontend adds no filter).
- **Alternatives.** Keep and split budgets per department; or let the server show the department's lines of a mixed budget.
- **Recommended.** Split budgets per department when departments have their own heads.
- **Financial impact.** None on totals; affects who can edit which lines.
- **Workflow impact.** Budget structure and approvals per department.
- **Roles affected.** Department heads, Finance Head.
- **Blocks implementation.** No.

## D-10 Which employee data the access register shows

- **Question.** The register needs the person's name, employee code, other roles and assigned projects. The backend returns people and departments by name only.
- **Today.** The register shows name (where the role can look people up), departments, scope, last change. A role that manages access but cannot search people sees "A colleague".
- **Alternatives.** Add the data to the scope rows or a lookup by id; or accept names only.
- **Recommended.** Add the employee code and department to the people lookup for holders of `fpna_setup:manage`, and the name to each scope row.
- **Financial impact.** None.
- **Workflow impact.** Whoever administers access.
- **Roles affected.** Finance Head, Accounts Checker.
- **Blocks implementation.** **Yes, on the backend.**

## D-11 Review of custom roles before the department migration is applied

- **Question.** Migration 0130 grants the all-departments rule to roles holding a cross-department planning key. Custom roles holding only budget, movement, cash-line, insight or approval keys see nothing until departments are assigned. Rolling it back removes every all-departments grant, including any given by hand afterwards.
- **Today.** Run `scripts/report_fpna_access_impact.py` (backend) before applying on a populated database.
- **Alternatives.** Review each custom role and decide: grant all-departments, or assign departments.
- **Recommended.** Run the dry run, review every custom role with the finance owner, then apply.
- **Financial impact.** None; a wrongly handled role would see nothing (safe) or everything (unsafe).
- **Workflow impact.** Go-live.
- **Roles affected.** Every custom role with FP&A keys.
- **Blocks implementation.** **Yes, before any production use** (not for local testing).

## D-12 Who may prepare an export and who may download it

- **Question.** Preparing a report (`fpna_report:export`) and downloading the file (`planning:download`) are separate grants. The Finance Head and the Accounts Checker can prepare but not download. No department-limited role holds the export grant.
- **Today.** The Reports screen tells them the download needs the separate grant and disables the button. A file is private to its maker.
- **Alternatives.** Give the download grant to roles that may export; or let the export route imply the download of the person's own file.
- **Recommended.** Make a person's own export downloadable by them (backend) and keep other people's files closed. Decide separately whether a limited person may export their own department.
- **Financial impact.** None; it concerns data leaving the system.
- **Workflow impact.** Month-end reporting.
- **Roles affected.** Finance Head, Accounts Checker, any future limited exporter.
- **Blocks implementation.** No.

## D-13 Approval limits (amounts)

- **Question.** Should the amount decide who may approve (for example a transfer above a threshold needs the Finance Head and a second approver)?
- **Today.** None. One approval level per subject; any approver may approve any amount; the maker never decides their own. No amount limit exists in the application or the contracts.
- **Alternatives.** Keep one level; add amount bands per subject; add a second level above a threshold.
- **Recommended.** Introduce bands for fund transfers, debt events and facilities first (largest cash effect).
- **Financial impact.** Controls the largest single commitments.
- **Workflow impact.** Approval chains, queue contents.
- **Roles affected.** Finance Head, Project Manager, Administrator, makers.
- **Blocks implementation.** No (nothing is half built); a new capability, not a fix.

## D-14 Budget carry-forward policy

- **Question.** How much unused budget may carry into the next period, with what approval, and does it expire?
- **Today.** Carry-forward and redistribution are proposals that need an independent approval; the application does not cap or expire them (F04 verified).
- **Alternatives.** Cap by percentage; expire after one period; require the Finance Head above a size.
- **Recommended.** A cap and an expiry, with Finance Head approval above a size.
- **Financial impact.** Determines how much previous-period budget can be spent again.
- **Workflow impact.** Period-end routine, insights ("unused budget").
- **Roles affected.** Marketing Head, Finance Head, Project Manager.
- **Blocks implementation.** No.

## D-15 Accounting treatment of the headline distinctions

- **Question.** The application treats these as separate and the business should confirm each: a budget allocation is not cash spent; an approved commitment is not a payment; projected collections are not customer receipts; borrowing is financing, never revenue; a missing source shows "unavailable", never zero; one bank row clears one entry; an internal transfer is neither income nor expense of the organization.
- **Today.** All are enforced as stated and checked in F01 to F25. Marketing, contractor, loan and interest spend are not split in the stored cash flow forecast (shown as not available in comparisons).
- **Alternatives.** Confirm as is; or ask for the stored forecast to keep marketing and contractor spend separately.
- **Recommended.** Confirm; request the split only if forecast variance reviews need it.
- **Financial impact.** Defines what reported figures mean.
- **Workflow impact.** Reporting, audit.
- **Roles affected.** Finance Head, auditors.
- **Blocks implementation.** No.

## Sign-off

| Decision | Chosen option | Name | Role | Date |
| -------- | ------------- | ---- | ---- | ---- |
|          |               |      |      |      |
