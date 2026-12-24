# RC4 FP&A business UAT walkthrough

**For:** business users doing user acceptance testing (finance, accounts, marketing, management).
**Release:** RC4 FP&A, feature-frozen. **Position as of:** 24 December 2026, after the final RC4 stabilization round.
**Data:** synthetic projects only (for example Cedar, Birch, Workbook Acceptance, F03, F10, F11 and F14 projects). Nothing in this walkthrough needs or contains a password, token or credential. Sign in with the test account you were given for your role.

This walkthrough tells you, for every FP&A screen, every approved business decision (D-01 to D-15) and every acceptance scenario (F01 to F25): where to go, who does what, what to enter, what result to expect, what messages you may see, what evidence to capture, and the current status. All statuses are copied from the project's test reports. Nothing has been upgraded.

---

## Table of contents

1. [How to read the status column](#1-how-to-read-the-status-column)
2. [Before you start](#2-before-you-start)
3. [Messages you may see (common to all screens)](#3-messages-you-may-see-common-to-all-screens)
4. [Two rules to test exactly](#4-two-rules-to-test-exactly)
   - 4.1 [Approval-policy amount bands](#41-approval-policy-amount-bands)
   - 4.2 [What each unused-budget action does](#42-what-each-unused-budget-action-does)
5. [The 29 FP&A screens and the Release conditions panel](#5-the-29-fpa-screens-and-the-release-conditions-panel)
   - 5.1 [Screen summary table](#51-screen-summary-table)
   - 5.2 [Financial overview](#52-financial-overview) (S01)
   - 5.3 [Budgets](#53-budgets) (S02 to S09)
   - 5.4 [Collections and payments](#54-collections-and-payments) (S10 to S12)
   - 5.5 [Cash flow and forecasts](#55-cash-flow-and-forecasts) (S17, S17b, S18, S28)
   - 5.6 [Loans and financing](#56-loans-and-financing) (S13, S14, S24)
   - 5.7 [Bank and transfers](#57-bank-and-transfers) (S15, S26)
   - 5.8 [Approvals and insights](#58-approvals-and-insights) (S19, S20)
   - 5.9 [Period closure and reports](#59-period-closure-and-reports) (S16, S21, S22)
   - 5.10 [Configuration and access](#510-configuration-and-access) (S25, S27, S29)
   - 5.11 [Billing & payment rules: Release conditions (outside FP&A)](#511-billing--payment-rules-release-conditions-outside-fpa)
6. [The 15 approved business decisions (D-01 to D-15)](#6-the-15-approved-business-decisions-d-01-to-d-15)
7. [The 25 acceptance scenarios (F01 to F25)](#7-the-25-acceptance-scenarios-f01-to-f25)
8. [Open blockers and who owns them](#8-open-blockers-and-who-owns-them)
9. [Evidence: screenshot files available](#9-evidence-screenshot-files-available)
10. [Points where the source reports disagree](#10-points-where-the-source-reports-disagree)
11. [Sources](#11-sources)

---

## 1. How to read the status column

Every screen, decision and scenario carries one or more of these five statuses. Where a single item has parts in different states, each part is listed with its own status.

| Status | Meaning |
|---|---|
| **Completed (built)** | The screen or function exists in the application. It does not by itself mean it was tested live. |
| **Historically verified** | Tested live against the running system in an earlier round (before 24 December 2026, or in an earlier round on 24 December), recorded as passed, and not affected by later changes. |
| **Currently verified** | Tested live on 24 December 2026 in the final round (the "Final RC4 stabilization, fourth update" section of the final UAT report, and the live UAT and UI quality reports it points to). |
| **Blocked** | Cannot pass yet. The owner is named: **backend**, **business** or **environment**. |
| **Deferred to RC5** | Not part of RC4; arrives with RC5. |

**Business acceptance is pending for every decision and every scenario.** No item has been signed off by the business yet; that is the purpose of this UAT.

---

## 2. Before you start

**Getting there.** Sign in, open **Finance & Collections** in the left sidebar, then the **FP&A** tab. Section groups run along the top of every FP&A screen. The path to any screen is:

> Finance & Collections > FP&A > *group* > *screen*

The groups are: Financial overview, Budgets, Collections and payments, Cash flow and forecasts, Loans and financing, Bank and transfers, Approvals and insights, Period closure and reports, Configuration and access.

**Pick the project and the year first.** Choose the project in the project switcher at the top (budgets are per project) and the fiscal year in the header (the year starts in April).

**Who does what (the maker-checker rule).**
- A **maker** prepares and submits (for example an Accounts Maker or the Marketing Head).
- A **checker** approves, returns or rejects (for example the Finance Head, the Accounts Checker or the Project Manager, depending on the item).
- **The person who prepared or submitted an item can never approve it.** The button is not shown, and the server refuses it if tried. Being an Administrator does not make anyone an approver.
- Edit does not imply submit; submit does not imply approve.
- If you see a button, your role may use it. If you do not see it, your role does not allow it or you prepared the item.

**Roles used in testing.** Administrator, Finance Head, Project Manager, Accounts Maker, Accounts Maker Two, Accounts Checker, Accounts Supervisor, Marketing Head, Viewer, Sales executive, and three policy accounts (Policy Administrator, Policy Viewer, Policy Approver).

**Money display.** Amounts are shown in Indian digit grouping (for example ₹1,20,00,000). A figure the system cannot know is shown as "—" or "unavailable", never as ₹0.

---

## 3. Messages you may see (common to all screens)

| What you see | What it means | What to do / evidence |
|---|---|---|
| **"You do not have access to this screen"** (or "...this page") | Your role does not include the permission for this screen (the server answers 403). | Expected for roles without the grant (for example the Sales executive sees this on every FP&A screen). Capture it as evidence of a correct refusal. Example file: `final/server-state-403-375.png`, `final/run-insight-rules-dialog-1440.png` (Policy Administrator on Financial insights). |
| **"No department is assigned to you on this project"** | You have neither the all-departments grant nor an assigned department. You see one message and no figures. | Ask an access manager to assign your department (screen S27). The Viewer account is in this state today. Evidence: `live-2/rc431-none-viewer.png`, `live-2/rc431-ui-1440-none-assigned.png`. |
| **"Limited access"** banner | You see and prepare only your own department(s). Screens that combine departments are closed to you. | Expected for the Marketing Head. Evidence: `live-2/rc431-ui-1440-limited-banner.png`, `live-2/rc43-limited-budgets.png`. |
| **"This screen is closed to you"** | You are limited to departments and this screen combines departments (marked "Closed to limited: yes" in section 5.1). | Expected. Evidence: `live-2/rc43-limited-closed-screen.png`, `live-2/rc431-ui-1440-closed-screen.png`. |
| **"... is waiting for the server"** | The screen asked the server and has no answer yet (or the server does not serve that part). It is never shown as "no permission" or as an empty list. | Wait or reload. If it persists, report it with a screenshot. Evidence: `final/server-state-waiting-375.png`. |
| **"No policy covers this amount"** / a **policy missing** refusal (server code `policy_missing`, HTTP 422) | The transaction's scope is covered by approval policies but no band covers this amount. Submitting is refused; the preview shows it as a gap. Also used when a distribution rule is invalid (for example weights that do not total 100%). | Check the bands on Approval policies (S29) with the preview. Capture the message. |
| **"This budget changed since you opened it. Reload it before revising."** / **"The budget changed since the preview. Preview again."** / **"changed on the server"** (stale version, HTTP 409) | Someone else changed the record after you opened or previewed it. Nothing was overwritten. | Reload, preview again, then repeat. Capture the message as evidence that nothing was overwritten. |
| **"Waiting for another person"** | Your access request (or other item needing independent approval) is waiting for a different person to decide. | Expected for requesters on Department financial access. |
| **"You cannot open unused-budget policies"** | The account lacks budget view access (seen for the Policy Administrator). Note: the "New unused-budget policy" button is still shown for that account (known minor issue). | Record as a known limitation. Evidence: `final/policies-register-and-preview-and-unused-budget-policies-1440.png`. |
| A figure shows **"—"** or **"unavailable"** | The source is missing (for example recognized revenue has no accounting source; procurement arrives in RC5). | Correct behaviour: never filled with zero. |

---

## 4. Two rules to test exactly

### 4.1 Approval-policy amount bands

This is the rule as verified live on 24 December 2026 (boundary test 13 of 13):

- A policy covers amounts **above its minimum** and **up to and including its maximum**.
- The **next band starts at the previous maximum**.
- An amount equal to a policy's maximum stays with that policy. No maximum means no upper limit.

**Worked check (two bands, the first with a maximum of ₹10,00,000.00, the second starting at ₹10,00,000.00):**

| Amount entered in the preview | Expected band |
|---:|---|
| ₹9,99,999.99 | the ₹10 lakh band (band A) |
| ₹10,00,000.00 | the ₹10 lakh band (band A) |
| ₹10,00,000.01 | the next band (band B) |

**How to test:** Finance & Collections > FP&A > Configuration and access > Approval policies > **Preview the approval path**. Enter the transaction type, the illustrative amount and the as-of date, then **Preview**. The preview creates no transaction and approves nothing. Note: the earlier (third-update) reports recorded the maximum as exclusive; the final round superseded that (see section 10).

### 4.2 What each unused-budget action does

Exactly as built and verified (D-14: API 18 of 18 with before and after balances; browser 13 of 13):

| Action | What it does | Approval |
|---|---|---|
| **Retain** | A **record only**: notes, with a reason, that the unused amount is kept. Nothing moves and nothing changes. | Recorded directly. |
| **Reserve** | **Holds** the amount in a reserve **inside this budget**. Annual budget unchanged. | A different person approves. |
| **Surrender** | **Credits the central budget pool**: this budget's annual authority falls and the pool rises. | A different person approves. |
| **Lapse** | Lets it expire: annual authority falls and **nothing is credited** to the pool. | A different person approves. |
| **Pool release** | **Moves authority back** from the central pool **to a budget line**. Saved as a draft. | A different person approves (under Revision history). |
| **Expired carried balance** | Expired amounts are frozen budget authority (not cash, not expenditure). It **can only be surrendered**. Expired authority is never revived. | Surrender follows normal approval. |
| **Expiry extension** ("Ask for a later expiry") | Asks for a later expiry date (reason required, new date after the current one), only before expiry. Nothing changes until decided. | **A different person** approves or rejects. |

No action moves money or creates a bank transaction ("Cash effect: none"). Consumed, committed and reserved amounts never move.

---

## 5. The 29 FP&A screens and the Release conditions panel

### 5.1 Screen summary table

"Needs" is the minimum permission (any one of those listed). "Closed to limited" = yes means a person limited to departments is not offered the screen and the server answers 403. Statuses are explained in section 1; details per screen follow.

| Code | Screen | Group | Address ending | Needs | Closed to limited | Status (short) |
|---|---|---|---|---|---|---|
| S01 | CFO overview | Financial overview | `overview` | fpna_dashboard:view | no | Completed; Historically verified |
| S02 | Annual planner | Budgets | `budgets` | fpna_budget:view | no | Completed; Historically verified; reconciliation panel see 5.3 |
| S03 | Department allocations | Budgets | `departments` | fpna_budget:view | no | Completed; Historically verified |
| S04 | Project allocations | Budgets | `projects` | fpna_budget:view | no | Completed; Historically verified |
| S05 | Twelve-month grid | Budgets | `monthly` | fpna_budget:view | no | Completed; Historically verified |
| S06 | Budget utilisation | Budgets | `utilization` | fpna_budget:view | no | Completed; reads Currently verified; F03 split Blocked (backend) |
| S07 | Carry-forward and redistribution | Budgets | `carry` | fpna_transfer:view | no | Completed; Currently verified |
| S08 | Transfers and supplements | Budgets | `transfers` | fpna_transfer:view | no | Completed; Historically verified |
| S09 | Revision history | Budgets | `revisions` | fpna_budget:view | no | Completed; Historically verified |
| S10 | Revenue planning | Collections and payments | `revenue` | fpna_revenue:view | yes | Completed; Currently verified (F10) |
| S11 | Cash inflows | Collections and payments | `inflows` | fpna_cash:view | no | Completed; Currently verified |
| S12 | Cash outflows | Collections and payments | `outflows` | fpna_cash:view | no | Completed; Historically verified; F22 see 5.4 |
| S13 | Company facilities | Loans and financing | `facilities` | fpna_debt:view | yes | Completed; Currently verified (F11 API) |
| S14 | Debt schedule | Loans and financing | `schedules` | fpna_debt:view | yes | Completed; Historically verified |
| S26 | Fund transfers | Bank and transfers | `fund-transfers` | fpna_fundtransfer:view | yes | Completed; Currently verified 28/29; reversal Blocked (backend) |
| S15 | Bank reconciliation | Bank and transfers | `matching` | fpna_bank:view | yes | Completed; Currently verified |
| S16 | Budget reconciliation | Period closure and reports | `reconciliation` | fpna_reconcile:view | yes | Completed; Historically verified |
| S17 | Rolling cash flow | Cash flow and forecasts | `forecast` | fpna_forecast:view | yes | Completed; automatic refresh Blocked (backend/environment) |
| S17b | Consolidated forecast | Cash flow and forecasts | `consolidated` | fpna_access:organization (also needs fpna_forecast:view and fpna_cash:view) | yes | Completed; Historically verified |
| S18 | Scenarios | Cash flow and forecasts | `scenarios` | fpna_forecast:view | yes | Completed; Historically verified |
| S19 | Financial insights | Approvals and insights | `insights` | fpna_insight:view | no | Completed; F17/F18 Blocked (backend) |
| S20 | Financial approvals | Approvals and insights | `approvals` | fpna_approval:view | no | Completed; Currently verified (F19) |
| S21 | Month close | Period closure and reports | `close` | fpna_close:view | yes | Completed; Historically verified |
| S22 | Audit and reports | Period closure and reports | `reports` | fpna_audit:view or fpna_report:export | no | Completed; Currently verified (D-12) |
| S24 | Lenders | Loans and financing | `lenders` | fpna_setup:view | yes | Completed (built) |
| S25 | Financial sources | Configuration and access | `sources` | fpna_setup:view | no | Completed (built) |
| S27 | Department financial access | Configuration and access | `department-access` | fpna_setup:view | no | Completed; Currently verified; Marketing Head scope Blocked (backend) |
| S28 | Forecast history | Cash flow and forecasts | `forecast-history` | fpna_forecast:view | yes | Completed; Historically verified; refresh Blocked (backend/environment) |
| S29 | Approval policies | Configuration and access | `approval-policies` | fpna_policy:view | yes | Completed; Currently verified |
| — | Billing & payment rules: Release conditions | Project setup > Planning & Commercial (outside FP&A) | `/project-management/payment-rules` | billing_rules:view (change needs billing_rules:edit) | n/a | Completed; read Currently verified; change Blocked (backend) |

There are 29 screens (codes S01 to S29 with S17b; there is no S23). Full address: the application address followed by `/crm/finance/fpna/` and the address ending.

**Which roles open which screens.** From the role access matrix: budget, transfer, fund-transfer, bank and setup view grants are held by the Administrator, Finance Head, Project Manager, Accounts Maker, Accounts Checker and (view only) the Viewer; the Marketing Head is limited to Marketing; the Viewer currently has no department and so sees the "No department is assigned" message on every FP&A screen; the Sales executive has no FP&A access. Approval policies needs `fpna_policy:view` (Policy Viewer) or `fpna_policy:manage` (Policy Administrator).

---

### 5.2 Financial overview

#### S01 CFO overview
- **Navigate:** Finance & Collections > FP&A > Financial overview > CFO overview.
- **Who uses it:** management, Finance Head, Project Manager, Accounts (any role with fpna_dashboard:view). Read only.
- **What to enter:** fiscal year; scope (This project, or Organization for people with the organization grant); exact or lakh/crore display.
- **Approvals:** none (read only).
- **Check:** for Cedar FY2026, approved budget ₹7,80,00,000; "Recognized revenue" shows "—" with a reason (never ₹0); a banner lists partial or unavailable sources (procurement, supplier payment schedules, vendor invoices, recognized revenue). A department-limited person sees only their department's slice.
- **Exceptions:** no access; no department assigned (all null); waiting for the server.
- **Evidence:** `screen-overview.png` (baseline set). No final or live-2 file for this screen.
- **Status:** Completed (built); Historically verified. Marketing Head view on Cedar FY2026 (overview empty, consistent with the budget list) Currently verified as a read; whether that is the intended Marketing scope is Blocked (backend: Marketing Head scope confirmation).

---

### 5.3 Budgets

#### S02 Annual planner (with Monthly and annual reconciliation)
- **Navigate:** Finance & Collections > FP&A > Budgets > Annual planner.
- **Who uses it:** makers (Accounts Maker, Marketing Head, Project Manager, Administrator: fpna_budget:edit) prepare; checkers (Finance Head, Accounts Checker, Project Manager: fpna_budget:act) decide.
- **What to enter:** fiscal year, status filter; open a budget; **New budget** opens the Twelve-month grid. Each decision needs a reason (3 to 1000 characters).
- **Approvals:** maker prepares and submits; a different person approves; **Approve and Activate are separate steps** (activation makes it the year's spending authority). One budget in progress per project per year.
- **Check:** status badges and actions follow the server. The **Monthly and annual reconciliation** panel shows original total, net adjustments, revised total, a badge "Annual authority unchanged / changed", change from outside, the central pool balance, and a month table (Original, Pending adjustments, Revised, Consumed, Committed, Available). A surrender is not shown as a change from outside. Notes are neutral, not alerts.
- **Exceptions:** stale version ("changed on the server", nothing overwritten); no access; no department; waiting for the server.
- **Evidence:** `final/annual-planner-reconciliation-1440.png`, `-768.png`, `-320.png`; `live-2/rc432-live-annual-reconciliation.png`; `screen-budgets.png`.
- **Status:** Completed (built). Budget lifecycle Historically verified (F01). Reconciliation panel: figures Historically verified (24 December runtime round: 12 months, annual unchanged); display Currently verified (final UI quality round, no overflow).

#### S03 Department allocations
- **Navigate:** Finance & Collections > FP&A > Budgets > Department allocations.
- **Who uses it:** finance, management, department heads (fpna_budget:view). Read only.
- **What to enter:** fiscal year, scope.
- **Approvals:** none.
- **Check:** one row per department with allocation, consumed and available in Indian format.
- **Exceptions:** no access; no department; limited person sees own department only.
- **Evidence:** `screen-departments.png`.
- **Status:** Completed (built); Historically verified.

#### S04 Project allocations
- **Navigate:** Finance & Collections > FP&A > Budgets > Project allocations.
- **Who uses it:** finance, management (fpna_budget:view). Read only.
- **What to enter:** fiscal year, scope (Organization needs the organization grant).
- **Approvals:** none.
- **Check:** one row per project with allocation and consumed; authority is never pooled between projects.
- **Exceptions:** no access; organization scope not offered without the grant.
- **Evidence:** `screen-projects.png`.
- **Status:** Completed (built); Historically verified.

#### S05 Twelve-month grid
- **Navigate:** Finance & Collections > FP&A > Budgets > Twelve-month grid (or Annual planner > New budget).
- **Who uses it:** budget makers (fpna_budget:edit).
- **What to enter:** budget name, owner, month-end policy; for each line: department, cost centre, category, optional campaign, annual amount; distribution (equal, manual, percentage, seasonal, sales, history, recommendation). Then **Preview on the server** and **Save as draft**. The preview is valid 15 minutes; any change after previewing disables Save until you preview again.
- **Approvals:** saved as draft; submitted and decided on the Annual planner by a different person.
- **Check:** ₹12,00,000 equal gives twelve months of ₹1,00,000; ₹100 equal gives eleven months of ₹8.33 and a last month of ₹8.37; weights that do not total 100% are refused with a message.
- **Exceptions:** invalid distribution refused (policy missing 422); stale preview; no access.
- **Evidence:** `screen-monthly.png`.
- **Status:** Completed (built); Historically verified (F01, F02).

#### S06 Budget utilisation (with Unused budget by line)
- **Navigate:** Finance & Collections > FP&A > Budgets > Budget utilisation.
- **Who uses it:** finance, accounts, department heads (fpna_budget:view). Read only.
- **What to enter:** From and To (both inclusive); filters by department, cost centre, category, campaign; expand a row for its source records.
- **Approvals:** none on this screen (actions on unused budget are taken on S07).
- **Check:** **Consumed = cleared cash + unpaid amounts counted as consumed. Available = revised − consumed − open commitments.** Transferable is shown per line and month. An overrun is shown in words with its month and a minus sign. Records with no source mapping are left out and counted as unmapped.
- **Exceptions:** no access; no department; waiting for the server.
- **Evidence:** `live-2/d14-unused-budget-panel.png`; `live-2/rc431-ui-1440-rc432-utilisation-unused.png`, `-768-`, `-375-`; `screen-utilization.png`.
- **Status:** Completed (built). Reads on the F03 project and Cedar Currently verified (live UAT, 24 December). The F03 worked-example split is Blocked (backend fixture: the invoice and labour rows fall in May; see F03).

#### S07 Carry-forward and redistribution (Retain or surrender, central pool, carried validity)
- **Navigate:** Finance & Collections > FP&A > Budgets > Carry-forward and redistribution. Choose an Active budget first; the panels then appear.
- **Who uses it:** makers (Accounts Maker, Accounts Maker Two, Project Manager: fpna_transfer:create) propose; checkers (Finance Head, Accounts Checker: fpna_transfer:act) decide.
- **What to enter:**
  - *Movements:* kind (carry to next month, spread over remaining months, defer, reserve, lapse), source line and month, amount, destination month(s), reason (3 to 1000 characters); **Preview**, **Create proposal**, **Submit**.
  - *Retain, reserve, surrender or lapse unused budget:* line and month (the list shows the transferable amount), action, amount (not above transferable), reason, **Preview**.
  - *Central budget pool:* line and month, amount, reason, **Preview**, **Save as draft** (pool release).
  - *Carried budget and its validity:* filter by validity; **Ask for a later expiry** (reason, new date after the current one).
- **Approvals:** retain is recorded directly; reserve, surrender, lapse and pool release are drafts decided by a different person; an expiry extension is decided by a different person. Approving twice is refused (409). See the rules in section 4.2.
- **Check:** preview shows Allowed/Not allowed, available before and after, "Cash effect: none", the change to annual authority, the reserve held and the pool after. Carry ₹2,00,000 April to May gives ₹8,00,000 / ₹12,00,000 with one movement (F04). Carried validity shows original eligible amount, carried, used, reserved, remaining, valid until (days left, original date if extended), expired (frozen), status (Valid, Expiring soon, Expired: frozen, Closed). In the final round an expired balance showed **frozen ₹10,000 after automation**, and an extension was **approved independently**. Carrying past the end of the fiscal year is refused. The pool is visible only to callers with all-department access.
- **Exceptions:** amount above transferable refused; stale preview ("The budget changed since the preview. Preview again."); policy missing 422 if no policy covers it; no access; a frozen amount appears only after the carry-expiry automation runs (the screen treats a passed expiry date as expired before that).
- **Evidence:** `final/carry-forward-unused-actions-pool-carried-validity-1440.png`, `-768.png`, `-320.png`; `final/carry-forward-f03-project-1440.png`, `-768.png`, `-320.png`; `final/carry-forward-restricted-account-1440.png`, `-768.png`, `-320.png`; `final/ask-for-a-later-expiry-dialog-f03-1440.png`, `-f03-375.png`; `final/ask-for-a-later-expiry-dialog-1440.png`, `-768.png`, `-320.png`; `live-2/rc432-budget-carry-screen.png`, `rc432-budget-retain-preview.png`, `rc432-budget-retain-recorded.png`, `rc432-budget-reserve-draft.png`, `rc432-budget-extension-request.png`, `rc432-budget-extension-pending.png`, `rc432-budget-extension-decide.png`, `rc432-budget-extension-approved.png`, `rc431-ui-1440-rc432-carry-forward.png` (also `-768-`, `-375-`), `rc432-responsive-carry-carry-forward-320.png`; `screen-carry.png`.
- **Status:** Completed (built); Currently verified (D-14: API 18/18, browser 13/13).

#### S08 Transfers and supplements
- **Navigate:** Finance & Collections > FP&A > Budgets > Transfers and supplements.
- **Who uses it:** makers propose (fpna_transfer:create); checkers decide (fpna_transfer:act).
- **What to enter:** kind (transfer between lines or departments, or supplement), source and destination lines and months, amounts, reason; **Preview**, **Create**, **Submit**.
- **Approvals:** as carry-forward: maker proposes, a different person decides.
- **Check:** a transfer nets to zero (for example ₹1,50,000 and ₹50,000 out of Marketing); only an approved supplement or lapse changes annual authority; a change after preview is refused as stale with nothing written; the same ₹2 lakh cannot be allocated twice.
- **Exceptions:** unbalanced legs refused; stale preview; no access.
- **Evidence:** `screen-transfers.png`.
- **Status:** Completed (built); Historically verified (F06, F07, F08).

#### S09 Revision history
- **Navigate:** Finance & Collections > FP&A > Budgets > Revision history.
- **Who uses it:** finance and audit (fpna_budget:view). Pool-release drafts are decided here by a different person.
- **What to enter:** choose the budget and two versions to compare.
- **Approvals:** a revision is a new draft through the normal approval.
- **Check:** differences per line and month; the original approved version is unchanged.
- **Exceptions:** no access; stale version.
- **Evidence:** `screen-revisions.png`.
- **Status:** Completed (built); Historically verified.

---

### 5.4 Collections and payments

#### S10 Revenue planning
- **Navigate:** Finance & Collections > FP&A > Collections and payments > Revenue planning.
- **Who uses it:** finance, sales management (fpna_revenue:view; preparing needs fpna_revenue:edit, deciding fpna_revenue:act). Closed to a department-limited person.
- **What to enter:** revenue plan; Submit, then a different person decides.
- **Approvals:** maker prepares, a different person approves.
- **Check (F10 project):** December bookings ₹1,00,00,000, billed ₹45,00,000, collected ₹35,00,000; recognized revenue "unavailable" ("No accounting source for recognized revenue exists in this ERP"); loans are never revenue.
- **Exceptions:** closed to limited; no access.
- **Evidence:** `live-2/f10-revenue-planning.png`; `screen-revenue.png`.
- **Status:** Completed (built); Currently verified (F10).

#### S11 Cash inflows (Collection status, Collections by original date, By classification)
- **Navigate:** Finance & Collections > FP&A > Collections and payments > Cash inflows.
- **Who uses it:** accounts, finance, collections (fpna_cash:view). Read only.
- **What to enter:** filters; as-of date; Show (all, overdue customer debt, behind plan, open, cleared); for By classification: Transactions (external only, all including internal transfers, internal transfers only, financing) and Narrow to (unmatched transfers, reversed).
- **Approvals:** none.
- **Check:** five dates per collection: original planned (from the plan, else "from the contract", else "Not available"), contractual, revised expected, received, bank-cleared. **Overdue applies only to a demand already raised; a projection past its date is "behind plan", never overdue.** Final round: 31 lines, 4 overdue demands. F10 project: cleared ₹30,00,000; unreceived demanded ₹10,00,000; pending ₹5,00,000; unbilled ₹55,00,000 (future ₹70,00,000). A matched internal transfer is marked excluded from consolidated reports.
- **Exceptions:** waiting for the server; no access; revising an expected date has no write operation (not available).
- **Evidence:** `final/cash-inflows-collections-by-original-date-and-by-classification-1440.png`, `-768.png`, `-320.png`; `live-2/f10-cash-inflows.png`, `rc432-live-collections.png`, `rc432-live-classified.png`, `rc431-ui-1440-rc432-cash-inflows.png` (also `-768-`, `-375-`), `ui-1440-collection-basis.png`, `ui-375-collection-basis.png`; `screen-inflows.png`.
- **Status:** Completed (built); Currently verified (D-02, F10).

#### S12 Cash outflows (By classification)
- **Navigate:** Finance & Collections > FP&A > Collections and payments > Cash outflows.
- **Who uses it:** accounts, finance (fpna_cash:view). Read only.
- **What to enter:** filters by stage and department; scope (project or Organization).
- **Approvals:** none.
- **Check:** claimed and certified contractor bills appear as commitments, approved ones as invoiced, paid ones as cleared. An internal transfer leg is labelled "Internal transfer" in the project register and **not** listed in the Organization register. Procurement and supplier invoices show "unavailable" (RC5).
- **Exceptions:** no access; procurement unavailable.
- **Evidence:** `live-2/f22-final-project-register.png`, `live-2/f22-final-organization-register.png`; `screen-outflows.png`.
- **Status:** Completed (built); Historically verified. Transfer elimination see S26 / F22.

---

### 5.5 Cash flow and forecasts

All four screens are closed to a department-limited person (D-08).

#### S17 Rolling cash flow
- **Navigate:** Finance & Collections > FP&A > Cash flow and forecasts > Rolling cash flow.
- **Who uses it:** finance, management (fpna_forecast:view); running needs fpna_forecast:run (Administrator, Project Manager, Accounts Maker).
- **What to enter:** as-of date, period, reserve, opening source, include or exclude new borrowing; **Run forecast**.
- **Approvals:** none (analysis only).
- **Check:** each period opens at the previous closing; closing = opening + inflows − outflows and debt service; a missing opening makes the forecast incomplete (closing "—", never ₹0). Historical or Rolling label shown. F14: closing ₹85,00,000 with new borrowing, ₹35,00,000 without.
- **Exceptions:** forecast shown **stale with a queued refresh** when the worker has not refreshed (current state); closed to limited; no access.
- **Evidence:** `live-2/auto-refresh-1-before.png`, `auto-refresh-2-stale.png`, `auto-refresh-3-after.png`, `auto-refresh-4-after-reload.png`, `f14-with-new-borrowing.png`, `f14-without-new-borrowing.png`, `rc432-forecast-stale-blocked.png`, `ui-1440-forecast-freshness.png`, `ui-375-forecast-freshness.png`, `ui-1440-forecast-pinned.png`, `ui-375-forecast-pinned.png`, `ui-1440-forecast-legacy-with-actual.png`, `ui-375-forecast-legacy-with-actual.png`; `screen-forecast.png`.
- **Status:** Completed (built); forecast figures Historically verified (F14); automatic refresh **Blocked (backend and environment)**: refresh fails on the missing `refund_requests.settled_on` column and no worker runs (F24).

#### S17b Consolidated forecast
- **Navigate:** Finance & Collections > FP&A > Cash flow and forecasts > Consolidated forecast (set Scope to Organization).
- **Who uses it:** management with the organization grant (Administrator, Project Manager).
- **What to enter:** reserve, opening source; **Run both forecasts** (with and without new funding); select a project row.
- **Approvals:** none.
- **Check:** project-wise cash in and out, funding gaps; transfers listed "Shown as a leg" until both legs are matched, then "Left out (matched)"; an omitted project is named in a warning; missing values "—".
- **Exceptions:** not offered without the organization grant; closed to limited (403).
- **Evidence:** `live-2/ui-1440-consolidated-elimination.png`, `ui-375-consolidated-elimination.png`; `screen-consolidated.png`.
- **Status:** Completed (built); Historically verified (F15, D-08).

#### S18 Scenarios
- **Navigate:** Finance & Collections > FP&A > Cash flow and forecasts > Scenarios.
- **Who uses it:** finance (fpna_forecast:view).
- **What to enter:** new scenario on a base forecast (collection delay, payable delay, factors, hypothetical draws); **Run**; compare.
- **Approvals:** none.
- **Check:** "Collections delayed 45 days": receipts shift later, total receipts unchanged, base forecast unchanged.
- **Exceptions:** closed to limited; no access.
- **Evidence:** `screen-scenarios.png`.
- **Status:** Completed (built); Historically verified (F16).

#### S28 Forecast history
- **Navigate:** Finance & Collections > FP&A > Cash flow and forecasts > Forecast history.
- **Who uses it:** finance, audit (fpna_forecast:view; recalculating needs fpna_forecast:run).
- **What to enter:** kind (cash flow, or sales-plan collection forecasts); tick two snapshots; **Compare the two selected**; open a snapshot; **Recalculate** (confirmed).
- **Approvals:** none.
- **Check:** a snapshot is never changed; recalculation makes a new one beside it; month-by-month variance; an older snapshot shows "Version unknown". F24: the short and refreshed snapshots differ by exactly ₹2,36,34,337.50.
- **Exceptions:** closed to limited; unknown version message.
- **Evidence:** `live-2/rc43-forecast-history.png`, `rc43-forecast-history-unknown.png`, `rc43-forecast-snapshot.png`, `rc43-forecast-snapshot-unknown.png`, `rc43-forecast-recalculated.png`, `rc43-forecast-comparison.png`, `rc431-compare-monthly-collections.png`, `rc431-compare-monthly-planning.png`, `rc431-compare-unknown-version.png`, `rc431-ui-1440-forecast-history-compare.png` (also `-768-`, `-375-`), `ui-1440-forecast-history.png`, `ui-375-forecast-history.png`, `f24-final-compare-short-vs-refreshed.png`, `f24-final-refreshed-by-id.png`.
- **Status:** Completed (built); Historically verified; new automatic snapshots Blocked (backend and environment, F24).

---

### 5.6 Loans and financing

All three screens are closed to a department-limited person.

#### S13 Company facilities
- **Navigate:** Finance & Collections > FP&A > Loans and financing > Company facilities.
- **Who uses it:** accounts and finance (fpna_debt:view; recording by makers, deciding by fpna_debt:act).
- **What to enter:** new facility (lender, sanction, terms); record a draw, repayment, prepayment, fee or reversal (kind, date, principal, interest, fees, bank reference) with evidence.
- **Approvals:** maker records, a different person approves and activates.
- **Check (F11):** sanctioned ₹5 crore, drawn ₹2 crore, undrawn ₹3 crore, outstanding ₹2 crore; financing never revenue; a draw above the sanction is refused (409). The draw's cash stage reads "recorded" (pending bank clearance).
- **Exceptions:** evidence must pass the file scan first; closed to limited; no access.
- **Evidence:** `screen-facilities.png`.
- **Status:** Completed (built); facility and draw Currently verified (F11, API 7/7); forecast arithmetic Blocked (backend: no forecast version on the F11 project).

#### S14 Debt schedule
- **Navigate:** Finance & Collections > FP&A > Loans and financing > Debt schedule.
- **Who uses it:** accounts, finance (fpna_debt:view).
- **What to enter:** facility; or amount, rate, term, moratorium, method to simulate (indicative, saves nothing).
- **Approvals:** none.
- **Check (F12):** ₹1,20,000 over 12 instalments at 0% gives ₹10,000 monthly, final principal zero.
- **Exceptions:** broken-period interest refused rather than invented; closed to limited.
- **Evidence:** `screen-schedules.png`.
- **Status:** Completed (built); Historically verified (F12).

#### S24 Lenders
- **Navigate:** Finance & Collections > FP&A > Loans and financing > Lenders.
- **Who uses it:** finance setup (fpna_setup:view; changes need fpna_setup:manage).
- **What to enter:** new lender; rename; activate or deactivate.
- **Approvals:** none (setup permission required).
- **Check:** duplicate or too-short names refused; viewers see the list without buttons.
- **Exceptions:** closed to limited; no access.
- **Evidence:** `screen-lenders.png`.
- **Status:** Completed (built). No live verification of this screen is recorded in the final reports.

---

### 5.7 Bank and transfers

Both screens are closed to a department-limited person.

#### S15 Bank reconciliation
- **Navigate:** Finance & Collections > FP&A > Bank and transfers > Bank reconciliation (statements are imported first on Finance > Reconciliation).
- **Who uses it:** Accounts Maker prepares; Accounts Checker decides routine matches; Finance Head handles configured exceptions and escalations; Accounts Supervisor reassigns.
- **What to enter:** bank account and dates; on an unmatched bank row **Match**, enter the amount against each ERP record, reason, **Propose match**; **Edit** (only the holder), **Submit**; **Reassign** (supervisor, reason mandatory).
- **Approvals:** maker prepares and submits; the checker decides in Financial approvals; anyone who took part in the match cannot approve it; after reassignment the previous owner loses Edit and Submit.
- **Check:** Matches table shows status and **Held by**; History lists created > assigned > corrected > submitted > approved with reasons; approval clears the bank row once (unmatched becomes ₹0). Final round 25/25: Maker B refused before reassignment (403), maker cannot reassign (403), reason mandatory (422), stale version (409), supervisor and Maker B cannot approve (403), Finance Head approves; new-owner notification present.
- **Exceptions:** stale version 409; reason missing 422; no access; closed to limited.
- **Evidence:** `live-2/rc43-bank-checker-review.png`, `rc43-bank-returned.png`, `rc43-bank-approved.png`, `rc431-match-held-by-maker.png`, `rc431-match-history-drawer.png`, `rc431-match-history-approved.png`, `rc431-match-history-reassigned.png`, `rc431-match-reassign-dialog.png`, `rc431-match-reassigned-held-by.png`, `rc431-match-returned-owner.png`, `rc431-reassign-maker-a-before.png`, `rc431-reassign-maker-a-after.png`, `rc432-roles-maker-a-before.png`, `rc432-roles-maker-a-after.png`, `rc432-roles-maker-b-submitted.png`, `rc432-roles-reassign-dialog.png`, `rc432-roles-reassigned-held-by.png`, `rc431-ui-1440-bank-matches.png` (also `-768-`, `-375-`), `rc431-ui-1440-match-history-drawer.png` (also `-768-`, `-375-`), `ui-1440-bank-reconciliation.png`, `ui-375-bank-reconciliation.png`; `screen-matching.png`.
- **Status:** Completed (built); Currently verified (D-01, D-06).

#### S26 Fund transfers
- **Navigate:** Finance & Collections > FP&A > Bank and transfers > Fund transfers.
- **Who uses it:** maker creates (fpna_fundtransfer:create); an independent approver of the source project decides; the person who confirms with the bank records; reversal by someone other than the maker and recorder.
- **What to enter:** destination project, from account, to account, amount, transfer date, unique reference, purpose and reason, optional evidence. The server previews first.
- **Approvals:** maker submits; a different person approves; recorder records; each leg is matched on each project's Bank reconciliation and approved by that project's checker.
- **Check (F22):** ₹1,75,000 Birch to Workbook: Birch cash out and Workbook cash in each move by ₹1,75,000; organization external outflow ₹1,91,000, inflow ₹1,36,15,700 and overview actual outflow ₹16,52,000 **unchanged in every state** (internal transfers eliminated); legs kept for audit; organization net always ₹0.00.
- **Exceptions:** same-project transfer, another project's account or a closed month blocks saving; reversal refused while a leg is matched (409); closed to limited.
- **Evidence:** `live-2/ui-1440-transfers-register.png`, `ui-1440-transfers-new.png`, `ui-1440-transfers-drawer.png`, `ui-1440-transfers-approve-dialog.png`, `ui-1440-transfers-reconcile.png`, `ui-1440-transfers-empty.png`, `ui-1440-transfers-read-only.png`, `ui-1440-transfers-no-access.png` (each also at 375), `f22ui-4-reversed.png`; `screen-fund-transfers.png`.
- **Status:** Completed (built); Currently verified 28 of 29; reversal check **Blocked (backend)**: reversal leaves Workbook inflow +₹1,26,000.

---

### 5.8 Approvals and insights

#### S19 Financial insights (Budget recommendations, Insight rule runs)
- **Navigate:** Finance & Collections > FP&A > Approvals and insights > Financial insights.
- **Who uses it:** finance, management (fpna_insight:view). "Run rules now" needs fpna_policy:manage.
- **What to enter:** forecast and month, **Analyse**; Mark reviewed, Dismiss (reason), Create a budget proposal; recommendations filter by status; convert (reason) or dismiss (reason); Run rules now: month (YYYY-MM) and rules.
- **Approvals:** a converted recommendation becomes a draft request that a different person must approve. A recommendation never moves money.
- **Check:** each insight cites sources and as-of dates, labelled "Calculated by rules"; a second conversion is refused; "carry expiry" warns of carried budget about to expire. On the demo, 12 rules run and succeed; Cedar insights are collection risk and underspend only.
- **Exceptions:** no access (Policy Administrator sees "You do not have access to this screen"); expired insight cannot be converted; stale 409; Sales 403.
- **Evidence:** `final/financial-insights-recommendations-and-rule-runs-1440.png`, `-768.png`, `-320.png`; `final/run-insight-rules-dialog-1440.png`, `-768.png`, `-320.png` (these show the no-access message, not the dialog); `live-2/rc432-insights-rules.png`, `rc432-live-recommendations.png`, `rc431-ui-1440-rc432-insights.png` (also `-768-`, `-375-`), `rc432-responsive-insights-recommendations-320.png`; `screen-insights.png`.
- **Status:** Completed (built); recommendations and rule runs Historically verified (24 December runtime round, reads); automation runs read Currently verified (live UAT); six-rule findings **Blocked (backend: demo data, F17)**; provider failure cases **Blocked (backend: backend tests only, F18)**.

#### S20 Financial approvals
- **Navigate:** Finance & Collections > FP&A > Approvals and insights > Financial approvals (opens on Pending and "Only items assigned to me").
- **Who uses it:** checkers (Finance Head, Accounts Checker, Project Manager by item).
- **What to enter:** open an item; Approve, Return or Reject with a reason (3 to 1000 characters).
- **Approvals:** the server checks the transition, the level and no self-approval. A returned item goes back to the maker. Where an approval policy is active, its levels apply.
- **Check:** one final decision with the reason preserved; marking read never closes an item.
- **Exceptions:** self-approval 403; stale 409; policy missing 422; no access.
- **Evidence:** `screen-approvals.png`.
- **Status:** Completed (built); Currently verified (F19).

---

### 5.9 Period closure and reports

#### S16 Budget reconciliation
- **Navigate:** Finance & Collections > FP&A > Period closure and reports > Budget reconciliation.
- **Who uses it:** accounts, finance (fpna_reconcile:view; resolving needs fpna_reconcile:resolve). Closed to limited.
- **What to enter:** open, assign, resolve or reopen an exception with a reason.
- **Approvals:** resolution by the resolve permission.
- **Check:** each check shows expected, observed, variance and explanation.
- **Exceptions:** closed to limited; no access.
- **Evidence:** `screen-reconciliation.png`.
- **Status:** Completed (built); Historically verified.

#### S21 Month close
- **Navigate:** Finance & Collections > FP&A > Period closure and reports > Month close.
- **Who uses it:** accounts prepare; an independent checker approves; reopening needs independent approval. Closed to limited.
- **What to enter:** month, **Prepare close**, note (3 to 1000 characters), **Submit**; **Request reopening**.
- **Approvals:** preparer and approver differ; the requester cannot approve their own reopening.
- **Check:** a premature close is refused; a clean month closes; any change dated in a closed month is refused ("locked period"); reopening returns the month to draft.
- **Exceptions:** blockers listed with fix links; no opening balance feed blocks closing.
- **Evidence:** `screen-close.png`.
- **Status:** Completed (built); Historically verified (F20).

#### S22 Audit and reports (Your prepared reports)
- **Navigate:** Finance & Collections > FP&A > Period closure and reports > Audit and reports.
- **Who uses it:** preparing needs fpna_report:export (Administrator, Finance Head, Project Manager, Accounts Checker); downloading needs planning:download; audit needs fpna_audit:view.
- **What to enter:** audit trail (From, To, Actor); export (report, From, To, Excel or CSV); **Your prepared reports** register.
- **Approvals:** none.
- **Check:** the creator downloads their own report; others without the download permission are refused; a report past expiry cannot be downloaded; a formula-like cell is exported as inert text. Empty state: "No report has been prepared yet".
- **Exceptions:** download disabled for roles that may prepare but not download; 403 for another person's file; expired link.
- **Evidence:** `final/audit-and-reports-with-prepared-reports-1440.png`, `-768.png`, `-320.png`; `live-2/rc432-export-own-download.png`, `rc432-live-exports.png`, `rc431-export-finance_head.png`, `rc431-export-pm.png`, `rc431-ui-1440-rc432-reports.png` (also `-768-`, `-375-`); `screen-reports.png`.
- **Status:** Completed (built); Currently verified (D-12); formula-safe export Historically verified (F23).

---

### 5.10 Configuration and access

#### S25 Financial sources
- **Navigate:** Finance & Collections > FP&A > Configuration and access > Financial sources.
- **Who uses it:** finance setup (fpna_setup:view; changes need fpna_setup:manage).
- **What to enter:** new mapping (source module to department, cost centre, category, campaign); edit; remove.
- **Approvals:** none (setup permission).
- **Check:** unmapped spend is left out of budget use and counted as unmapped; unavailable sources list exactly what is missing; "Marketing plan" is a source module.
- **Exceptions:** no access; waiting for the server.
- **Evidence:** `live-2/ui-1440-sources.png`, `ui-375-sources.png`; `screen-sources.png`.
- **Status:** Completed (built). No live verification of this screen is recorded in the final reports.

#### S27 Department financial access (Employee register, Access requests)
- **Navigate:** Finance & Collections > FP&A > Configuration and access > Department financial access.
- **Who uses it:** access managers (fpna_setup:manage: Finance Head, Accounts Checker); requesters.
- **What to enter:** search the employee register by name or code, filter by department; **Assign a department** (person, department, this project or every project, reason); **Request access** (person, department, reason); check a person's effective access.
- **Approvals:** a project assignment applies at once; an organization-wide (every project) change waits for **a different person** to approve; nobody approves their own request or grants themselves access.
- **Check:** register shows code, name, department, designation (where permitted), roles, projects, effective scope, status; only whitelisted fields; requester sees "Waiting for another person"; removing the last department returns a person to "no department", never to everything.
- **Exceptions:** self-grant refused (403); refused without fpna_setup:manage; a role that cannot search people finds no one.
- **Evidence:** `final/department-access-employee-register-and-requests-1440.png`, `-768.png`, `-320.png`; `final/department-access-restricted-account-1440.png`, `-768.png`, `-320.png`; `final/assign-a-department-dialog-1440.png`, `-375.png`; `final/request-department-access-dialog-1440.png`, `-375.png`; `live-2/rc432-access-request-decision.png`, `rc432-live-employee-register.png`, `rc43-department-access.png`, `rc43-department-access-added.png`, `rc431-effective-marketing.png`, `rc431-effective-two-departments.png`, `rc431-effective-after-removal.png`, `rc431-effective-none.png`, `rc431-remove-last-warning.png`, `rc431-self-grant-blocked.png`, `rc431-finance-head-reads-effective.png`, `rc431-viewer-marketing.png`, `rc431-viewer-open-page-after-revocation.png`, `rc431-ui-1440-department-access.png` (also `-768-`, `-375-`), `rc432-responsive-department-access-department-320.png`, `rc432-responsive-department-access-request-320.png`, `ui-1440-department-access.png`, `ui-375-department-access.png`.
- **Status:** Completed (built); Currently verified (D-04 reject today, approve earlier; D-10). Marketing Head's approved organization-wide grant not reflected in their own access view: **Blocked (backend)**.

#### S29 Approval policies (policies, preview, unused-budget policies)
- **Navigate:** Finance & Collections > FP&A > Configuration and access > Approval policies.
- **Who uses it:** Policy Administrator (fpna_policy:manage) creates and edits; Policy Viewer (fpna_policy:view) reads and previews; Policy Approver activates. Closed to limited.
- **What to enter:** *New policy:* name, transaction type, minimum, maximum (optional), department (optional), this project or every project, approval levels (name and approver chosen from the server's eligible list), routing (sequential or parallel), minimum decisions, delegation, escalation, effective from, expires on, reason. **Validate with the server**, then **Save as draft**. *Preview:* transaction type, illustrative amount, as-of date, department. *Unused-budget policy:* allowed actions, carry cap (₹ or %), expiry months, furthest month ahead, same fiscal year only, department.
- **Approvals:** saving creates a draft; **activation must be by a different person** from the one who last edited it; editing an active policy saves a new draft version (the active one stays in force); a transaction keeps the version it was submitted under; the preparer of a transaction is never one of its approvers; nothing is pre-filled.
- **Check:** the band rule in section 4.1; overlapping bands reported as a conflict; gaps reported; a policy with fewer than two eligible approvers reported as a deadlock; history lists versions with money formatted.
- **Exceptions:** "No policy covers this amount" (gap; policy missing 422 at submission); "Policies conflict"; "Approvals no one could complete"; Save disabled until validated; refused without the permission ("You cannot open ..."); closed to limited.
- **Evidence:** `final/policies-register-and-preview-and-unused-budget-policies-1440.png`, `-768.png`, `-320.png`; `final/policies-read-only-1440.png`, `-768.png`, `-320.png`; `final/policies-restricted-account-1440.png`, `-768.png`, `-320.png`; `final/new-policy-dialog-1440.png`, `-375.png`; `final/policy-history-drawer-1440.png`, `-375.png`; `final/new-unused-budget-policy-dialog-1440.png`, `-375.png`; `final/edit-policy-dialog-*.png` and `final/activate-policy-dialog-*.png` (1440, 768, 320: per the UI quality report these dialogs could not be opened because Cedar has only retired policies; a check of the 1440 edit file shows the register, not a dialog); `live-2/rc432-policy-draft.png`, `rc432-policy-editor-approvers.png`, `rc432-policy-boundary-preview.png`, `rc432-policy-history.png`, `rc432-policy-approver-blocked.png` (earlier blocked state), `rc432-policy-restricted-refused.png`, `rc432-live-policies-refused.png`, `rc432-responsive-approval-policies-new-320.png`, `rc432-responsive-approval-policies-approval-320.png`.
- **Status:** Completed (built); Currently verified (D-13: browser journey 16/16, boundary 13/13, permission visibility on 6 accounts).

---

### 5.11 Billing & payment rules: Release conditions (outside FP&A)

- **Navigate:** Project setup > Planning & Commercial > Billing & Payment Rules, then the **Release conditions** panel below the rules table.
- **Who uses it:** people who manage projects or inventory (billing_rules:view to read; billing_rules:edit to change).
- **What to enter:** **Change condition**: the new condition (must differ from the current one) and a reason (at least 3 characters). Conditions: as each milestone is certified; when the unit's own milestone is certified; when the tower's milestone is certified; when every unit has certified the milestone.
- **Approvals:** none recorded for this panel; changes need the edit permission.
- **Check:** table columns Order, Applies to (whole project, one tower, one unit), Rule, Waits for, State (Condition met / Waiting). The state shown is the server's. Final round read: 6 rules, met/waiting. **After a change, re-open the panel: the new condition should remain.** Today it does not (see status).
- **Exceptions:** the Project Manager is redirected to Area & Building Configuration (its session lacks the billing-rules permission: confirm intended); the Finance Head sees "Only the people who manage projects or inventory can open Project setup".
- **Evidence:** `live-2/rc432-release-conditions.png` (panel with 6 rules, Workbook Acceptance UI, Administrator), `live-2/rc432-release-conditions-changed.png`, `live-2/rc432-release-conditions-after.png`; `live-2/ui-1440-payment-rules.png`, `ui-375-payment-rules.png`. The files `final/billing-and-payment-rules-with-release-conditions-*.png` and `final/change-release-condition-dialog-*.png` (1440, 768, 320) show the Project Manager redirect page, not the panel; `final/payment-rules-as-finance-head-*.png` and `final/change-release-condition-dialog-finance-head-*.png` are the Finance Head attempts.
- **Status:** Completed (built); read Currently verified; change **Blocked (backend)**: the save answers success (version 2) but re-reading still shows version 1.

---

## 6. The 15 approved business decisions (D-01 to D-15)

The approved wording is the business owner's (confirmed 23 December 2026). Status comes from the final stabilization table of the final UAT report (24 December 2026). Business acceptance is pending for all fifteen.

| ID | Approved requirement (authoritative) | Further instruction already given | Where to test | Who | Expected result | Status |
|---|---|---|---|---|---|---|
| D-01 | Accounts Checker handles independent routine bank reconciliation approvals. Finance Head handles configured exceptions and escalations. | Accounts Maker prepares and submits; the Administrator has no automatic approval authority. | S15 Bank reconciliation; S20 Financial approvals | Accounts Maker, Accounts Checker, Finance Head | Maker prepares; checker decides; participants refused. | Completed; **Currently verified** (browser 25/25 reassignment journey, re-run 24 Dec) |
| D-02 | Preserve original collection dates and historical forecast calculations. Track overdue amounts separately and support revised expected collection dates. Never silently discard or duplicate collections. | Distinguish original planned amount and date, contractual demand, cleared, pending, outstanding, overdue, revised expected date, forecast and variance; unbilled projections are not overdue. | S11 Cash inflows; S28 Forecast history; S17 Rolling cash flow | Accounts Checker, Project Manager | Five dates shown ("from the contract", "Not available" where needed); 31 lines, 4 overdue demands, projections never overdue. | Completed; **Currently verified** (API and browser). Revising an expected date has no write operation (not available). Automatic forecast refresh: see F24 (Blocked). |
| D-03 | Support project, tower and unit-specific construction milestone eligibility. | Preview before applying; never replace approved or financially linked milestones by accident; existing agreements stay protected. | 5.11 Release conditions | Administrator / project managers with billing-rules permission | Change condition persists and state follows the server. | Completed; read **Currently verified** (6 rules); change **Blocked (backend)**: save returns version 2, re-read shows version 1 |
| D-04 | Require independent authorization for organization-wide financial access changes. | Nobody grants themselves financial access. | S27 Department financial access | Requester, a different access manager (Finance Head / Accounts Checker) | Request waits; a different manager approves or rejects; requester refused. | Completed; **Currently verified** (reject today; approve Historically verified). Marketing Head's approved grant not shown in their own scope: **Blocked (backend)** |
| D-05 | Maintain independent preparation, submission and approval permissions. | Edit does not imply submit; submit does not imply approval. | S02, S07, S15, S29 | several | Buttons follow grants; self-approval refused. | Completed; **Currently verified** (browser and API on matches, movements, policies) |
| D-06 | Accounts Supervisor handles routine reassignment. Finance Head may receive exceptional reassignment authority through explicit configuration. Anyone participating in a match cannot approve it. | A reason is mandatory; the new owner continues the draft. | S15 Bank reconciliation | Maker A, Maker B, Accounts Supervisor, Finance Head | Reassign with reason; previous owner loses edit; participants cannot approve; new owner notified. | Completed; **Currently verified** (browser 25/25; new-owner notification present) |
| D-07 | Retain original internal transfer transactions in audit history. Exclude eligible matched transfers from consolidated external financial totals. | Filters for external, internal, all, unmatched and reversed transfers. | S26 Fund transfers; S11/S12 By classification | Project Manager, Finance Head, Accounts Checker | External totals unchanged; legs kept; reversal restores balances. | Completed; totals and legs **Currently verified** (F22 28/29); reversal **Blocked (backend)**: Workbook inflow +₹1,26,000 left after reversal |
| D-08 | Restrict consolidated financial forecasts to explicitly authorized users. | — | S17, S17b, S18, S28 | Marketing Head (limited), restricted roles | Closed screens and 403 for limited and restricted roles. | Completed; **Historically verified**; refusals for restricted roles **Currently verified** |
| D-09 | Use separate departmental budgets with consolidated management reporting. Protect mixed-department records. | A department user's overview and budget register must agree for identical filters. | S02 Annual planner; S01 CFO overview; S06 | Marketing Head, Finance Head, Project Manager | Overview, list and utilisation agree for the department user. | Completed; consistency **Currently verified** (Cedar FY2026 all empty for Marketing Head; FY2027 Marketing budget visible; F03 matches Project Manager); intended Marketing scope on Cedar FY2026 **Blocked (backend: Marketing Head scope confirmation)** |
| D-10 | Provide authorized employee name, code, department, financial roles and applicable project information for access management. | Designation where permitted. | S27 Employee register | Finance Head, Accounts Checker | Whitelisted fields only; refused without fpna_setup:manage. | Completed; **Currently verified** |
| D-11 | Provide migration access-impact review before production application. | Rollback must not remove independently granted rights. | none (no screen) | Administrator | Impact report readable before production. | Not built; **Blocked (backend)**: no read operation published |
| D-12 | Allow eligible users to download their own generated reports subject to current authorization. | Other people's files stay closed; revoked access and expired links are handled. | S22 Audit and reports | creator; other roles | Creator downloads; others without the download permission refused. | Completed; **Currently verified** (holders of planning:download may download, by design per the final report; see section 10) |
| D-13 | Implement configurable amount-based approval workflows. Do not hardcode financial limits. | Register, validation, simulation without creating a transaction, versions. | S29 Approval policies | Policy Administrator, Policy Viewer, Policy Approver | Band rule in 4.1; independent activation; versions. | Completed; **Currently verified** (browser 16/16; boundary 13/13; 6 accounts) |
| D-14 | Support carry-forward, redistribution, transfer, retention, surrender, reserve where applicable, and lapse under configurable policies. Preserve commitments, expenditure and annual budget reconciliation. | A movement never creates a bank transaction. | S07; S06; S02 reconciliation; S29 unused-budget policies; S19 recommendations | Accounts Maker Two, Finance Head | Actions in 4.2; expiry frozen ₹10,000 after automation; extension approved independently. | Completed; **Currently verified** (API 18/18 with before/after balances; browser 13/13). F03 worked example: see F03 (Blocked) |
| D-15 | Maintain distinct financial classifications for budget allocations, commitments, expenditure, payments, customer receipts, financing, internal transfers and recognized revenue. | Unavailable sources stay unavailable, never zero. | S11/S12 By classification; S01; S13 | all | Classes kept apart; unavailable never zero. | Completed; **Currently verified** (classification view, F11 financing, F22) |

---

## 7. The 25 acceptance scenarios (F01 to F25)

Project names are the synthetic test projects. Figures are those in the reports. Business acceptance is pending for all.

| ID | Objective | Where | Roles | Steps and input | Expected figures / result | Status |
|---|---|---|---|---|---|---|
| F01 | Create an annual budget | S05 Twelve-month grid, S02 Annual planner (Cedar) | Accounts Maker drafts; Finance Head approves | Marketing authority ₹1,20,00,000, FY from April 2027, one line, equal split; preview, save, submit, approve, activate | 12 × ₹10,00,000; one funding source; repeating the create returns the same record | **Historically verified** |
| F02 | Distribute without losing rupees | S05 (Cedar) | Accounts | ₹100 over 12; weights 108%; seasonal without basis | Eleven ₹8.33 + one ₹8.37; invalid weights and missing basis refused (policy missing) | **Historically verified** |
| F03 | Keep consumed, committed, cleared and transferable apart (unused-budget worked example) | S06, S07 (F03 project) | Accounts, Finance Head; independent approver | ₹10 lakh April line; ₹6 lakh paid expense, ₹1 lakh unpaid invoice, ₹1 lakh commitment; then carry, retain, surrender | April: consumed ₹7 lakh, committed ₹1 lakh, cleared ₹6 lakh, **₹2 lakh transferable** | Actions (carry, retain, surrender with independent approval) **Currently verified**; worked example **Blocked (backend fixture)**: the invoice and labour rows fall in May, so April shows ₹6,00,000 consumed and cleared and no commitment |
| F04 | Carry forward | S07 (Cedar) | Maker; independent approver | Carry ₹2 lakh April to May | ₹8 lakh / ₹12 lakh, one movement; replayed approval 409 | **Historically verified** |
| F05 | Spread over remaining months | S07 (Cedar copy) | Accounts | Spread ₹2 lakh over 11 months | Ten × ₹18,181.82 + one ₹18,181.80 | **Historically verified** |
| F06 | Net-zero transfer | S08 (Cedar) | Accounts, Finance Head | ₹1.5 lakh and ₹0.5 lakh moves | Net zero; stale preview refused; no partial write | **Historically verified** |
| F07 | Reserve, lapse, supplement, deferral, year boundary | S08 (Cedar copies) | Accounts | Each movement kind; carry past March | Balanced; carry past March refused (no silent next-year move) | **Historically verified** |
| F08 | No double allocation | S08 (Cedar) | Two sessions | Same ₹2 lakh allocated twice | Only the affordable one succeeds; second refused at preview | **Historically verified** |
| F09 | Purchase order to bill to payment | S12 Cash outflows | any | PO ₹10 lakh, bill ₹6 lakh, ₹4 lakh cleared | ₹4 lakh actual, ₹2 lakh invoiced, ₹4 lakh open | **Deferred to RC5** (procurement and accounts payable; today shown "unavailable") |
| F10 | Keep sales, demands and receipts apart | S11 Cash inflows, S10 Revenue planning (F10 Acceptance project) | Project Manager | ₹1 crore sale, ₹45 lakh demanded, ₹30 lakh cleared, ₹5 lakh recorded | Cleared **₹30L**; unreceived demanded **₹10L**; pending **₹5L**; unbilled **₹55L** (future ₹70L); December bookings ₹1,00,00,000, billed ₹45,00,000, collected ₹35,00,000; recognized revenue unavailable | **Currently verified** |
| F11 | Borrowing is financing, never revenue | S13 Company facilities; S17 (F11 project) | Accounts / Project Manager | Facility **₹5 crore**, draw **₹2 crore**, ₹1 crore collection, ₹50 lakh opening | Outstanding ₹2 crore, undrawn ₹3 crore; no loan revenue; cash ₹3.5 crore (opening 50 lakh + collections 1 crore + draw 2 crore) | Facility and draw **Currently verified** (API 7/7; draw cash stage "recorded"); ₹3.5 crore forecast **Blocked (backend)**: no forecast version on the project |
| F12 | Debt schedule | S14 (Cedar) | Accounts | ₹1,20,000 over 12, zero interest; non-zero, moratorium, partial draw | ₹10,000 monthly; principal zero at the end | **Historically verified** |
| F13 | Bank match cleared once | S15 (Cedar) | Accounts and reviewer | Split ₹50,000 row; replay; reverse | Cleared once; reversal restores | **Historically verified** |
| F14 | Financing comparison | S17 Rolling cash flow (F14 Acceptance project) | Project Manager | Opening 50, collections 100, other 5, borrowing 50, outflows 120 lakh; run with and without borrowing | Closing **₹85 lakh** with borrowing vs **₹35 lakh** without; February opens at each; difference ₹50 lakh | **Historically verified** (not re-checked: no forecast versions listed now) |
| F15 | No false zero | S17b Consolidated forecast (Cedar) | any | Opening balance removed | Incomplete; closing blank; source named | **Historically verified** |
| F16 | What-if delay | S18 Scenarios (Cedar) | Accounts | 45-day collection delay | Receipts shift only; totals and base unchanged | **Historically verified** |
| F17 | Six insight conditions with evidence | S19 Financial insights | Administrator | Analyse twice; convert; project with no bookings | Six kinds, each with evidence; no invented cost per booking | **Blocked (backend)**: demo data for all six rules missing; 12 rules run and succeed but only some produce findings (Cedar: collection risk and underspend) |
| F18 | Safe fallback when the model fails | S19 | Administrator | Expired, repeated and unauthorized conversions | Fallback, no side effects, at most one draft | **Blocked (backend)**: no provider configured; provider cases exist only as backend tests. Seen: every insight rules-generated and labelled so; unauthorized 403, stale 409, repeat refused |
| F19 | Approvals and independent decision | S20 Financial approvals; S15 | Maker, Accounts Supervisor, Finance Head | Submit, mark read, self-approve, return, resubmit, approve | Marking read never closes; one decision; self-approval refused | **Currently verified** |
| F20 | Month close | S21 Month close (Cedar) | Accounts, Project Manager | Close with a mismatch; edit; reopen | Locked until independent reopening | **Historically verified** |
| F21 | Isolation | URLs and exports (Cedar, Birch, F03) | all roles | Other project, role, organization scope | Cross-project budget read 404; organization scope 403 for Sales and Marketing Head; Sales denied everywhere | **Currently verified** |
| F22 | Internal transfer without double counting | S26, S15, S12, S17b (Birch → Workbook Acceptance) | Project Manager (maker), Finance Head (approver, reverser), Accounts Checker (recorder) | ₹1,75,000 transfer: preview, submit, approve, record, match both legs, reverse matches, reverse transfer | Source −, destination +, organization ₹0; **internal transfers eliminated** from organization external totals (₹1,91,000 out, ₹1,36,15,700 in, overview ₹16,52,000 unchanged); legs kept for audit; reversal restores balances | 28/29 **Currently verified**; reversal **Blocked (backend)**: residue ₹1,26,000 on Workbook inflow |
| F23 | Safe audit export | S22 (Cedar) | Accounts | Audit export with a formula-like cell | Inert text; expiry applies | **Historically verified** |
| F24 | Workbook to approved plan to forecast, all months | S28 Forecast history; S17; Collection matrix (Workbook Acceptance) | Accounts Checker, Project Manager | Original workbook as of 2026-11-01; a source change triggers the worker | All **eight months** equal the workbook (table below); cumulative to April ₹12,37,38,050, to June ₹16,36,82,550; ₹2,36,34,337.50 discrepancy stays resolved | **Blocked (backend and environment)**: refresh fails on the missing `refund_requests.settled_on` column and no worker runs; screen shows stale with a queued refresh. Earlier on 24 Dec it passed 18/18 and stability 7/7, but that result no longer holds |
| F25 | Readable on every screen and width | all screens | all | All screens at several widths; failed save retried | Readable, persistent, one result | **Historically verified**; final-round UI check of changed screens (182 checks at 7 widths, no overflow) **Currently verified** |

**F24 eight-month workbook figures (customer collections, ₹)**

| Month | Workbook (expected) |
|---|---:|
| Nov 2026 | 52,52,075.00 |
| Dec 2026 | 1,00,09,925.00 |
| Jan 2027 | 2,28,06,462.50 |
| Feb 2027 | 2,49,07,450.00 |
| Mar 2027 | 2,83,19,512.50 |
| Apr 2027 | 3,24,42,625.00 |
| May 2027 | 2,20,79,475.00 |
| Jun 2027 | 1,78,65,025.00 |

The earlier short snapshot was lower by ₹52,52,075 (November), ₹52,52,075 (December) and ₹1,31,30,187.50 (January): ₹2,36,34,337.50 in total.

**Scenario totals (25):**

| Status | Count | Scenarios |
|---|---:|---|
| Historically verified | 14 | F01, F02, F04, F05, F06, F07, F08, F12, F13, F14, F15, F16, F20, F23 |
| Historically verified, with a final-round UI re-check Currently verified | 1 | F25 |
| Currently verified | 3 | F10, F19, F21 |
| Currently verified in part, Blocked in part (backend) | 3 | F03, F11, F22 |
| Blocked | 3 | F17, F18 (backend); F24 (backend and environment) |
| Deferred to RC5 | 1 | F09 |

---

## 8. Open blockers and who owns them

| Blocker | Affects | Owner |
|---|---|---|
| Release-condition change not persisted (save returns version 2; re-read shows version 1) | D-03, 5.11 | Backend |
| Forecast refresh fails on missing `refund_requests.settled_on` column, and no worker runs | F24, S17, S28, D-02 refresh | Backend / environment |
| Fund transfer reversal leaves Workbook inflow +₹1,26,000 | F22, D-07, S26 | Backend |
| F03 worked-example rows (invoice and labour) fall in May | F03, S06 | Backend (fixture) |
| Demo data for all six insight rules; provider failure cases only in backend tests | F17, F18, S19 | Backend |
| No read operation for the migration access-impact review | D-11 | Backend |
| Marketing Head's approved organization-wide grant not reflected in their own scope; Marketing view on Cedar FY2026 empty | D-04, D-09, S01, S27 | Backend (scope confirmation) |
| No forecast version on the F11 project | F11 (₹3.5 crore cash), S13/S17 | Backend |
| Business acceptance of every decision and scenario | all | Business |

Frontend notes (not blockers, recorded for awareness): the Project Manager is redirected away from Billing & payment rules (confirm intended); the Policy Administrator sees "New unused-budget policy" but cannot list unused-budget policies; on narrow phones (320 and 375 px) wide tables scroll inside their panel without a visual cue.

---

## 9. Evidence: screenshot files available

Folders are under `construction_docs/fpna/screenshots/`. Capture your own screenshots with the same naming style (screen or step name, then width) and attach them to the UAT record.

**`final/` (74 files, final UI quality round, 24 December 2026, synthetic data, emails masked):** activate-policy-dialog (1440, 768, 320); annual-planner-reconciliation (1440, 768, 320); ask-for-a-later-expiry-dialog (1440, 768, 320); ask-for-a-later-expiry-dialog-f03 (1440, 375); assign-a-department-dialog (1440, 375); audit-and-reports-with-prepared-reports (1440, 768, 320); billing-and-payment-rules-with-release-conditions (1440, 768, 320); carry-forward-f03-project (1440, 768, 320); carry-forward-restricted-account (1440, 768, 320); carry-forward-unused-actions-pool-carried-validity (1440, 768, 320); cash-inflows-collections-by-original-date-and-by-classification (1440, 768, 320); change-release-condition-dialog (1440, 768, 320); change-release-condition-dialog-finance-head (1440, 768, 320); department-access-employee-register-and-requests (1440, 768, 320); department-access-restricted-account (1440, 768, 320); edit-policy-dialog (1440, 768, 320); financial-insights-recommendations-and-rule-runs (1440, 768, 320); new-policy-dialog (1440, 375); new-unused-budget-policy-dialog (1440, 375); payment-rules-as-finance-head (1440, 768, 320); policies-read-only (1440, 768, 320); policies-register-and-preview-and-unused-budget-policies (1440, 768, 320); policies-restricted-account (1440, 768, 320); policy-history-drawer (1440, 375); request-department-access-dialog (1440, 375); run-insight-rules-dialog (1440, 768, 320); server-state-403-375; server-state-waiting-375.

*Caution on file names:* the UI quality report states the Edit policy and Activate policy dialogs, the Run insight rules dialog and the Release conditions panel could not be opened with the accounts available. Spot checks confirm that `edit-policy-dialog-1440.png` shows the policy register, `run-insight-rules-dialog-1440.png` shows "You do not have access to this screen", and `billing-and-payment-rules-with-release-conditions-1440.png` and `change-release-condition-dialog-1440.png` show the Project Manager redirect page. Use `live-2/rc432-release-conditions*.png` for the panel itself.

**`live-2/` (165 files, live business runs 23 to 24 December 2026):** listed per screen in section 5. Key groups: `auto-refresh-*` (forecast refresh), `d14-unused-budget-panel`, `f10-*`, `f14-*`, `f22-final-*`, `f22ui-4-reversed`, `f24-final-*`, `rc43-*` (bank maker-checker, department access, forecast history, limited access), `rc431-*` (reassignment, effective access, exports, responsive 1440/768/375), `rc432-*` (unused budget, extension, policies, release conditions, live reads, roles), `ui-1440-*` and `ui-375-*` (transfers, forecasts, collections, sources, payment rules, department access, bank reconciliation).

**Baseline (`screen-*.png`, 26 files, earlier RC4 run):** one image per original screen (overview, budgets, departments, projects, monthly, utilization, carry, transfers, revisions, revenue, inflows, outflows, facilities, schedules, matching, reconciliation, forecast, consolidated, scenarios, insights, approvals, close, reports, lenders, sources, fund-transfers).

---

## 10. Points where the source reports disagree

These are recorded so testers know which statement is current. In each case this walkthrough follows the latest section of the final UAT report.

1. **Approval band maximum (D-13).** The third update and the known-limitations file say a policy's maximum is exclusive (₹10,00,000.00 is a gap). The final round verified it inclusive (₹10,00,000.00 to band A). The approval-policy user guide still says the screen is "waiting for the server" and approvers are chosen by person only; the screen document says people or roles from the eligible list.
2. **Unused-budget actions (D-14).** The third update says retain and reserve are stored identically, surrender and lapse are stored identically, there is no central pool and no extension action. The final round and the screen document describe retain as a record only, surrender crediting the central pool, lapse crediting nothing, and an independently approved extension, all verified.
3. **F22.** The F22 final validation file and earlier updates record 29 of 29 ("reversal restores balances"); the final round records 28 of 29 with a ₹1,26,000 residue. The live UAT report also records 28 PASS, 1 FAIL.
4. **F24.** Earlier 24 December updates record 18 of 18 (and the implementation matrix lists "F24 worker refresh: yes, 18/18"); the final round records it Blocked (missing column, no worker).
5. **F03 transferable figure.** The third update says April transferable ₹4,00,000; the live UAT report says ₹1,80,000 on a revised ₹7,80,000 line (after other movements); the expected figure is ₹2,00,000. All agree the worked example is not reproduced.
6. **Own-export download (D-12).** The live UAT report lists defect D1: the Project Manager and Administrator download another person's export (200). The role access matrix says a file made by one person cannot be opened by another (403). The final report says holders of planning:download may download, by design.
7. **F19 and F21 labels.** The final table groups them as "Close and isolation", but the scenario table defines F19 as Financial approvals and F20 as Month close.
8. **Dialog focus.** The UI quality report flags 42 of 182 checks (focus not moved into dialogs); the screen inventory and the final report say this is fixed (focus moves in, Tab stays inside, focus returns on close).
9. **Release conditions evidence.** The UI quality report says the panel was not rendered (code read only); the final report says read verified (6 rules), and `live-2/rc432-release-conditions.png` shows it. Several `final/` file names suggest dialogs or panels that the images do not show (section 9).
10. **Department financial access and limited users.** The screen inventory marks S27 "Closed to limited: no", while the role access matrix says the Marketing Head cannot open Department access and a department-limited person cannot reach access management.
11. **Earlier status tables.** The first sections of the final UAT report and of the implementation matrix list D-10 and D-13 as Blocked or "not built" and D-04 as "awaiting backend"; these are superseded by the final table. The finance user walkthrough still says amount-based approval levels and carry-forward caps or expiry are not available; they now are.
12. **Viewer access.** The older FP&A user guide describes the Viewer as read-only on most screens; since the default-deny change the Viewer sees "No department is assigned to you on this project" on every route.
13. **Group names.** The older FP&A user guide places Fund transfers under "Cash & treasury", Department access under "Controls" and Forecast history under "Forecasts"; the final screen inventory uses Bank and transfers, Configuration and access, and Cash flow and forecasts. This walkthrough uses the inventory.
14. **D-09 Marketing Head view.** An earlier update recorded the overview showing ₹1,20,00,000 with an empty budget list; the final round records list, utilisation and overview consistently empty for Cedar FY2026, with the intended scope still to be confirmed by the backend.

---

## 11. Sources

All in `construction_docs/fpna/`: `RC4_FINAL_SCREEN_INVENTORY.md`, `RC4_APPROVED_BUSINESS_DECISIONS.md`, `RC4_FINAL_UAT_REPORT.md` (section "Final RC4 stabilization (2026-12-24, fourth update)" is authoritative for status), `RC4_BUSINESS_POLICY_IMPLEMENTATION_MATRIX.md`, `UAT_LIVE_RESULTS.md`, `UI_QUALITY_REPORT.md`, `screens/*.md` (Annual planner reconciliation, Approval policies, Audit and reports, Billing and payment rules release conditions, Carry-forward and redistribution, Cash inflows, Department access, Financial insights). Supporting detail: `RC4_FINAL_KNOWN_LIMITATIONS.md`, `RC4_ROLE_ACCESS_MATRIX.md`, `APPROVAL_POLICY_USER_GUIDE.md`, `RC4_FINANCE_USER_WALKTHROUGH.md`, `FPNA_USER_GUIDE.md`, `F22_FINAL_VALIDATION.md`, `F24_FINAL_VALIDATION.md`.
