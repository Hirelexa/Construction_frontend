# RBAC test matrix

**Type of test: mocked transport / component tests unless a row says otherwise. No row was exercised against a real backend** (none was running). Permission keys are the ones the backend registers (`app/modules/auth/permissions.py`) and publishes through `planningPermissionCatalogue` (supplement 1, not yet called live).

Default roles on the backend: Administrator (every key), Project manager (every module key except `finance:reconcile`, `finance:close_period`, `sales:delete` and partner finance), Accounts (finance + the planning set below), Sales executive (sales, inventory, owners), Member (nothing organization-wide).
Note: Project manager holds **both** maker keys (`*:submit`, `billing:issue`) and checker keys (`*:approve`), so separation of duties for that role rests on the server's no-self-approval rule. The frontend does not (and cannot) enforce that; it is listed under "untested live".

## Navigation (test: `src/shared/layout/rbacMatrix.test.tsx`, passed)
| Item | Needs | Accounts | Approver-only | Sales executive |
|---|---|---|---|---|
| Management Overview | any of sales_planning:view, forecast:view, collections:view, payment_evidence:view, marketing_planning:view | shown | shown | hidden |
| Action Center | any of sales_planning:view, marketing_planning:view, payment_evidence:view, collections:view, refunds:view, planning:view | shown | shown | hidden |
| Sales Plans | sales_planning:view | hidden | shown | hidden |
| Marketing Projections | marketing_planning:view | hidden | shown | hidden |
| Customer Payments | any of payment_evidence/collections/loans/refunds :view | shown | shown (refunds) | hidden |
| Rolling Cash Forecast | forecast:view | shown | hidden | hidden |

## Route guards and tabs (mocked; passed)
| Check | Test |
|---|---|
| `/crm/sales/planning` blocked without sales_planning:view, open with it | spcfCredit |
| Finance tabs (Customer payments, Rolling forecast, Collection matrix, Scenarios) shown only with their keys | finance.test (4 tabs for a finance-only role) |
| Billing tab hidden without finance:invoice | spcfWorkflows |
| Payment rules page blocked without billing_rules:view or roles:manage | spcfWorkflows |
| Payment rules read-only with billing_rules:view; form only with billing_rules:create | spcfWorkflows |
| Management overview cards link only where the role may open the records (Cancellation rate link present, Available inventory link absent without inventory:view) | spcfCredit |

## Action buttons (mocked; passed)
| Action | Permission | Test |
|---|---|---|
| Submit billing batch | billing:submit | spcfWorkflows: shown with it |
| Approve / return billing batch | billing:approve | hidden for a submit-only role; shown for approver |
| Issue invoices | billing:issue | shown after approval for a role holding it; sent with its own Idempotency-Key |
| Return/reject needs a reason (≥3 characters) | — | spcfWorkflows |
| Reject a refund with a reason | refunds:approve | spcfWorkflows (request body checked) |
| Approve a refund | refunds:approve | disabled for a view-only role |
| Start a follow-up | collections:create | disabled without it |
| Submit proof | payment_evidence:create | disabled when the server access list lacks it |
| Save/submit sales plan | sales_planning:create / :submit | disabled by the server access list |
| Mark notification read | (none) | never calls an action endpoint |
| Payment submission verify / confirm_clearance / others | payment_evidence:verify / :confirm / :action | key mapping unit-tested; screen filter exercised only indirectly |

## Untested
- Any check against the real server (HTTP 403 handling, `planning-access` list, `planningPermissionCatalogue`).
- Cross-project isolation and organisation isolation (needs two projects on a live backend).
- Project-manager self-approval refusal.
- Export permission per kind (`EXPORT_PERMISSION` on the server) through the UI.
- Financial value visibility for roles without `finance:view` beyond hiding links.
