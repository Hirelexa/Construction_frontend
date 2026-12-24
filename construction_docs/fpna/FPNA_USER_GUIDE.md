# FP&A user guide (RC4, RC4.1 and RC4.2)

> This guide predates RC4.3.1 and the regrouped navigation; see `RC4_BUSINESS_UAT_WALKTHROUGH.md` and `screens/` for current screens, groups and access.

Local synthetic environment only. UI: http://127.0.0.1:5173/crm/finance/fpna (use `127.0.0.1`, not `localhost`). API: http://127.0.0.1:8099. Contract RC4 sha256 `9113bc79f4a1c24958cb774765e0a15f00769b66ce4320430ce64774b081132e`; RC4.1 sha256 `67440c1a7c32888d80dd35c3ac5500b12c75f2be265b4a41e020bae0bf912954`.

## Signing in (synthetic accounts)

| Account                                                         | Role            | Use it to                                                                                                                                        |
| --------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| admin@synthetic.test                                            | Administrator   | prepare and submit (maker); sees every screen, including the organization view and setup                                                         |
| project.manager@synthetic.test                                  | Project manager | decide (checker): approve, return, reject, activate, reopen                                                                                      |
| accounts.maker@synthetic.test / accounts.checker@synthetic.test | Accounts        | prepare budgets, movements, matches; read-only on decisions                                                                                      |
| viewer@synthetic.test                                           | Viewer          | sees FP&A only for departments assigned to them (default-deny since RC4.3.1); with none assigned, a single "No department is assigned" message                                                                                       |
| marketing.head@synthetic.test                                   | Marketing Head  | drafts budgets (`fpna_budget:edit`) and proposes movements; cannot submit, approve or run forecasts; may record marketing spend                  |
| finance.head@synthetic.test                                     | Finance Head    | decides budgets, movements, bank matches, draws and closes (`act` grants), requests reopening and exports; cannot draft, record or run forecasts |
| sales.exec@synthetic.test                                       | Sales executive | no FP&A access (every FP&A screen says so)                                                                                                       |

Passwords are **not** written in any document. They are in the local file the local credentials file on the machine that runs the test server (owner-only). Sign in once and stay signed in: logins are throttled (5 a minute, 40 a day per account). Pick the project **Cedar (synthetic)** in the header and fiscal year **2026** (April 2026 to March 2027) on the page. A person who submitted a record can never approve it: use two accounts.

## How the module fits together

Financial planning sits inside **Finance & Collections**. Budgets are prepared by a maker and decided by a checker; money moves only through the ERP's own records (payments, bills, bank clearing). FP&A reads those records, shows budget against actual use, forecasts cash, and proposes — never silently performs — changes. Figures that cannot be known (for example recognized revenue, or procurement) are shown as unavailable, not zero.

One screen per section below, in the order of the menu. Screenshots were taken from the local test server with synthetic data.

## S01 · CFO overview

![CFO overview](screenshots/screen-overview.png)

|                  |                                                                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Overview                                                                                          |
| Screen           | CFO overview                                                                                                                     |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/overview                                                                                  |
| Menu             | Sidebar: Finance & Collections › FP&A › FP&A Overview; or top tab Finance › FP&A; then section tabs **Overview › CFO overview**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_dashboard:view)                                                    |

**Purpose.** One-page view of the project's financial position for the chosen fiscal year: approved budget, consumed, open commitments, collections, financing received, actual outflow and cleared bank balance, plus a monthly cash chart and the sources the figures rest on.

**Fields and validations.** Fiscal year (header selector). Scope (This project / Organization, only for people with the organization grant). Exact / Lakh-crore display toggle.

**Actions.** Switch year and scope; switch number display; open a card (Budgets, Utilisation, Cash, Insights) when the role may open its screen; "See financial insights".

**Related modules.** Budgets, Utilisation, Cash inflows/outflows, Forecast, AI insights, Finance > Customer payments.

**Workflow and automation.** Read only. Recalculated on every load from the ERP records; no background job.

**Approval flow.** None.

**Sample test data.** Project Cedar (synthetic), fiscal year 2026.

**Expected result.** Approved budget ₹7,80,00,000; Consumed, Collections and Financing received shown in Indian format; "Recognized revenue" shows "—" with the reason "No accounting source supplies it" (never ₹0); an amber banner lists sources that are partial or unavailable (procurement, supplier payment schedules, vendor invoices, recognized revenue).

**Known limitations.** Recognized revenue is always unavailable (no accounting source). Organization scope needs the fpna_access:organization grant.

## S02 · Annual planner

![Annual planner](screenshots/screen-budgets.png)

|                  |                                                                                                                             |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Budgets                                                                                      |
| Screen           | Annual planner                                                                                                              |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/budgets                                                                              |
| Menu             | Sidebar: Finance & Collections › FP&A › Budgets; or top tab Finance › FP&A; then section tabs **Budgets › Annual planner**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_budget:view)                                                  |

**Purpose.** List of annual budgets for the year and the place to open one, read its lines and decide on it (submit, return, approve, reject, activate, cancel). A draft is shown as a proposal, not spending authority.

**Fields and validations.** Fiscal year; status filter. Decision dialog: reason (3 to 1000 characters, required).

**Actions.** Open a budget; New budget (opens the Twelve-month grid); Submit / Return / Approve / Reject / Activate / Cancel according to role and status; open version history.

