# RC4 to RC5 integration dependencies (Procurement and Accounts Payable)

Written 23/12/2026. **RC5 is not implemented in this session.** This lists what the RC4 and RC4.1 screens already show as _unavailable_ because procurement and accounts payable do not exist in the ERP, and exactly what RC5 has to supply so each of those places can show real figures without changing the RC4 screens' rules. Sources: the live `rc41ListSources` answers, `RC4_runtime/source-coverage.md`, `RC4_runtime/remaining-gaps.md` (proposed APIs; none is agreed or built), and the screens in `FPNA_SCREEN_INVENTORY.md`.

**F09 stays explicitly BLOCKED** until a procurement source exists. The contractor lifecycle (claimed → certified → approved → paid) is verified as an equivalent only; it is not procurement coverage.

## 1. What RC4 shows today, and where

| Where                                                   | What it shows now                                                                                                                                                                   | Source flag                   |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| S01 CFO overview                                        | coverage banner lists `procurement`, `supplier_payment_schedules`, `vendor_invoices` unavailable; actual outflow and open commitments carry no supplier figures                     | `unavailable`                 |
| S06 Budget utilisation                                  | no purchase-order commitments; no supplier-invoice consumption; vendor payments appear only if entered as expenses (free-text payee)                                                | unmapped modules are left out |
| S12 Cash outflows                                       | no `purchase_order`, `supplier_invoice` or `vendor_payment` entries                                                                                                                 | –                             |
| S15 Bank reconciliation                                 | a bank debit can be matched only to an expense, contractor payment or other existing record                                                                                         | –                             |
| S17 Rolling cash flow, S17b Consolidated, S18 Scenarios | forecast coverage marks `procurement`, `supplier_payment_schedules`, `vendor_invoices`, `other_liabilities` unavailable and never counts them as zero; the freshness bar lists them | `unavailable`                 |
| S19 AI insights                                         | no supplier concentration, payable ageing or late-payment insights                                                                                                                  | –                             |
| S20 Financial approvals                                 | no purchase-order, supplier-invoice, supplier-change or vendor-payment subjects                                                                                                     | –                             |
| S21 Month close                                         | no payables check, no goods-received-not-invoiced check                                                                                                                             | –                             |
| S22 Audit and reports                                   | no payables ageing or supplier statement export                                                                                                                                     | –                             |
| S25 Financial sources                                   | the three sources above, with the dependency text (missing entities, APIs, workflow, recommendation)                                                                                | `unavailable`                 |
| F09 acceptance                                          | blocked                                                                                                                                                                             | –                             |

## 2. What RC5 must supply, per area

Money rules stay as in RC4: decimal strings with two places, half-up rounding, `YYYY-MM` for months, inclusive date ranges, `Idempotency-Key` on every POST, `expected_version` on every change, maker and checker kept apart, `409 locked_period` for a closed month, `404` for another project, `403` for a missing grant, and nothing initiated at a bank by the system.

### 2.1 Procurement (purchase orders)

Data the screens need for each purchase order: `id`, `version`, `status` (draft, submitted, approved, issued, partly received, closed, cancelled), supplier (`id`, name), project, department / cost centre / category (and optional campaign) so it maps to a budget line, line items (item, quantity, unit rate, tax, delivery date), total, currency INR, payment terms, expected delivery and payment dates, amendments with versions, approval id and the actions the caller may take, source references for evidence.

- **Budget check at submit:** the available budget of the line, read from `rc4ListUtilization` (`available`, `transferable`), shown beside the form; an over-budget order is refused or routed.
- **Commitment rule (from the backend plan):** an approved order is an open commitment on its line (`open_commitments`), reduced by approved invoice value (not by receipts alone); a cancelled or closed order releases the remainder.
- **Frontend consequences:** S06 shows the commitment once with its source; S12 gets a stage `committed` entry per order; S25 changes `procurement` from unavailable once the source reports records; a new mapping module `purchase_order` appears in the source-mapping screen (S25) and in `Rc41Mapping.module`.

