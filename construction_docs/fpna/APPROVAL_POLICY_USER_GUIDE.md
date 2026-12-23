# Approval policy user guide

**Where:** Finance & Collections > FP&A > **Configuration and access** > **Approval policies** (`/crm/finance/fpna/approval-policies`). **Who:** an administrator holding `fpna_policy:manage` creates and activates policies; a person holding `fpna_policy:view` reads them and previews an approval path. No existing role holds these keys yet, so the business grants them explicitly. Like the other all-departments screens it is closed to a person limited to departments.

**Status of the contract.** The operations behind this screen are the backend's RC4.3.2 proposal. Until the backend serves them the screen's parts read "… is waiting for the server". The guide describes what the screen does when they are served.

## What a policy is

A policy decides, for one kind of transaction in a scope and for an amount range, which approval levels apply and how they are routed. **The business sets every amount, level and approver. Nothing is suggested or pre-filled and no limit is built into the application.** Until a policy is active, approvals follow the project's workflow as before (one level, any approver for any amount).

## The register

Columns: policy, transaction type, scope (department and project), minimum, maximum (no maximum means no upper limit), approval levels and routing, status (draft, active, retired, superseded), effective period, version, who prepared it. Filter by transaction type or status. A person without the manage grant sees no New policy, Edit, Activate or Retire button.

## Create or edit a policy

**New policy** (a draft; nothing takes effect yet). Fields: policy name; transaction type (budget creation, budget revision, budget movement, carry-forward, redistribution, transfer between departments, transfer between projects, bank reconciliation exception, loan facility, loan drawdown, prepayment, financing adjustment); minimum and maximum amount in rupees; department (optional); this project or every project; the approval levels (a name and an approver for each, in order); routing (sequential or parallel) and the minimum decisions required; delegation allowed; escalation after N hours to a person; effective from and optional expiry; a reason.

1. Fill the fields. The dialog tells you what is missing.
2. **Validate with the server.** It reports overlapping or conflicting policies, amounts no policy covers, circular routing, approvals no one could complete, and disallowed self-approval. **Save as draft** is enabled only after the server accepts the policy; changing any field asks you to validate again.
3. Approvers are chosen by person. Role-based approvers need a role lookup that the contract does not provide yet.

## Preview the approval path

Under the register, enter a transaction type, an illustrative amount and an as-of date (and optionally a department), then **Preview**. The server answers whether a policy covers the amount (covered, gap or conflict), the routing, how many decisions are needed, and each level's approvers, marking anyone who would not be eligible and why. **This creates no transaction and approves nothing.**

## Activate, retire and history

**Activate** (reason required) makes a draft take effect from its effective date; it must be done by a **different person** from the one who last edited it, and a policy with no independent eligible approver cannot be activated. A transaction keeps the version it was submitted under. An active policy is changed by creating a new version. **Retire** stops it applying to new transactions. **History** lists every version with its status, amounts, effective dates, who prepared and who activated it.

## Unused-budget policies

The same screen lists **Unused-budget policies**: allowed actions (carry forward, redistribute, transfer, retain, surrender, lapse), carry cap in rupees or percent, expiry in months, how many months ahead, same fiscal year only, department, validity. They are created as drafts, activated by a different person, and the server checks every unused-budget adjustment against the active policy.

## Who approves, and after approval

A policy changes only which approval path a transaction takes; it never approves a transaction. After activation, new submissions of that transaction type in scope and amount range follow the policy's levels. Other modules affected: Financial approvals (levels and approvers), budget movements, bank reconciliation exceptions, transfers and loan transactions.

## Verify

Use **Preview** with amounts inside each band, at the edges and outside; the coverage should read covered, covered, and gap respectively, and the approvers shown should be the ones the business configured.

## Common errors

| Message                           | Meaning and fix                                                                        |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| "Policies conflict"               | two policies overlap for the same type and scope; adjust the amount ranges             |
| "No policy covers this amount"    | there is a gap; add a policy or widen a range                                          |
| "Approvals no one could complete" | the only approvers include the preparer or are ineligible; add an independent approver |
| Save is disabled                  | validate first and fix what the server reports                                         |
| "waiting for the server"          | the backend does not serve policies yet                                                |
