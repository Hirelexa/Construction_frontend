# Bank match maker-checker user guide (RC4.3, with draft ownership from RC4.3.1)

Finance & Collections, FP&A, Cash & treasury, **Bank reconciliation** (`/crm/finance/fpna/matching`) and Controls, **Financial approvals**.

## Who does what

| Step                                | Who                                                                                 | Grant                                   | What the server enforces                                                                                                                                  |
| ----------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prepare a draft match               | Accounts Maker                                                                      | `fpna_bank:match`                       | the bank row, the cash lines and the amounts are checked: account, side, amount, nothing cleared twice                                                    |
| Correct a draft or a returned match | **its owner** (the Accounts Maker who prepared it, or whoever it was reassigned to) | `fpna_bank:match`                       | refused for anyone else (403), in any other state, and when the version is stale (409)                                                                    |
| Send for approval, or withdraw      | **its owner** (a holder of `fpna_bank:assign` may also withdraw)                    | `fpna_bank:submit` (or `fpna_bank:act`) | the maker is not given `fpna_bank:act`                                                                                                                    |
| Reassign a draft or returned match  | a supervisor                                                                        | `fpna_bank:assign`                      | a reason is mandatory; stale version 409; the new owner must be able to prepare matches; never to oneself                                                 |
| Approve, return, reject             | Finance Head or the project's Checker role                                          | `fpna_bank:act`                         | the level of the project's approval workflow; **never anyone who prepared, corrected, held, assigned or sent the match, even after a reassignment** (403) |
| Track                               | everyone with `fpna_bank:view`                                                      |                                         | the match status, and the approvals queue                                                                                                                 |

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

## Who holds a draft (RC4.3.1)

- The Matches table has a **Held by** column for every match that is still open (draft, returned or submitted). The creator owns a draft until a supervisor reassigns it. A returned match stays with its owner.
- **Edit** and **Submit** are offered only to the owner. Another maker sees who holds the draft and a **History** button, and nothing else; the server refuses their correction or submission (403) in any case.
- **History** opens the full record of the match: Prepared, Corrected, Reassigned, Sent for approval, Withdrawn, Approved, Returned for correction or Rejected, each with who did it, who it was handed to and the reason, and when. Entries are final: none is ever changed or removed, and the versions only rise.
- **Reassign** (supervisors holding `fpna_bank:assign`) hands a draft or returned match to another preparer. The dialog asks for the new owner and a reason of at least three characters. The previous owner can no longer correct or send it; the new owner continues it. A match that is approved, submitted or cancelled cannot be reassigned.
- A preparer who also holds the decision grant is still refused approving their own match, and so is anyone who corrected, held or sent it.

## Limits to know about

- `fpna_bank:assign` is held only by the Administrator role in the synthetic organization, so reassignment is the one step in this guide that has not been run in a real browser session (the Administrator account was locked out by the sign-in limit during this run). The screen, the dialog and the refusals for everyone else are covered by component tests and by live checks; the success path is listed as BLOCKED in `RC4_FINAL_UAT_REPORT.md`.
- A person with no department, or limited to departments, has no access to bank reconciliation at all.
- The synthetic organization has one Accounts Maker, so the second maker in the ownership checks is the Project Manager, who also holds the match grant.

## Checked in a real browser

`e2e/fpna-rc431-ownership-ui.mjs` (37 passed, 6 blocked): draft, Held by, Maker B refused, two simultaneous corrections (one wins, one 409), a stale correction, return with a comment, correction, resubmission, approval, the full history, the preparer refused approving their own match, an independent approval.