### 2.2 Goods receipts

Receipt id, order and line, quantity received, date, receiver, evidence; partly received orders. Used for three-way match and for "received, not yet invoiced" in Month close.

### 2.3 Supplier master

`suppliers`: name, tax identifiers, bank details with maker-checker change, status, contacts. Today there is no supplier master (only contractors and the lender master). The frontend needs a supplier picker (names, never ids) in the same style as the lender picker.

### 2.4 Supplier invoices (payables intake)

Invoice id, version, supplier, order and receipt links, invoice number and date, lines, tax, TDS, retention, total, due date (from terms), status (draft, submitted, matched, approved, rejected, disputed), match result and tolerances, duplicate detection (supplier + number + amount + date), evidence file (a new upload purpose `supplier_invoice` that goes through the same file scan).

- **Posting rule:** an approved invoice is a payable and consumed budget; it moves the amount from commitment to consumed with no double count (obligation key per invoice).
- **Frontend consequences:** S06 consumed and `unpaid_in_consumed`; S12 stage `invoiced`; S17 forecast `vendor_invoices` becomes complete; S21 close check "invoices in the month".

### 2.5 Accounts payable and vendor settlement

Payables with ageing (invoice, due, paid, balance, bucket); vendor payments with allocations to invoices, partial settlement, advances, reversal; payment runs. Maker proposes, checker approves; the system never moves money.

- **Bank match:** a new reconciliation kind `vendor_payment` (proposed) so one payment is one record, not an expense copy; the S15 match form then lists open payments as match targets with their version from the cash state (`rc41GetCashState`).
- **Forecast:** `supplier_payment_schedules` complete from due dates; each obligation appears once in RC4 cash (one obligation key per invoice).

### 2.6 Cross-cutting

- **Approval subjects** to add to S20 and `approvalSubjects.ts`: `purchase_order`, `supplier_invoice`, `vendor_payment`, `supplier_change`, each with the same decision bar (action, reason, version, approval id).
- **Permissions (new, to be named by the backend):** view / create / act per area, kept apart from the existing `fpna_*` grants; the role catalogue in Administration must list them with plain labels and a sensitive-key badge.
- **Evidence purposes:** `supplier_invoice`, `delivery_note`, `payment_advice`, all private, scanned, per-purpose grant.
- **Period lock:** each new table needs the `fpna_assert_open` trigger so a closed month refuses changes (409 `locked_period`).
- **Notifications and Action Center:** pending approvals and overdue payables as Action Center items.
- **Contract:** an RC5 OpenAPI document (hash pinned like RC4), response schemas for every list (cursor pages), error codes from the RC4 set, and `x-permission` on every operation.

## 3. Screens RC5 will add (names only; nothing is built)

Suppliers (list, form); Purchase orders (list, form with line grid and budget-availability panel, approval); Goods receipts (entry); Supplier invoices (entry with evidence upload, match view, exceptions queue); Payables ageing; Payment proposals and approval; Supplier statement. Each follows the RC4 pattern: breadcrumb, filters on dates / status / dimension, cursor paging, decision dialog with a required reason, "—" for unknown figures.

## 4. What unblocks F09 and when it can be re-run

1. Purchase order → approved bill → partial payment must be creatable through the RC5 APIs with a cost centre and category that map to a budget line.
2. A source mapping for the new modules.
3. Then F09 can be executed as written: ₹10 lakh order, ₹6 lakh invoice, ₹4 lakh cleared → ₹4 lakh actual, ₹2 lakh invoiced outstanding, ₹4 lakh open commitment, ₹6 lakh remaining expected outflow, checked on S06, S12, S17 and S25.

## 5. Not part of RC5 (for completeness)

Revenue recognition (policy, events, accounting periods), the general ledger and a partial-match model for loans are separate proposals in `remaining-gaps.md`; they are not required to unblock F09.
