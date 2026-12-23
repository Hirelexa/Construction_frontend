# Accounts user guide (Accounts Maker, Accounts Checker, Accounts Supervisor, Finance Head)

## Roles

| Role                | Does                                                                                                                                                 | Cannot                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Accounts Maker      | prepares bank matches, corrects drafts they own, sends them; creates and submits fund transfers; drafts budgets and movements                        | approve anything; correct someone else's draft                   |
| Accounts Checker    | decides routine bank matches and transfers independently; may reassign a draft (the reassign grant); manages department access                       | approve a match they prepared, corrected, held, assigned or sent |
| Accounts Supervisor | the role that reassigns drafts with a reason (in this environment the Accounts Checker holds the grant; a separate Supervisor role is to be created) | approve a match they reassigned                                  |
| Finance Head        | decides escalations and approvals; reverses transfers (neither maker nor recorder)                                                                   | decide what they prepared                                        |
| Administrator       | has no automatic approval authority                                                                                                                  |                                                                  |

## Bank reconciliation (Bank and transfers > Bank reconciliation)

1. Import the statement on Finance > **Reconciliation**; return to FP&A.
2. Choose the **Bank account** and dates. **Unmatched bank rows** show date, direction, amount, what is still unmatched and the masked reference.
3. **Match** a row: enter an amount against each ERP record it pays (part amounts allowed), a reason, **Propose match** (a draft; nothing clears).
4. **Matches table:** status, **Held by**, Edit and Submit (owner only), **History**, and **Reassign** (supervisor only).
5. **Edit** while the match is a draft or returned; **Submit**; a checker decides in Financial approvals.
6. **Reassign:** choose the new owner and give a reason (3 characters or more). The previous owner cannot correct or send it afterwards; the new owner continues. The history records who handed it to whom and why.
7. **After approval:** the bank row and cash entry clear once; the unmatched amount is ₹0; **Reverse** with a compensating match if needed.

**Not available:** a separate register of bank statement lines with value date, bank reference and pending duration columns (the unmatched list shows what the server returns), an eligible-entries "workbench" with suggested matches and supporting documents, and bulk reassignment. These are not in the contract.

## Fund transfers (Bank and transfers > Fund transfers)

Create (destination project, accounts, amount, date, unique reference, reason), preview (organization net is ₹0.00), submit; an independent approver of the source project approves; the person who confirms with the bank records it; each leg is matched on its own project's Bank reconciliation; reverse only after both matches are reversed. Each project's register shows its leg labelled "Internal transfer"; the organization external totals never include a matched pair; the legs remain listed for audit (Cash inflows or outflows, scope Organization, Source module `fpna`).

## Verify

The transfer reads Reconciled; Birch out and the destination in each change by the amount; reversal restores them.

## Common errors

| You see                       | Fix                                                             |
| ----------------------------- | --------------------------------------------------------------- |
| 403 on Edit or Submit         | the draft is held by someone else; ask a supervisor to reassign |
| 409 "changed on the server"   | reload; the bank row or cash entry version moved                |
| Download disabled on a report | your role may prepare but not download; ask an administrator    |

## Reports you prepared

Audit and reports > **Your prepared reports** (RC4.3.2): each report you prepared with its format, scope, when it was generated, when the file expires and its status. **Download** appears only when the server says you may download that file now; an expired file says so, and a withdrawn access shows the reason instead of a button. You never see other people's files. (Until the backend serves the list the panel says it is waiting for the server; preparing and downloading from the panel above still work for roles holding both grants.)