**Related modules.** Twelve-month grid, Revision history, Financial approvals, Utilisation.

**Workflow and automation.** Submit creates an approval task for the checker. Approve and Activate are separate steps. Activating makes the budget the year's spending authority.

**Approval flow.** Maker (fpna_budget:edit) prepares and submits; checker (fpna_budget:act) approves and activates. The submitter can never approve their own budget (403). One budget in progress per project per fiscal year.

**Sample test data.** "Synthetic annual budget" FY2026 (active, ₹7,80,00,000); "Marketing FY2027 (business walkthrough)" FY2027 (active, ₹1,20,00,000).

**Expected result.** Status badges and the allowed actions follow the server; a stale version shows "changed on the server" instead of overwriting.

**Known limitations.** Budgets are per project. Organization-wide budgets are not supported.

## S03 · Department allocations

![Department allocations](screenshots/screen-departments.png)

|                  |                                                                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Budgets                                                                                              |
| Screen           | Department allocations                                                                                                              |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/departments                                                                                  |
| Menu             | Sidebar: Finance & Collections › FP&A › Budgets; or top tab Finance › FP&A; then section tabs **Budgets › Department allocations**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_budget:view)                                                          |

**Purpose.** Department-wise view of the annual authority: how much each department was allocated, consumed and has left.

**Fields and validations.** Fiscal year; scope.

**Actions.** Read and drill into utilisation for a department.

**Related modules.** Budget utilisation, Project allocations.

**Workflow and automation.** Read only.

**Approval flow.** None.

**Sample test data.** Marketing, Construction and Sales departments (FY2026).

**Expected result.** One row per department with allocation, consumed and available in Indian format.

**Known limitations.** Totals are sums of what the server returns; authority is never pooled between projects.

## S04 · Project allocations

![Project allocations](screenshots/screen-projects.png)

|                  |                                                                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Budgets                                                                                           |
| Screen           | Project allocations                                                                                                              |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/projects                                                                                  |
| Menu             | Sidebar: Finance & Collections › FP&A › Budgets; or top tab Finance › FP&A; then section tabs **Budgets › Project allocations**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_budget:view)                                                       |

**Purpose.** Project-wise view of the annual authority (for organization scope, one row per authorized project).

**Fields and validations.** Fiscal year; scope.

**Actions.** Read; drill into utilisation.

**Related modules.** Department allocations, Consolidated forecast.

**Workflow and automation.** Read only.

**Approval flow.** None.

**Sample test data.** Cedar (synthetic); Isolation test (synthetic) in organization scope.

**Expected result.** One row per project with allocation and consumed.

**Known limitations.** Organization scope needs the organization grant.

## S05 · Twelve-month grid

![Twelve-month grid](screenshots/screen-monthly.png)

|                  |                                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Module           | Finance & Collections › FP&A › Budgets                                                                                         |
| Screen           | Twelve-month grid                                                                                                              |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/monthly                                                                                 |
| Menu             | Sidebar: Finance & Collections › FP&A › Budgets; or top tab Finance › FP&A; then section tabs **Budgets › Twelve-month grid**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_budget:view)                                                     |

**Purpose.** Create or revise an annual budget as twelve monthly amounts per line (department, cost centre, category, optional campaign). Shows exactly what will be stored before anything is saved.

**Fields and validations.** Budget name (required); Owner (required, person lookup); Month-end policy (approval, lapse, reserve, carry next). Per line: Department, Cost centre, Category (required), Campaign (optional); Distribution (equal, manual, percentage, seasonal, sales, milestone, history, recommendation); Annual amount (₹, two decimals); twelve month amounts or weights. Validations: amounts zero or more with at most two decimals; weights must total exactly 1; the months must add up to the annual amount; one line per department/cost centre/category/campaign.

**Actions.** Add / remove a line; Preview on the server (the server normalizes and returns a digest valid 15 minutes); Save as draft (saves exactly the previewed version); "Use that budget's recorded spending pattern" (history); choose a server snapshot (seasonal, sales, history); Back to budgets.

**Related modules.** Annual planner, Budget utilisation, Sales plans and Marketing plans (as allocation bases).

**Workflow and automation.** Preview then save is enforced: changing anything after preview disables Save until previewed again (stale preview is rejected by the server with no write).

**Approval flow.** Saved as a draft; submit and approve on the Annual planner.

**Sample test data.** Name "Marketing FY2027 (business walkthrough)", department Marketing (synthetic), cost centre SYN-CC, category SYN-CAT, equal, ₹12,00,000 annual.

**Expected result.** Twelve months of ₹1,00,000; ₹100 equal gives eleven ₹8.33 and a final ₹8.37; weights totalling anything but 1 are refused with a message.

**Known limitations.** Milestone allocation: the server returns no milestone snapshot, so none can be chosen. The AI-recommendation basis is a reviewed insight and is not verified by the server.

## S06 · Budget utilisation

![Budget utilisation](screenshots/screen-utilization.png)

|                  |                                                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Budgets                                                                                          |
| Screen           | Budget utilisation                                                                                                              |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/utilization                                                                              |
| Menu             | Sidebar: Finance & Collections › FP&A › Budgets; or top tab Finance › FP&A; then section tabs **Budgets › Budget utilisation**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_budget:view)                                                      |

