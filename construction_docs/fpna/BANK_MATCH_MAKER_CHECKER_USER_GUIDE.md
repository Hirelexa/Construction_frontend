# Bank match maker-checker user guide (RC4.3)

Finance & Collections, FP&A, Cash & treasury, **Bank reconciliation** (`/crm/finance/fpna/matching`) and Controls, **Financial approvals**.

## Who does what

| Step                                | Who                                        | Grant                                   | What the server enforces                                                                               |
| ----------------------------------- | ------------------------------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Prepare a draft match               | Accounts Maker                             | `fpna_bank:match`                       | the bank row, the cash lines and the amounts are checked: account, side, amount, nothing cleared twice |
| Correct a draft or a returned match | Accounts Maker                             | `fpna_bank:match`                       | refused in any other state and when the version is stale (409)                                         |
| Send for approval, or withdraw      | Accounts Maker                             | `fpna_bank:submit` (or `fpna_bank:act`) | the maker is not given `fpna_bank:act`                                                                 |
| Approve, return, reject             | Finance Head or the project's Checker role | `fpna_bank:act`                         | the level of the project's approval workflow; never the person who sent it                             |
| Track                               | everyone with `fpna_bank:view`             |                                         | the match status, and the approvals queue                                                              |

The buttons come from the server: a match lists exactly the actions the server will accept for the person looking at it, and the approvals queue lists a decision only to someone the workflow would accept. A button for something the server would refuse is not shown. Preparing or sending a match never approves it, and a payment is shown as cleared only after the approval.

## Statuses

draft, submitted, returned, approved, rejected, cancelled. The status column on the Matches table is the tracker.

## The workflow, step by step

1. **Choose the account and dates.** Unmatched bank rows list with their direction, amount and what is still unmatched.
2. **Match** on a row (Accounts Maker). The ERP records near that date list with what each still has to settle. Enter an amount against each record the row pays (a part-amount is allowed), give the reason, **Propose match**. The match is a draft; nothing is cleared.
3. **Edit** the draft while it is a draft or returned: change the amount of any part and give the reason for the correction. The screen reads each cash entry's current version just before sending, so a correction does not fail on a version that moved.
4. **Submit** (Accounts Maker, with a reason). The status becomes "submitted". Sending the same match again is refused, and the maker is offered no decision on it.
5. **Review** (Finance Head): Financial approvals lists "Bank match"; open it to see the proposal, who prepared it and its history. The decisions offered are **Approve**, **Return** and **Reject**, each with a reason (3 to 300 characters).
6. **Return** sends it back to the maker with the comment. The maker sees "returned", edits it, and submits again.
7. **Approve** clears the bank row against the cash lines. The approval actions disappear, the cash line reads "cleared", and the bank row no longer shows as unmatched.
8. **Audit:** every step (proposed, corrected, submitted, returned, approved) is recorded with who and when.

## Reversing an approved match

**Reverse** on an approved match proposes a compensating match, which is submitted and approved in the same way. The screen reads the bank row's and each cash entry's current version just before it sends the proposal, and keeps its dialog open with the server's message if the server refuses.

## Limits to know about

- Any person who may prepare matches may correct any draft: the backend has no per-person ownership of a draft (its own note). If drafts must be private to their maker, that is a backend change.
- A department-limited person has no access to bank reconciliation at all.
