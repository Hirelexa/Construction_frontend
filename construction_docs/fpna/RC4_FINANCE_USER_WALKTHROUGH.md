# Finance user walkthrough: the annual marketing budget and the cash around it

> **Reading this document:** sections are appended in date order and earlier sections are kept as history. Where they differ, the **latest dated section governs** (for example: approval maximum inclusive; distinct retain, reserve, surrender and lapse with a central pool; F22 28/29; F24 blocked as of the final round).


For a finance or marketing user who has never opened FP&A. It follows one marketing budget from creation to month-end close in eighteen steps. Every screen, field and result below is one that exists in the application and was exercised against the local synthetic backend; where something is **not available**, it says so in a "Not available" line. Amounts are examples (a ₹12,00,000 marketing budget), not policy: approval limits, carry-forward caps and similar rules are not in the application and are not assumed here (`RC4_PENDING_BUSINESS_DECISIONS.md`).

**Getting there.** Sign in, then open **Finance & Collections** in the sidebar, then the **FP&A** tab. Section groups run along the top of every FP&A screen, by business function: Financial overview, Budgets, Collections and payments, Cash flow and forecasts, Loans and financing, Bank and transfers, Approvals and insights, Period closure and reports, Configuration and access. Pick the project in the project switcher at the top first: budgets are per project. Choose the fiscal year in the header (the year starts in April).

**Who does what.** A **maker** prepares and submits (for example the Marketing Head or an Accounts Maker). A **checker** approves, returns or rejects (for example the Finance Head or Project Manager). Nobody can approve what they prepared; the server refuses it and the buttons are not shown. If you see a button, you may use it; if you do not, your role does not allow it.

**If you see "No department is assigned to you on this project"**, ask an administrator to assign your department; you will see nothing until then. If you see "Limited access", you see only your own department's budgets and cash, and the forecast screens are closed to you.

---

## Part A: the budget

### 1. Create the annual marketing budget

- **Where:** FP&A › Budgets › **Twelve-month grid** (Annual planner has a "New budget" button that opens it).
- **Who:** maker (grant: edit budgets).
- **Enter:** Budget name (for example "Marketing FY2027"); Owner (search a person); Month-end policy (approval, lapse, reserve or carry next). Add a line: Department (Marketing), Cost centre, Category, optional Campaign; Annual amount ₹12,00,000.00.
- **Click:** **Preview on the server**, read the twelve months it will store, then **Save as draft**. The preview is valid for 15 minutes; change anything after previewing and Save is disabled until you preview again.
- **Expected result:** a draft budget listed on **Annual planner** with status Draft. A draft is a proposal, not spending authority.
- **Downstream:** nothing is spent or reserved yet. It appears in Financial approvals only after it is submitted.
- **Not available:** an organization-wide budget (budgets are per project); a milestone-based distribution (the server returns no milestone snapshot to choose).

### 2. Distribute it over twelve months