**Purpose.** Budget against actual use per line and month: baseline, approved movements, revised authority, consumed, open commitments, cleared cash, available and transferable.

**Fields and validations.** Date range (From / To, both inclusive); Department, Cost centre, Category, Campaign filters.

**Actions.** Filter; expand a row for its source records; open a source.

**Related modules.** Carry-forward, Transfers, Cash outflows, Source mappings.

**Workflow and automation.** Read only. Spend appears only for records mapped to a budget line (Financial sources).

**Approval flow.** None.

**Sample test data.** FY2026 Construction January 2027: revised ₹50,00,000, consumed ₹7,00,000, open commitments ₹10,90,000.

**Expected result.** Consumed = cleared cash + unpaid in consumed; Available = revised − consumed − open commitments; an overrun is shown in words with its month and a minus sign.

**Known limitations.** Records with no source mapping are left out of utilisation (and counted as unmapped by the server).

## S07 · Carry-forward and redistribution

![Carry-forward and redistribution](screenshots/screen-carry.png)

|                  |                                                                                                                                               |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Budgets                                                                                                        |
| Screen           | Carry-forward and redistribution                                                                                                              |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/carry                                                                                                  |
| Menu             | Sidebar: Finance & Collections › FP&A › Budgets; or top tab Finance › FP&A; then section tabs **Budgets › Carry-forward and redistribution**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_transfer:view)                                                                  |

**Purpose.** Propose and decide on moving unused budget between months: carry to next month, spread over remaining months, defer to a chosen month, reserve or lapse.

**Fields and validations.** Kind; source line and month; amount (₹); destination month(s); reason (3 to 1000 characters). The screen shows the signed legs and that reserve and authority change add up.

**Actions.** Preview, Create proposal, Submit, Approve, Return, Reject, Cancel.

**Related modules.** Utilisation, Financial approvals, AI insights (proposals can start from an insight).

**Workflow and automation.** Preview returns a digest; creating with a stale digest is refused. Legs apply atomically only at final approval. Pending movements reserve the budget so the same amount cannot be allocated twice.

**Approval flow.** Maker (fpna_transfer:create) proposes; checker (fpna_transfer:act) decides; never the submitter. Approving again is refused (409).

**Sample test data.** Marketing Dec 2026 → Jan 2027, ₹4,00,000.

**Expected result.** Revised December ₹6,00,000, January ₹14,00,000; baselines unchanged ₹10,00,000; one movement only.

**Known limitations.** Carry past the end of the fiscal year is refused (no silent next-year movement).

## S08 · Transfers and supplements

![Transfers and supplements](screenshots/screen-transfers.png)

|                  |                                                                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Budgets                                                                                                 |
| Screen           | Transfers and supplements                                                                                                              |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/transfers                                                                                       |
| Menu             | Sidebar: Finance & Collections › FP&A › Budgets; or top tab Finance › FP&A; then section tabs **Budgets › Transfers and supplements**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_transfer:view)                                                           |

**Purpose.** Move budget between departments or lines in the same project (net zero) and request supplements (additional authority).

**Fields and validations.** Kind (transfer, supplement); source and destination lines/months; amounts; reason.

**Actions.** Preview, Create, Submit, Approve, Return, Reject, Cancel.

**Related modules.** Carry-forward, Utilisation, Approvals.

**Workflow and automation.** As Carry-forward. Both sides must be authorized; legs must net to zero; only an approved supplement or lapse changes the annual authority.

**Approval flow.** As Carry-forward.

**Sample test data.** ₹1,50,000 to Construction and ₹50,000 to Sales from Marketing in June (FY2030 test budget).

**Expected result.** Net zero; a change after preview is refused as a stale preview with nothing written; unbalanced legs are refused.

**Known limitations.** Transfers are within one project (no inter-project or intercompany transfer).

## S09 · Revision history

![Revision history](screenshots/screen-revisions.png)

|                  |                                                                                                                               |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Budgets                                                                                        |
| Screen           | Revision history                                                                                                              |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/revisions                                                                              |
| Menu             | Sidebar: Finance & Collections › FP&A › Budgets; or top tab Finance › FP&A; then section tabs **Budgets › Revision history**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_budget:view)                                                    |

**Purpose.** History of a budget: every version, the audit trail, and a line-by-line comparison of two versions.

**Fields and validations.** Budget; two versions to compare.

**Actions.** Open a version; compare; open the audit entries.

**Related modules.** Annual planner, Audit and reports.

**Workflow and automation.** Read only; approved versions are preserved.

**Approval flow.** A revision is a new draft that goes through the normal approval.

**Sample test data.** "ACC FY2030" with revision r2.

**Expected result.** Differences listed per line and month; original approved version unchanged.

**Known limitations.** A revision starts from the latest version only.

## S10 · Revenue planning

![Revenue planning](screenshots/screen-revenue.png)

|                  |                                                                                                                                               |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Cash & treasury                                                                                                |
| Screen           | Revenue planning                                                                                                                              |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/revenue                                                                                                |
| Menu             | Sidebar: Finance & Collections › FP&A › Cash & Treasury; or top tab Finance › FP&A; then section tabs **Cash & treasury › Revenue planning**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_revenue:view)                                                                   |

