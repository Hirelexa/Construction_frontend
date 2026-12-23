# RC4 to RC5 readiness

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