- **Where:** the same Twelve-month grid, on each line.
- **Enter:** choose Distribution: **equal** (₹1,00,000 a month), **manual** (type each month; the months must add up to the annual amount), **percentage** (weights must total exactly 1), **seasonal**, **sales**, **history** (the screen can use that budget's recorded spending pattern) or **recommendation**. For seasonal, sales and history, choose a server snapshot.
- **Expected result:** the preview shows exactly what will be stored; an equal split of ₹100 over twelve months gives eleven months of ₹8.33 and a last month of ₹8.37, so nothing is lost to rounding. Weights that do not total 1, or months that do not add up, are refused with a message.
- **Downstream:** the monthly amounts become the baseline that Budget utilisation measures spending against.
- **Not available:** the recommendation basis is an insight a person reviewed; the server does not verify it.

### 3. Record the expenditure

- **Where:** in the module where the spend happens, not in FP&A. FP&A reads it. For marketing spend: Marketing, open the channel, **Add spend**. Contractor bills, expenses, payroll and loan interest are recorded in their own modules.
- **Enter:** the amount, date and channel or bill as that module asks.
- **Then check the mapping:** FP&A › Configuration and access › **Financial sources** shows which department, cost centre, category and campaign each source module feeds. A record with no mapping is **left out of budget use** and counted as unmapped, so map each source module you use.
- **Expected result:** after the next refresh the spend appears on **Budget utilisation** as consumed against the mapped line and month, and on **Cash outflows** as an entry with a stage.
- **Downstream:** it reduces Available on the line, may change the CFO overview "Consumed", and feeds the cash forecast.
- **Not available:** entering spend inside FP&A (the screens are read-only for entries); a campaign created in the application driving the spend was not shown end to end in testing.

### 4. Review unpaid liabilities

- **Where:** FP&A › Collections and payments › **Cash outflows**, and Budgets › **Budget utilisation**.
- **Do:** on Cash outflows, filter by **Stage** (for example invoiced or recorded, not cleared) and by Department; each entry shows what remains. On Budget utilisation, expand a row to see the records behind it.
- **Expected result:** a contractor bill that is claimed or certified shows as a commitment, an approved one as invoiced, a paid one as cleared. "Consumed" is cleared cash plus unpaid amounts that count as consumed.
- **Downstream:** unpaid amounts reduce Available even before they are paid.
- **Not available:** supplier invoices, purchase-order bills and other liabilities (these need procurement and accounts payable, which arrive in RC5). The screen shows them as "unavailable" with the reason, never as zero.

### 5. Review commitments

- **Where:** Budgets › **Budget utilisation** (column "Open commitments") and Collections and payments › **Cash outflows** (stage committed).
- **Do:** set From and To (both inclusive) and filter by Department, Cost centre, Category or Campaign.
- **Expected result:** **Available = revised budget − consumed − open commitments.** An overrun is shown in words with its month and a minus sign.
- **Downstream:** commitments reserve budget so the same money cannot be promised twice.
- **Not available:** purchase-order commitments (RC5); only contractor commitments exist today.

### 6. Identify unused budget

- **Where:** Budgets › **Budget utilisation**, then Approvals and insights › **Financial insights**.
- **Do:** read the **Available** and **Transferable** columns for the month you are closing. On Financial insights choose the forecast and month and **Analyse**.
- **Expected result:** an "underspend" (unused budget) insight, labelled "Calculated by rules", with its evidence and as-of date; confidence is shown as "not stated", never invented.
- **Downstream:** an insight is advice; nothing changes until a person acts on it.
- **Not available:** more than two insight kinds today (collection risk and underspend); a model-written explanation (no model provider is configured).

### 7. Initiate carry-forward

- **Where:** Budgets › **Carry-forward and redistribution** (or, from an insight, **Create a budget proposal**).
- **Who:** maker.
- **Enter:** Kind (carry to next month, spread over remaining months, defer to a chosen month, reserve, lapse); source line and month; amount ₹; destination month(s); a reason (3 to 1000 characters). Click **Preview**, read the signed legs, then **Create proposal** and **Submit**.
- **Expected result:** a movement waiting for approval. Pending movements **reserve** the budget, so the same amount cannot be allocated twice. Carrying past the end of the fiscal year is refused.
- **Downstream:** nothing in the budget changes until approval.
- **Not available:** any cap, expiry or size rule on carry-forward (decision D-14: the business has not set one, so none is enforced).

### 8. Request redistribution

- **Where:** Budgets › **Transfers and supplements**.
- **Enter:** Kind (transfer between lines or departments, or supplement); source and destination lines and months; amounts; reason. **Preview**, **Create**, **Submit**.
- **Expected result:** a transfer must net to zero; both sides must be allowed; an unbalanced draft is refused. A supplement is a request for additional authority.
- **Downstream:** only an approved supplement or lapse changes the annual authority; a transfer only moves it.
- **Not available:** a transfer between two projects of budget (a movement of **cash** between projects is step 14).

### 9. Independent approval

- **Where:** Approvals and insights › **Financial approvals** (it opens on Pending and "Only items assigned to me").
- **Who:** checker. The person who prepared or submitted it cannot decide it.
- **Do:** open the item, read the business impact on its own screen, choose **Approve**, **Return** or **Reject**, and give a reason (3 to 1000 characters). A **returned** item goes back to the maker, who corrects and resubmits.
- **Expected result:** one final decision with the reason preserved in the audit trail. Approving a **budget** and **activating** it are separate steps: activation makes it the year's spending authority.
- **Downstream:** an approved movement applies its legs atomically; an approved budget version is kept for ever.
- **Not available:** amount-based approval levels (decision D-13: today every subject has one level and any approver may approve any amount); seeing the assigned person on a queue row.

### 10. Review the revised budget

- **Where:** Budgets › **Budget utilisation** (Baseline, Approved movements, Revised) and Budgets › **Revision history**.
- **Do:** on Revision history choose the budget and two versions to compare.
- **Expected result:** the baseline stays what was approved (for example ₹10,00,000 a month) and the revised figure shows the movement (for example December ₹6,00,000 and January ₹14,00,000 after carrying ₹4,00,000). The comparison lists differences per line and month; the original approved version is unchanged.
- **Downstream:** utilisation, the CFO overview and the forecast use the revised figures.

---

## Part B: cash, borrowing and control

### 11. Review customer collections

- **Where:** Collections and payments › **Cash inflows**; Finance › **Collection matrix**; Collections and payments › **Revenue planning**.
- **Do:** on Cash inflows read "How collections are calculated" at the top (bank-cleared collections, projected collections from the latest forecast, outstanding receivables by booking, the sales plan's planned receipts by month and stage). Open a booking to see its payment schedule: contract value, demanded, cleared, outstanding, each stage with its due date. Choose "Collected through" a month to total the planned receipts. On Collection matrix read the monthly receipts by stage (booking, agreement, construction-linked).
- **Expected result:** planned, demanded and cleared amounts are shown apart, never filled from one another.
- **Downstream:** collections feed the cash forecast and the CFO overview.
- **Not available:** recognized revenue (no accounting source, so it always reads "unavailable" with the reason); a construction-progress percentage (the server does not supply one).

### 12. Review borrowing and repayment

- **Where:** Loans and financing › **Company facilities**, **Debt schedule**, **Lenders**.
- **Do:** open a facility to see sanction, terms, draws, repayments and fees. On Debt schedule choose the facility to read its schedule, or enter amount, rate, term, moratorium and method to simulate (a simulation is labelled indicative and saves nothing).
- **Record a draw or repayment (maker):** Company facilities › the facility › record an event (kind, date, principal, interest, fees, bank reference) with evidence. Evidence must pass the file scan first; a draw above the sanction is refused.
- **Expected result:** sanctioned, drawn, undrawn and outstanding shown apart; borrowing is **financing, never revenue**.
- **Downstream:** debt service enters the cash forecast; new borrowing can be included or excluded when you run a forecast.
- **Not available:** broken-period interest conventions (the server refuses rather than invent one).

### 13. Bank reconciliation

- **Where:** first import the statement on Finance › **Reconciliation**; then Bank and transfers › **Bank reconciliation**.
- **Who:** maker prepares; checker decides.
- **Do:** choose the Bank account and dates (From and To inclusive). On an unmatched bank row click **Match**, enter the amount against each ERP record the row pays (part amounts are allowed), give a reason, **Propose match**. Use **Edit** to correct a draft or a returned match (only the person holding the draft sees Edit), then **Submit**. The checker decides in Financial approvals.
- **Expected result:** the Matches table shows status and **Held by**; **History** lists prepared, corrected, sent, returned and approved with who and when. Approval clears the bank row against the cash lines exactly once; the unmatched amount becomes ₹0. **Reverse** an approved match with a reviewed compensating match.
- **Downstream:** the cash entry shows cleared; month close checks for unmatched rows.
- **Not available:** reassigning a draft to another preparer is built but needs the reassign grant, which only the Administrator role holds today (decision D-06); statements are not imported on this screen.

### 14. Internal fund transfers

- **Where:** Bank and transfers › **Fund transfers**.
- **Who:** maker creates; an independent approver of the source project decides; the person who confirms with the bank records it.
- **Enter:** destination project; from account (this project); to account (of the destination); amount; transfer date; reference (unique); purpose and reason; optional evidence. The server **previews** first: a same-project transfer, another project's account or a closed month blocks saving, and it shows each project's cash effect and the organization net (always ₹0.00).
- **Then:** **Submit**; the approver **Approves**; the recorder **Records** the bank movement; the Accounts Maker proposes a bank match for each leg on each project's Bank reconciliation and each project's checker approves it. **Reverse** (after both matches are reversed) by someone other than the maker and the recorder.
- **Expected result:** an approved transfer plans a cash-out in the source project and a cash-in in the destination; each project's own cash flow shows its own leg; the organization forecast is unchanged.
- **Downstream:** source and destination registers show the legs labelled "Internal transfer".
- **Organization totals:** the organization cash register and overview leave an eligible matched internal pair out of external inflow and outflow, and keep both legs for audit (to see every leg use the project register, or the organization audit listing). Verified with a fresh transfer through approval, recording, matching and reversal (`F22_FINAL_VALIDATION.md`).
- **Not available:** the application never sends the money (it records and controls the movement, never a bank instruction).

### 15. Consolidated cash flow

- **Where:** Cash flow and forecasts › **Consolidated forecast**. Needs the organization grant; set Scope to "Organization" in the header.
- **Do:** set Reserve and Opening source, **Run both forecasts** (with and without new funding), wait for the worker, select a project row to see its months.
- **Expected result:** project-wise cash in and out, department budget use and funding gaps; the transfer panel lists each transfer as "Shown as a leg" until both legs are matched and "Left out (matched)" afterwards; a project the forecast left out is named in a warning; missing values read "—", never ₹0.
- **Downstream:** none (read only).
- **Not available:** a consolidated view for a person who is department-limited; the Consolidated screen was not run from every project (organization forecasts are stored under one project).

### 16. Historical forecast comparison

- **Where:** Cash flow and forecasts › **Forecast history**.
- **Do:** choose the kind (Cash flow forecasts, or Sales-plan collection forecasts), tick **two** snapshots, **Compare the two selected**. Open a snapshot to see how it was made, its as-of date, source fingerprint and assumptions; **Recalculate** (confirmed) makes a new snapshot and never changes the original.
- **Expected result:** the server's flags (same cutoff, scenario, source records, calculation version; "Unknown" for an older snapshot), the figures that differ, and **Month by month**: opening, customer collections, other receipts, financing, operating, loan repayments, interest, closing, each with variance amount and percentage (no percentage where the earlier figure is zero). Historical snapshots are labelled Historical; rolling ones Rolling.
- **Downstream:** none; nothing is recalculated from current data.
- **Not available:** marketing expenditure and contractor expenditure separately (the stored forecast keeps one operating outflow); a snapshot made before versions were kept shows "Version unknown" and nothing is guessed.
- **Historical against rolling:** a snapshot as of a past date keeps its cutoff through every automatic refresh (verified: the workbook's eight months stay exact after the worker refreshes); a forecast as of today is Rolling and reads today's register, so overdue amounts move to today. What a rolling forecast should do with plan dates before today is still a business decision (D-02).

### 17. Financial insights

- **Where:** Approvals and insights › **Financial insights**; the CFO overview links to it.
- **Do:** choose Forecast and Month, **Analyse**; then **Mark reviewed** or **Dismiss** (with a reason), or **Create a budget proposal** (opens a preview; nothing is saved until you submit it, and then it follows maker-checker).
- **Expected result:** each insight cites its sources and as-of dates, marked "Calculated by rules"; an expired suggestion cannot be converted; a second conversion is refused.
- **Downstream:** a converted proposal appears on Carry-forward or Transfers for approval.
- **Not available:** the other insight rules (only collection risk and underspend exist), model-written insights.

### 18. Month-end closure

- **Where:** Period closure and reports › **Month close**; first clear Period closure and reports › **Budget reconciliation** exceptions.
- **Who:** maker prepares; independent checker approves; reopening needs an independent approval.
- **Do:** choose the Month, **Prepare close**. Read the **blockers** (open exceptions, unmatched bank rows, a missing opening balance feed) and use each one's fix link. Add a note (3 to 1000 characters), **Submit**; the checker **Approves**.
- **Expected result:** a premature close is refused; a clean month closes; after closing, any change dated in that month is refused ("locked period"). **Request reopening** returns the month to draft after an independent approval; the original snapshot is kept.
- **Downstream:** closed months lock budgets, bank matches and transfers dated in them; the closing snapshot feeds the audit trail and reports (Period closure and reports › **Audit and reports**, where a report can be prepared as Excel or CSV by roles that hold the export grant, and downloaded by roles that also hold the download grant).
- **Not available:** closing a month that has no opening balance feed.

---

## Quick reference: what to do when a button is missing

| You see                             | Reason                                                                             |
| ----------------------------------- | ---------------------------------------------------------------------------------- |
| No Approve, Return or Reject        | your role cannot decide, or you prepared or sent the item                          |
| No Submit                           | your role has no submit grant, or the item is not in a state that can be submitted |
| No Edit on a bank match             | you do not hold the draft (see **Held by**)                                        |
| No Reassign                         | your role has no reassign grant                                                    |
| Download disabled on a report       | your role may prepare reports but not download files                               |
| A screen "closed to you"            | you are limited to departments; it compares or combines departments                |
| "No department is assigned to you"  | nothing is assigned to you on this project                                         |
| A figure shows "—" or "unavailable" | the source is missing; the screen never fills it with zero                         |

## Update 2026-12-24

Steps that use RC4.3.2 screens (employee register, collections by original date, classification, prepared reports, recommendations, annual reconciliation) now read live data. The approval policy steps need an account with `fpna_policy:view` or `manage`; until one exists they cannot be walked through and show "You do not have access to this screen".

## Update 2026-12-24 (second)

The reassignment steps were repeated with a dedicated Supervisor and Maker B on Cedar (25/25). The approval policy steps work on the screen up to choosing approvers; that field cannot be filled by the policy administrator until the backend allows a people lookup, so those steps are not yet walkable from the screen.

## Update 2026-12-24 (third)
Carry-forward now shows each carried amount's validity (valid until, remaining, expired and frozen), and retain and surrender previews state their effect on the annual budget. Policy steps remain blocked at choosing approvers.