**Purpose.** Annual revenue plan against bookings, billed, planned and received amounts. Recognized revenue is shown only when an accounting source supplies it.

**Fields and validations.** Fiscal year; scope. New plan: name, twelve monthly amounts, reason, source (sales plan).

**Actions.** Create a revenue plan, Submit, Approve, Return, Reject (maker-checker).

**Related modules.** Sales planning, Customer payments, Overview.

**Workflow and automation.** Plans go through approval; measures are shown separately and never filled with each other.

**Approval flow.** fpna_revenue:edit prepares; fpna_revenue:act decides.

**Sample test data.** "Synthetic revenue plan" FY2026.

**Expected result.** Recognized revenue "—" with reason; loans are not revenue.

**Known limitations.** No accounting source exists, so recognized revenue is always unavailable.

## S11 · Cash inflows

![Cash inflows](screenshots/screen-inflows.png)

|                  |                                                                                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Cash & treasury                                                                                            |
| Screen           | Cash inflows                                                                                                                              |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/inflows                                                                                            |
| Menu             | Sidebar: Finance & Collections › FP&A › Cash & Treasury; or top tab Finance › FP&A; then section tabs **Cash & treasury › Cash inflows**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_cash:view)                                                                  |

**Purpose.** Register of expected and actual customer and other receipts with stage (planned, committed, invoiced, recorded, cleared, reversed), headed by "How collections are calculated": bank-cleared collections, projected collections from the latest forecast, outstanding receivables by booking (with each booking's payment schedule by stage: booking, agreement, construction-linked), and the sales plan's planned receipts by month and stage with the payment plan's stages and triggers. Every amount opens the records behind it.

**Fields and validations.** Date range (inclusive); Class; Stage; Department, Cost centre, Category, Campaign; Source module.

**Actions.** Filter; open an entry and its source record; Load more; open a booking to see its schedule (contract value, demanded, cleared, outstanding, still to come, each stage with due date and whether a demand was raised); choose a sales plan and a month to see the sales lines (tower, units, area, rate) behind the planned receipts; choose "Collected through" a month to total the planned receipts.

**Related modules.** Bank reconciliation, Customer payments, Sales planning (plans), Milestones › Billing (eligible and previously billed demand), Forecast.

**Workflow and automation.** Read only. A bank match moves an entry to cleared.

**Approval flow.** None.

**Sample test data.** Invoice INV/2026-27/0008 unpaid balance ₹17,50,000.

**Expected result.** Amounts in Indian format; remaining shown per entry.

**Known limitations.** Entries come from ERP sources; nothing is entered here. The server does not supply a construction-progress percentage or a cumulative collection-eligibility figure, so none is shown or estimated. Planned receipts come from the server's own plan preview.

## S12 · Cash outflows

![Cash outflows](screenshots/screen-outflows.png)

|                  |                                                                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Module           | Finance & Collections › FP&A › Cash & treasury                                                                                             |
| Screen           | Cash outflows                                                                                                                              |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/outflows                                                                                            |
| Menu             | Sidebar: Finance & Collections › FP&A › Cash & Treasury; or top tab Finance › FP&A; then section tabs **Cash & treasury › Cash outflows**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_cash:view)                                                                   |

**Purpose.** Register of expected and actual payments (contractor bills, payroll, marketing, expenses, loan interest) with stage.

**Fields and validations.** As Cash inflows.

**Actions.** Filter; open an entry and its source; Load more.

**Related modules.** Utilisation, Bank reconciliation, Forecast.

**Workflow and automation.** Read only.

**Approval flow.** None.

**Sample test data.** SYN-RA-2 certified by site records ₹6,50,000 (committed).

**Expected result.** Claimed and certified contractor bills appear as commitments; approved ones as invoiced; paid ones as cleared.

**Known limitations.** Procurement and supplier invoices are unavailable (no source in this ERP).

## S13 · Company facilities

![Company facilities](screenshots/screen-facilities.png)

|                  |                                                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Cash & treasury                                                                                                  |
| Screen           | Company facilities                                                                                                                              |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/facilities                                                                                               |
| Menu             | Sidebar: Finance & Collections › FP&A › Cash & Treasury; or top tab Finance › FP&A; then section tabs **Cash & treasury › Company facilities**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_debt:view)                                                                        |

**Purpose.** Company borrowing: sanction, terms, draws, repayments, fees, evidence and approval. Company debt is kept separate from customer loans.

**Fields and validations.** New facility: Lender (lookup), Sanction reference, Purpose, Sanctioned amount (₹), Annual rate (%, 0 to 100), Term (months, includes moratorium), Moratorium (months, shorter than the term), First due date, Schedule method (EMI, equal principal, bullet, custom), Interest in moratorium (pay / capitalize), Fees. Custom: instalment rows (due date, principal, interest, fees, capitalized interest; opening, closing and total are worked out). Events: kind, date, principal, interest, fees, bank reference, evidence file (PDF/PNG/JPEG), reason.

**Actions.** New facility; Check custom schedule on the server; Save as draft; Submit / Approve / Activate; record a draw, repayment, prepayment, fee or reversal; upload evidence.

**Related modules.** Debt schedule, Lenders, Bank reconciliation, Forecast, Customer payments (customer loans are separate).

**Workflow and automation.** A custom schedule must pass the server check before saving. Evidence must pass the file scan before an event can use it. Recording evidence never moves money; cash moves only when the bank clears it.

