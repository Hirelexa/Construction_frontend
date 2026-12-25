# Approval policies (Financial planning > Configuration and access > Approval policies)

Source: `src/modules/crm/finance/fpna/screens/ApprovalPolicies.tsx`, `BudgetPolicies.tsx`. Operations: `rc432ListApprovalPolicies` and the policy create/act/validate/history operations, `rc432ListPolicyApprovers`.

## What it is for
Decides who must approve a transaction, by amount band. A policy applies to one kind of transaction (for example budget movement), within a project or department, for amounts above the minimum, up to and including the maximum.

## Who sees it
Anyone with the policy view permission sees the register, history and the preview. Only a person with `fpna_policy:manage` sees New policy, Edit, Activate and Retire. An account without access sees a plain "You cannot open ..." message, not an error.

## The amount rule (inclusive maximum, next band starts at the previous maximum)
- The minimum is not included; the maximum is included.
- An amount equal to a policy's maximum stays with that policy.
- To continue with another policy, start it at the previous maximum. An amount above the maximum belongs to the next band.
- No maximum means no upper limit.
- A scope covered by policies but with no band for the amount is refused when a transaction is submitted (a `policy_missing` refusal). The preview shows this as a gap.
- Use the preview panel to test a boundary amount.

## Register columns
Policy, Transaction type, Scope (one or every department; this or every project), Minimum, Maximum, Approval levels (count, routing, level names), Status (draft, active, retired, superseded), Effective, Version, Prepared by, and row actions (Edit, Activate or Retire, History). Filters: Transaction type, Status.

## New / Edit policy dialog
Fields: Policy name, Transaction type, Minimum amount (INR), Maximum amount (INR, optional), Department (optional), Applies to (this project only or every project), Approval levels (each has a name and an approver, chosen from the eligible approvers the server offers: people or roles who could decide that transaction type; Add a level / Remove), Routing (sequential or parallel), Minimum decisions required, Delegation allowed, Escalate after (hours, optional), Escalate to (optional), Effective from, Expires on (optional), Reason (required).
- Saving creates a draft. A new policy is saved only after the server's validation passes.
- Editing an active policy saves a new draft version; the active one stays in force until a different person activates the new one.
- Activation must be by a different person from the one who last edited it. A transaction keeps the version it was submitted under.
- The person who prepared a transaction is never one of its approvers.
- Nothing is suggested: the business sets every amount and approver.

## History drawer
Shows the versions and events of one policy.

## Preview panel
Inputs: Transaction type, Illustrative amount (INR), As of date, Department (optional). Shows which policy and levels would apply. It creates nothing.

## Unused-budget policies (same page)
Decide what may be done with unused budget. Allowed actions: carry forward, redistribute, transfer to another department, retain, surrender, lapse (reserve is also accepted by the backend). Optional limits: carry cap (INR), carry cap (percent of the line), a carry expires after N months, furthest month ahead, same fiscal year only, department. Saved as a draft; takes effect when activated by a person with the permission. Consumed, committed and reserved amounts never move.

## Known limits
- Unused-budget policies need budget view access; an account with only policy rights sees "You cannot open unused-budget policies" while the New button still shows (see UI_QUALITY_REPORT.md).
- With only retired policies in the data, Edit and Activate cannot be exercised.
