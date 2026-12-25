# Cash inflows: Collections by original date, and By classification

Source: `CollectionDates.tsx`, `ClassifiedCash.tsx` (operations `rc432ListCollections`, `rc432ListClassifiedCash`).

## Collections by original date
The original planned date stays as planned (taken from the plan, else the contract; if neither exists it is shown as unavailable). The expected date is where the rolling forecast now expects the money: the later of the planned date and the as-of day, plus any scenario delay. Also shown: actual received date and bank-cleared date. Filters: As of date, Show (all, Overdue customer debt, Behind plan, Open, Cleared). Overdue applies only to a demand already raised; a projection past its date is "behind plan".

## By classification
Filters: Transactions (external only, all including internal transfers, internal transfers only, financing, ...) and Narrow to (unmatched transfers, reversed). Columns: Reference, Classification, Transfer reference, Stage, Amount, Remaining, Due, and whether it is excluded from consolidated reports (a matched internal transfer is excluded).