**Approval flow.** Maker (fpna_debt:create / record) prepares; checker (fpna_debt:act) approves and activates; event approval likewise; never the submitter.

**Sample test data.** SYN-FAC-001 (₹5 crore sanctioned, ₹2 crore drawn); a custom-schedule facility ACC-CUSTOM-… (₹6 lakh, 3 instalments).

**Expected result.** Contractual basis for a custom schedule; a draw above the sanction is refused (409).

**Known limitations.** Evidence must pass the server's file scan before an event can use it (it passes within a minute on the test server); until then the event is refused with that message.

## S14 · Debt schedule

![Debt schedule](screenshots/screen-schedules.png)

|                  |                                                                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Module           | Finance & Collections › FP&A › Cash & treasury                                                                                             |
| Screen           | Debt schedule                                                                                                                              |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/schedules                                                                                           |
| Menu             | Sidebar: Finance & Collections › FP&A › Cash & Treasury; or top tab Finance › FP&A; then section tabs **Cash & treasury › Debt schedule**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_debt:view)                                                                   |

**Purpose.** Repayment schedule on record for a facility and a simulator for instalments, moratorium, partial draws and custom rows. A simulation is labelled indicative and saves nothing.

**Fields and validations.** Facility; Amount, Annual rate (%), Term, Moratorium, First due, Method, Moratorium interest, Fees, partial draws (amount, date), custom rows.

**Actions.** Calculate on the server; add / remove draws and custom rows.

**Related modules.** Company facilities.

**Workflow and automation.** Calculated by the backend simulation service; indicative vs contractual vs actual basis is always shown.

**Approval flow.** None (nothing is saved).

**Sample test data.** ₹1,20,000, 12 instalments, 0% rate.

**Expected result.** ₹10,000 monthly, final principal zero; with 12% and a 3-month capitalized moratorium the capitalized interest is shown separately; a draw after the first due date is refused with the server's message.

**Known limitations.** Broken-period conventions are the lender's; the server refuses rather than invent one.

## S15 · Bank reconciliation

![Bank reconciliation](screenshots/screen-matching.png)

|                  |                                                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Module           | Finance & Collections › FP&A › Cash & treasury                                                                                                   |
| Screen           | Bank reconciliation                                                                                                                              |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/matching                                                                                                  |
| Menu             | Sidebar: Finance & Collections › FP&A › Cash & Treasury; or top tab Finance › FP&A; then section tabs **Cash & treasury › Bank reconciliation**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_bank:view)                                                                         |

**Purpose.** Match bank statement rows to ERP records (split matches allowed) so cash is cleared exactly once; reverse a match with a reviewed compensating entry.

**Fields and validations.** Bank account (chosen automatically when there is only one); From / To (inclusive); per match: amount against each record, reason (3 to 1000 characters).

**Actions.** Choose a bank row; enter amounts against records; Propose match; Submit; Approve / Return / Reject; Reverse.

**Related modules.** Cash inflows/outflows, Month close, legacy Reconciliation (statement import).

**Workflow and automation.** Version of each record is read at the moment of proposing. An approved match clears the record and writes the legacy reconciliation entry. Replaying a decision is refused.

**Approval flow.** fpna_bank:match proposes; fpna_bank:act decides; never the proposer.

**Sample test data.** Bank row ₹3,00,000 → ₹2,00,000 + ₹1,00,000.

**Expected result.** Unmatched becomes ₹0; the reversal restores ₹3,00,000 with audit entries.

**Known limitations.** Statements arrive through the existing reconciliation import.

## S16 · Budget reconciliation

![Budget reconciliation](screenshots/screen-reconciliation.png)

|                  |                                                                                                                                               |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Controls                                                                                                       |
| Screen           | Budget reconciliation                                                                                                                         |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/reconciliation                                                                                         |
| Menu             | Sidebar: Finance & Collections › FP&A › Close & Approvals; or top tab Finance › FP&A; then section tabs **Controls › Budget reconciliation**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_reconcile:view)                                                                 |

**Purpose.** Budget-side checks that feed month close: budget against use, and open exceptions.

**Fields and validations.** Fiscal year.

**Actions.** Read checks; open, assign, resolve or reopen an exception with a reason.

**Related modules.** Month close, Utilisation.

**Workflow and automation.** Exceptions that block close are flagged "Blocks close".

**Approval flow.** Resolution by fpna_reconcile:resolve.

**Sample test data.** December 2026 bank exception (difference ₹3,50,000).

**Expected result.** Each check shows expected, observed, variance and an explanation.

**Known limitations.** None beyond the sources' completeness.

## S17 · Rolling cash flow

![Rolling cash flow](screenshots/screen-forecast.png)

|                  |                                                                                                                                               |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Forecasts                                                                                                      |
| Screen           | Rolling cash flow                                                                                                                             |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/forecast                                                                                               |
| Menu             | Sidebar: Finance & Collections › FP&A › Forecasts & Insights; or top tab Finance › FP&A; then section tabs **Forecasts › Rolling cash flow**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_forecast:view)                                                                  |

**Purpose.** Rolling cash forecast: opening, collections, other receipts, financing, operating and investing outflows, principal, interest, fees, closing, restricted, available and gap to reserve, by month, week or day.

