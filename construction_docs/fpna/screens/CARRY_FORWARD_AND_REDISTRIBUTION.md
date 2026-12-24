# Carry-forward and redistribution

Source: `screens/CarryView.tsx`, `UnusedActions.tsx`, `BudgetPool.tsx`, `CarryBalances.tsx`. Operations: `rc432PreviewUnusedAction`, `rc432RetainUnused`, `rc432GetBudgetPool`, `rc432PreviewPoolRelease`, `rc432ListCarryBalances`, `rc432RequestCarryExtension`, `rc432DecideCarryExtension`.
Choose an Active budget first; the panels appear after that.

## Retain, reserve, surrender or lapse unused budget
Pick a Line and month (the list shows the transferable amount), an Action, an Amount (INR, not above the transferable amount) and a Reason, then Preview. The preview shows Allowed/Not allowed, available before and after, "Cash effect: none", the change to annual authority, the amount held in reserve and the central pool after, plus blockers.
| Action | Meaning (as shown on screen) |
|---|---|
| Retain | Record that the unused amount is kept, with a reason. No movement, nothing changes. |
| Reserve | Holds it in a reserve inside this budget. Annual budget unchanged. Needs approval. |
| Surrender | Gives it to the central budget pool: this budget's annual authority falls, the pool rises. Needs approval. |
| Lapse | Lets it expire: annual authority falls, nothing is credited to the pool. Needs approval. |
No money moves and no bank transaction is created. A different person approves a movement. Retain is recorded directly; the others are saved as an adjustment draft and decided by another person.

## Central budget pool and authority ledger
Shows pool balance and the amount available to release ("authority only; not cash"), and a ledger (Date, Entry, Amount, Effect on the pool, Department and month, Reason). A person with budget edit rights can release pooled authority to a line: Line and month, Amount, Reason, Preview, Save as draft. The draft is decided by a different person under Revision history. The pool is visible only to callers with all-department access.

## Carried budget and its validity
Columns: Line, Carried from to, Original eligible amount, Carried, Used, Reserved, Remaining, Valid until (days left, and the original date if extended), Expired (frozen), Status (Valid, Expiring soon, Expired: frozen, Closed), Expiry extension, Available action. Filter by Validity.
- Expired amounts are frozen budget authority, not cash paid and not expenditure. Only surrender is offered once a balance has expired.
- Ask for a later expiry (reason required, new date after the current one): possible only before expiry; a different person approves or rejects; nothing changes until then; expired authority is never revived.

## Known limits
A carry has a validity only when the unused-budget policy sets an expiry.
