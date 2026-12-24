# Annual planner: Monthly and annual reconciliation

Source: `AnnualReconciliation.tsx` (operation `rc432GetAnnualReconciliation`).
Shows, for one budget: original total, net adjustments, revised total, a badge "Annual authority unchanged / changed", the change from outside (external change) and the central pool balance when present, any differences the server lists, and a month table: Original, Pending adjustments, Revised, Consumed, Committed, Available.
Rule: "unchanged" means the external change is zero, so a surrender (authority moved to the pool) is not shown as a change from outside. All figures come from the server.