**Fields and validations.** Horizon and grain (12 months by month, 13 weeks, 30 days); Start; Reserve (₹); Opening source (bank account, required); Include new funding.

**Actions.** Run forecast (a background job is started and followed); view the latest result.

**Related modules.** Scenarios, Consolidated forecast, AI insights, Bank reconciliation.

**Workflow and automation.** A run is a job processed by a worker; the screen follows it with backoff and says honestly when it is still waiting. A freshness bar shows when the forecast was calculated, when its sources were read, whether a source has changed since ("Recalculation pending"), a run in progress, failed or waiting for a worker, and what is missing. The server also calculates forecasts on its own after changes; the screen shows the newest one whenever it reads again (on return to the tab or after a save here).

**Approval flow.** None (analysis only; changes no budget, loan or payment).

**Sample test data.** 12 months from December 2026, reserve ₹10,00,000, opening source "Collections".

**Expected result.** Opening of each period equals the previous closing; closing = opening + all inflows − all outflows and debt service; a missing opening or source makes the forecast incomplete with no balances (shown "—", never ₹0).

**Known limitations.** The list the server returns is oldest first although the contract says newest first, so the screen sorts by calculation time itself. "Operations only" leaves out new borrowing; its debt service differs from the with-funding run (reported to the backend).

## S17b · Consolidated forecast

![Consolidated forecast](screenshots/screen-consolidated.png)

|                  |                                                                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Forecasts                                                                                                          |
| Screen           | Consolidated forecast                                                                                                                             |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/consolidated                                                                                               |
| Menu             | Sidebar: Finance & Collections › FP&A › Forecasts & Insights; or top tab Finance › FP&A; then section tabs **Forecasts › Consolidated forecast**. |
| Applicable roles | Administrator, Project manager (grant: fpna_access:organization + fpna_forecast:view, fpna_cash:view)                                             |

**Purpose.** Organization-level forecast across all authorized projects: project-wise cash in and out, department budget use, funding gaps, with-funding versus operations-only comparison, project drill-down and source completeness.

**Fields and validations.** Reserve (₹); Opening source. Needs the organization grant plus forecast and cash view.

**Actions.** Run both forecasts; select a project row to see its months.

**Related modules.** Rolling cash flow, Project allocations.

**Workflow and automation.** Runs two jobs (with and without new funding). Totals are the server's; internal transfers are eliminated by the server; the screen never adds projects to make a total and shows the difference.

**Approval flow.** None.

**Sample test data.** Cedar + Isolation test (opening ₹25,00,000 + ₹10,00,000).

**Expected result.** Complete forecast with both projects listed; any authorized project the forecast left out is named in a warning; nulls shown as "—".

**Known limitations.** Internal-transfer elimination could not be exercised (no inter-project transfer can be created).

## S18 · Scenarios

![Scenarios](screenshots/screen-scenarios.png)

|                  |                                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Forecasts                                                                                              |
| Screen           | Scenarios                                                                                                                             |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/scenarios                                                                                      |
| Menu             | Sidebar: Finance & Collections › FP&A › Forecasts & Insights; or top tab Finance › FP&A; then section tabs **Forecasts › Scenarios**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_forecast:view)                                                          |

**Purpose.** What-if forecasts built on a base forecast: collection delay, payable delay, sales and cost factors, hypothetical draws. Alternatives never change actuals or the base.

**Fields and validations.** Name; Base forecast; Collection delay (days, ≥ 0); Payable delay (days, ≥ 0); Sales factor and Cost factor (plain decimals, 1.00 = unchanged); Include financing; hypothetical draws (amount, date).

**Actions.** New scenario; Run; compare two forecasts by month.

**Related modules.** Rolling cash flow.

**Workflow and automation.** Scenario run is a forecast job with the scenario attached.

**Approval flow.** None.

**Sample test data.** "Collections delayed 45 days".

**Expected result.** Receipts shift later by 45 days; total receipts unchanged; base forecast unchanged.

**Known limitations.** Hypothetical draws are not recorded anywhere.

## S19 · AI insights

![AI insights](screenshots/screen-insights.png)

|                  |                                                                                                                                         |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Forecasts                                                                                                |
| Screen           | AI insights                                                                                                                             |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/insights                                                                                         |
| Menu             | Sidebar: Finance & Collections › FP&A › Forecasts & Insights; or top tab Finance › FP&A; then section tabs **Forecasts › AI insights**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_insight:view)                                                             |

**Purpose.** Rule-based financial insights (collection risk, underspend, shortage…) with evidence, assumptions and limits. They are advice for a person; nothing is posted until a human approves through the normal workflow.

**Fields and validations.** Forecast and month to analyse. Review dialog: reason (required).

**Actions.** Analyse; Mark reviewed; Dismiss; Create a budget proposal (opens a preview of the suggested movement).

**Related modules.** Carry-forward, Transfers, Financial approvals.

**Workflow and automation.** Analysis runs on request. A proposal is only a preview until saved and then follows maker-checker; an expired suggestion cannot be converted; confidence is never invented (shown "not stated").

**Approval flow.** fpna_insight:review reviews; the resulting movement needs fpna_transfer approval.

**Sample test data.** "Overdue demands are a large share of what is owed".

**Expected result.** Each insight cites sources and as-of dates, labelled "Calculated by rules"; evidence amounts in Indian format.

