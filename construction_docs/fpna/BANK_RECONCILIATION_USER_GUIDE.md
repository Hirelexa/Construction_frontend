# Bank reconciliation user guide

Finance & Collections, FP&A, Cash & treasury, Bank reconciliation (`/crm/finance/fpna/matching`). This is the RC4.2 workflow as it works today. The RC4.3 maker-checker screens are added when their contract is published (`RC4_3_INTEGRATION_REPORT.md`).

## Before you start

Bank statements are imported on the existing Finance reconciliation screen (a CSV with date, description, debit, credit, balance). The Bank reconciliation screen then lists the rows still unmatched for the account you choose and the date range you set (inclusive dates).

## Who does what

| Step                                                                 | Who                                                                                                                                                            | Grant                            |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| See rows and matches                                                 | anyone with bank view                                                                                                                                          | `fpna_bank:view`                 |
| Propose a match (one row to one or several cash entries, or a split) | Accounts Maker                                                                                                                                                 | `fpna_bank:match`                |
| Submit the match for approval                                        | today a holder of `fpna_bank:act` (the Finance Head, the Project Manager); an Accounts Maker cannot send their own match until the backend adds a submit grant | `fpna_bank:act`                  |
| Approve, return or reject                                            | the Checker role of the project's bank-match workflow (the Project Manager and the Finance Head in the synthetic projects), never the person who submitted     | `fpna_bank:act`                  |
| Reverse an approved match                                            | a compensating match, proposed, submitted and approved the same way                                                                                            | `fpna_bank:match`, then as above |

Preparing or submitting a match never clears anything. A payment is cleared only after the approval, and the screen shows it as cleared only when the server says so.

## Steps

1. Choose the account and dates. Unmatched bank rows list with the direction, amount, what is still unmatched and a masked reference.
2. **Match** on a row. Pick the ERP entries it settles and the amount of each; a partial amount is allowed. Save: the match is a draft.
3. The Finance Head (or Project Manager) opens the match in the Matches list and chooses **submit**, with a reason.
4. The approver opens Financial approvals, finds "Bank match", opens it, and chooses **Approve**, **Return** or **Reject** with a reason (3 to 300 characters). If the server says the person is not the Checker, the message appears in the dialog and nothing changes.
5. After approval the bank row shows nothing left unmatched and the ERP entries show as cleared.

## Transfers between projects

A recorded transfer has two legs, one on each project's bank account. On the transfer screen, **Reconcile** proposes a match for each leg; each project's own approver decides its match on that project. When both are approved the transfer reads "Reconciled".

## What can go wrong

- "The bank row changed since you opened it" or "A cash entry changed": reload and try again. Reversing an approved match from this screen is refused today because the current versions it needs cannot be read (backend defect 8).
- A stray bank row that matches nothing stays on the list as unmatched; it is never matched automatically.
