# Budget adjustment user guide (carry-forward, redistribution, transfer, reserve, lapse, supplement)

**Where:** Finance & Collections > FP&A > **Budgets** group: **Budget utilisation** (find unused budget), **Carry-forward and redistribution** (propose), **Transfers and supplements** (between lines or more authority), **Financial approvals** (decide), **Revision history** (compare). **Who:** a maker (grants: create and submit movements) proposes; a checker (decide grant) approves. Nobody decides a movement they prepared. Choose the project and the financial year first.

## 1. Find the unused budget

Open **Budget utilisation**. Set From and To (both inclusive) and, if needed, Department, Cost centre, Category, Campaign. The **Unused budget by line** panel lists each department and category with: Revised authority, Paid, Unpaid (consumed), Open commitments and **Eligible unused**. Eligible unused is the sum of the server's own _transferable_ amounts above zero, so it already leaves out consumed cost, commitments and amounts reserved by pending movements. "Reconciles" confirms revised minus consumed minus commitments equals the server's available figure; "Differs from the server" means the figures disagree and must not be relied on. A month that is overrun is counted separately and contributes nothing.

## 2. Propose an adjustment

Open **Carry-forward and redistribution** (or **Transfers and supplements**). Fields:

| Field                        | Meaning                                                                                                          |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Kind                         | carry to next month; spread over remaining months; defer to a chosen month; transfer; reserve; lapse; supplement |
| Source line and month        | where the unused amount is today                                                                                 |
| Amount (₹)                   | up to what the server says can move (transferable)                                                               |
| Destination month(s) or line | where it goes; carrying past the end of the fiscal year is refused                                               |
| Reason                       | 3 to 1000 characters                                                                                             |

Click **Preview**. The preview shows the legs (minus at the source, plus at the destination), each month **before and after** with the new revised authority and the available balance, warnings, and a digest. Nothing is saved. Then **Create proposal** (a draft) and **Submit**. Retain and surrender are not movement kinds in the current contract and are not offered; a cap or expiry is not enforced (the business has not supplied one).

### Retain or surrender (RC4.3.2, awaiting the backend)

On **Carry-forward and redistribution**, below the proposal form, **Retain or surrender unused budget**: choose the line and month (only lines with a transferable amount are listed), the action (retain keeps the unused amount on its line as a recorded decision; surrender gives it up), the amount (up to what is transferable) and a reason. **Preview** shows the available balance before and after, whether the server allows it under the active unused-budget policy, and what blocks it (a cap, an expiry, a months-ahead limit). **Save as draft** keeps the previewed version; **Submit**, then a different person **Approve**, **Return** or **Reject**. No money moves, no bank transaction is created, and consumed, committed and reserved amounts are never touched. A retain leaves the annual total unchanged; a surrender reduces the department's authority.

### Policies, recommendations and reconciliation

- **Unused-budget policies** (Configuration and access > Approval policies): the allowed actions, a carry cap (amount or percent), an expiry, a months-ahead limit and same-fiscal-year-only. The business enters every value; none is assumed.
- **Budget recommendations** (Approvals and insights > Financial insights): rule-based suggestions with owner, evidence and expiry. **Prepare request** creates a draft that a person still approves; **Dismiss** needs a reason.
- **Monthly and annual reconciliation** (Budgets > Annual planner, with a budget open): original, pending adjustments, revised, consumed, committed and available for each month, the annual totals, and whether the annual authority is unchanged. Differences, if any, are listed in red.

## 3. Approval

The checker opens **Financial approvals** (it opens on Pending), reads the movement, and chooses **Approve**, **Return** or **Reject**, each with a reason. **Return** goes back to the maker: the returned movement offers **Submit** (resubmit) and **Cancel**; a movement has no edit operation, so a correction is a new corrected proposal when the amounts must change. **Reject** ends it and releases the reservation. A pending movement **reserves** the amount, so the same money cannot be allocated twice: a second proposal above what is left is refused ("only ₹8,00,000 can move").

## 4. After approval

The legs apply together. The source month's revised authority falls and the destination's rises; baselines are unchanged; the **annual authority is unchanged** (only an approved supplement or lapse changes it). **No bank or cash entry is created.** Budget utilisation, the CFO overview and the cash forecast use the revised figures. The movement stays in the adjustment list with its status and history.

## 5. Verify the result

Reopen Budget utilisation for the same range: the source month's _Revised_ falls by the amount, the destination's rises, the sum of the twelve revised months equals the annual budget, and Eligible unused reflects the move. On Revision history compare the versions.

Worked example (live, synthetic): a ₹1,20,00,000 budget (₹10,00,000 a month). Carry ₹2,00,000 from April to May: April ₹8,00,000, May ₹12,00,000, annual ₹1,20,00,000, no cash entry; a second proposal of ₹9,00,000 is refused; a rejected proposal releases its reservation; spread, defer, reserve and lapse each work on their own budgets (`fpna-d14-acceptance.mjs`, 23 of 23).

## Common errors

| Message or sign            | Cause and fix                                                                                                           |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| "only ₹… can move"         | the amount is more than what is transferable after reservations; reduce it or wait for a pending movement to be decided |
| "changed on the server"    | the budget or the movement changed since you opened it; reload and redo the preview                                     |
| stale preview              | you changed anything after previewing; preview again                                                                    |
| carry past the fiscal year | choose a month inside the year                                                                                          |
| no Approve button          | you prepared or sent it, or your role has no decide grant                                                               |