**Known limitations.** No model provider is configured: insights are rules only.

## S20 · Financial approvals

![Financial approvals](screenshots/screen-approvals.png)

|                  |                                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Controls                                                                                                     |
| Screen           | Financial approvals                                                                                                                         |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/approvals                                                                                            |
| Menu             | Sidebar: Finance & Collections › FP&A › Close & Approvals; or top tab Finance › FP&A; then section tabs **Controls › Financial approvals**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_approval:view)                                                                |

**Purpose.** Queue of financial decisions (budgets, movements, matches, facilities, closes) with level, status, assignee and due date. Opens the decision on the subject itself.

**Fields and validations.** "Only items assigned to me" (on by default); Status (opens on Pending).

**Actions.** Open an item; approve, return or reject with a reason; open the subject; Load more.

**Related modules.** Every maker-checker screen; Action Center.

**Workflow and automation.** Reading a notification never decides anything. A decision sends the subject version and the approval id.

**Approval flow.** Server checks the transition, the assigned level and no self-approval. The queue opens on Pending.

**Sample test data.** Pending: the seeded carry-forward movement (decide as project.manager).

**Expected result.** One final decision with preserved reasons.

**Known limitations.** The queue does not show the engine's assigned person (not exposed by the contract).

## S21 · Month close

![Month close](screenshots/screen-close.png)

|                  |                                                                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Controls                                                                                             |
| Screen           | Month close                                                                                                                         |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/close                                                                                        |
| Menu             | Sidebar: Finance & Collections › FP&A › Close & Approvals; or top tab Finance › FP&A; then section tabs **Controls › Month close**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_close:view)                                                           |

**Purpose.** Month-end close: prepare a month, see blockers and checks, submit, approve, and (with an independent approval) reopen. A closed month locks legacy financial changes.

**Fields and validations.** Month; Reason or note (3 to 1000 characters).

**Actions.** Prepare close; Submit; Approve; Return; Reject; Request reopening; open each blocker's fix link.

**Related modules.** Bank reconciliation, Budget reconciliation, Customer payments, Expenses.

**Workflow and automation.** A blocker (open exception, unmatched bank rows, missing feed) prevents closing. Once closed, a change dated in the month is refused (409 locked_period). Reopening needs an independent approval; the original snapshot is kept.

**Approval flow.** fpna_close:prepare prepares; fpna_close:act decides; fpna_close:reopen requests reopening; the requester cannot approve their own reopening.

**Sample test data.** December 2026 (2 blockers); October 2026 (no blockers).

**Expected result.** Premature close refused; clean month closes; edit in the month refused; reopening returns the month to draft.

**Known limitations.** The month must have an opening balance feed.

## S22 · Audit and reports

![Audit and reports](screenshots/screen-reports.png)

|                  |                                                                                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Controls                                                                                                   |
| Screen           | Audit and reports                                                                                                                         |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/reports                                                                                            |
| Menu             | Sidebar: Finance & Collections › FP&A › Close & Approvals; or top tab Finance › FP&A; then section tabs **Controls › Audit and reports**. |
| Applicable roles | Administrator, Project manager, Viewer (grant: fpna_audit:view, fpna_report:export)                                                       |

**Purpose.** Prepare exports (budget, revenue, cash, loan, forecast, reconciliation, audit) and browse the audit trail.

**Fields and validations.** Report; Scope; From / To (inclusive); Format (CSV or Excel); Actor filter for the audit trail.

**Actions.** Prepare report; Download (until it expires); filter audit; open a record's history.

**Related modules.** All FP&A screens.

**Workflow and automation.** Exports are files prepared by the server, private and time-limited (24 hours); text that could act as a formula is neutralized with a leading apostrophe.

**Approval flow.** fpna_report:export prepares; audit needs fpna_audit:view.

**Sample test data.** Audit CSV for December 2026.

**Expected result.** Only authorized data; correct period; download denied to another role and after expiry.

**Known limitations.** Payroll exports are aggregate only.

## S24 · Lenders

![Lenders](screenshots/screen-lenders.png)

|                  |                                                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Controls                                                                                         |
| Screen           | Lenders                                                                                                                         |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/lenders                                                                                  |
| Menu             | Sidebar: Finance & Collections › FP&A › Close & Approvals; or top tab Finance › FP&A; then section tabs **Controls › Lenders**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_setup:view)                                                       |

**Purpose.** Lender master (RC4.1): the banks and institutions company facilities are borrowed from.

**Fields and validations.** Lender name (2 to 200 characters, unique case-insensitively); Show: All / Active / Inactive.

**Actions.** New lender; Edit (rename); Activate / Deactivate.

**Related modules.** Company facilities.

**Workflow and automation.** Edits send the version being changed; a stale version is refused. A lender with facilities in progress cannot be deactivated (409).

**Approval flow.** No approval; fpna_setup:manage required.

**Sample test data.** Synthetic State Bank.

**Expected result.** Duplicate name refused; short name refused; viewers see the list without buttons.

**Known limitations.** Existing roles are not granted fpna_setup automatically.

## S25 · Financial sources

![Financial sources](screenshots/screen-sources.png)

|                  |                                                                                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Module           | Finance & Collections › FP&A › Controls                                                                                                   |
| Screen           | Financial sources                                                                                                                         |
| URL              | http://127.0.0.1:5173/crm/finance/fpna/sources                                                                                            |
| Menu             | Sidebar: Finance & Collections › FP&A › Close & Approvals; or top tab Finance › FP&A; then section tabs **Controls › Financial sources**. |
| Applicable roles | Administrator, Project manager, Accounts, Viewer (grant: fpna_setup:view)                                                                 |

**Purpose.** Financial source completeness (RC4.1) and which department, cost centre, category and campaign each source module feeds.

**Fields and validations.** Mapping: Source module (expense, marketing spend, contractor, labour cost, payroll, refund request, loan interest), Department, Cost centre, Category (required), Campaign (optional).

**Actions.** New mapping; Edit; Remove (sends the version being removed).

**Related modules.** Budget utilisation, Overview, Forecast.

**Workflow and automation.** Records of an unmapped module are left out of budget use. One mapping per module.

**Approval flow.** No approval; fpna_setup:manage required.

**Sample test data.** 9 sources with status, record counts and dependencies.

**Expected result.** Unavailable sources list exactly what is missing (entities, APIs, workflow, recommendation).

**Known limitations.** Listing mappings returns an HTTP 500 on the current test server (backend defect), so the table cannot be shown there.

## S26 · Fund transfers (RC4.2)

**Where:** Finance & Collections, FP&A, Cash & treasury, Fund transfers (`/crm/finance/fpna/fund-transfers`).

**What it is for:** moving money between two projects of the same organization. It records and controls the movement; it never sends a bank instruction.

**Fields:** destination project, from account (this project), to account (of the destination), amount, transfer date, reference (unique), purpose and reason, optional evidence (PDF, PNG, JPEG). The server previews the draft first: blocking issues (same project, an account of another project, a closed month) stop saving, and the cash effect of each project and the organization net (always ₹0.00) are shown.

**Who does what:**

| Step                     | Who                                                                           | Grant                                           |
| ------------------------ | ----------------------------------------------------------------------------- | ----------------------------------------------- |
| Create, submit, cancel   | Accounts Maker                                                                | `fpna_fundtransfer:create`                      |
| Approve, return, reject  | an independent approver of the source project (never the submitter)           | `fpna_fundtransfer:act`                         |
| Record the bank movement | the person who confirms with the bank                                         | `fpna_fundtransfer:record`                      |
| Reconcile each leg       | Accounts Maker proposes, each project's Checker approves                      | `fpna_bank:match`, then the bank-match approval |
| Reverse                  | someone other than the maker and the recorder, after the matches are reversed | `fpna_fundtransfer:reverse`                     |

**What it affects:** an approved transfer plans a cash-out in the source project and a cash-in in the destination (each project's cash flow and forecast shows its own leg). In the organization forecast a transfer never adds to or takes from the total; the Consolidated forecast lists it as "Shown as a leg" until both legs are matched to the bank and "Left out (matched)" afterwards. The cash registers label each leg "Internal transfer".

## Changes since RC4.1

- **Rolling cash flow:** pick the "As of" date; Historical or Rolling label; reference with "open exactly this one"; what the forecast covers (scope, scenario, period, financing, reserve); automatic recalculation shown within 15 seconds without pressing Run. After you run, the screen follows your run's inputs.
- **Finance Rolling forecast:** "As of (actuals up to)", Historical or Rolling label, and "Forecast against actual collections" under the chart.
- **Collection matrix:** a historical forecast keeps its figures by month and stage when refreshed.
- **Decision buttons:** Submit and Cancel appear for holders of the submit grant (or the act grant); Approve, Return, Reject and Activate for holders of the act grant; each only when the server also lists it. An Administrator is not automatically an approver.
- **Financial sources:** "Marketing plan" is a source module like the others.
- **Billing & payment rules** (Project setup > Planning & Commercial): a rule applies to the whole project, one tower or one unit; a stage rule picks tower, unit and stage by name (status and planned date shown). A tower must have a milestone template applied first.
- **Milestones, Templates, Apply to tower:** "If the tower already has stages": add only the missing stages (safe to repeat), refuse, or replace unapproved stages (refused for approved or payment-linked ones).

## S27 · Department access (RC4.3)

**Where:** FP&A, Controls, Department access. **What for:** limiting a person's financial view to some departments. **Who:** anyone who can open FP&A setup sees it; adding and removing a limit needs `fpna_setup:manage`. **Affects:** the person's budgets, movements, cash lines, insights and approvals (their departments only) and closes every screen that combines departments. Full guide: `DEPARTMENT_ACCESS_USER_GUIDE.md`.

## S28 · Forecast history (RC4.3)

**Where:** FP&A, Forecasts, Forecast history. **What for:** seeing every forecast snapshot and how it was made, recalculating one (a new snapshot beside it) and comparing two. **Who:** `fpna_forecast:view`; recalculating `fpna_forecast:run`. **Affects:** nothing already calculated: a snapshot is never changed. Full guide: `FORECAST_VERSIONING_USER_GUIDE.md`.

## Bank reconciliation with maker and checker (RC4.3)

Full steps in `BANK_MATCH_MAKER_CHECKER_USER_GUIDE.md`: the Accounts Maker prepares, corrects and submits; the Finance Head approves, returns or rejects; the maker is never offered a decision and the server refuses a self-decision.
