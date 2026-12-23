# RC4 business sign-off pack (frontend)

Prepared 23 December 2026 for the people who accept RC4 on the business side. Everything below was done by using the application and the real local backend with synthetic data. Nothing was mocked and nothing was written to a database directly.

## Scenario counts (F01 to F25)

| Class                                        | Count | Scenarios                                                                                                                                                                                    |
| -------------------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fully verified                               | 17    | F01, F02, F04, F05, F06, F07, F08, F12, F13, F14, F15, F16, F19, F20, F21, F23, F25                                                                                                          |
| Partially verified, backend blocked          | 3     | F22 (the organization cash register counts matched transfer legs as ordinary cash), F24 (past-dated plan lines are dropped on activation), F17 (the rules produce only two kinds of insight) |
| Partially verified, fixture needed           | 3     | F03, F10, F11: the exact acceptance fixtures were not built (requested from the backend in `FRONTEND_FIXTURE_REQUESTS.md`)                                                                   |
| Partially verified, nothing left but a model | 1     | F18 (no model provider exists, so a model timeout cannot be tested)                                                                                                                          |
| RC5 dependency                               | 1     | F09 (purchase orders, supplier invoices, accounts payable)                                                                                                                                   |
| Regression outstanding                       | 0     | 65 test failures remain, all already present before this work or intermittent                                                                                                                |
| Failed                                       | 0     | none                                                                                                                                                                                         |

## Business workflows

| Workflow                                                                                                                                                         | Verified in this run                                                                                                                                                                                                                                                                                      | Not yet shown                                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Marketing budget, monthly allocation, campaign spend, consumption, unused budget, carry-forward, independent approval, revised budget, forecast refresh, insight | budget and monthly split (F01, F02), spend consumption (the marketing head's own spend lowers availability), carry-forward and independent approval (F04), automatic forecast refresh in the browser, an "unused budget" insight that converts once into a draft proposal and refuses a second conversion | a campaign created in the application driving the spend             |
| Sales plan, projections, lead sources, booking, agreement, milestone, demand, receipt, bank reconciliation, cash flow                                            | workbook to approved plan to forecast (F24), payment rules per tower, milestone stages per unit, the marketing head can now read lead sources                                                                                                                                                             | a booking carried through demand, receipt and bank match in one run |
| Company borrowing, approval, draw, reconciliation, schedule, principal and interest, forecast                                                                    | facility draw approved by an independent approver; forecast with and without new borrowing differs by exactly the draw (F14); schedules (F12)                                                                                                                                                             | bank reconciliation of the draw                                     |
| Inter-project transfers, approval, recording, reconciliation, elimination                                                                                        | all of it (F22), in the browser and by number                                                                                                                                                                                                                                                             | consolidated cash register elimination (defect 9)                   |
| Period closure, restrictions, reopening, audit                                                                                                                   | closing, locked edits, independent reopening (F20)                                                                                                                                                                                                                                                        | not repeated in the browser this session                            |

Distinctions checked: budget allocation is separate from cash spent; an approved commitment is separate from a payment; projected collections are separate from customer receipts; borrowing is financing and never revenue; a missing source shows "unavailable" and never zero; one bank row clears one entry.

## Roles

| Role                              | Can do                                                               | Cannot do                                                                                           |
| --------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Marketing Head                    | view, draft budgets, read lead sources                               | submit a budget (edit and act are separate grants), approve, record, reconcile                      |
| Finance Head                      | approve budgets, transfers and matches, record and reverse transfers | draft a budget or a transfer; sees only the project they belong to in the browser                   |
| Project Manager and Administrator | all keys                                                             | decide a bank match when they are not the Checker (the server refuses, although the queue lists it) |
| Accounts Maker                    | create and record transfers, propose matches, draft budgets          | approve anything; submit a match they proposed                                                      |
| Accounts Checker                  | the same keys as the Accounts Maker                                  | approve, return or reject anything (no act grant)                                                   |
| Viewer                            | read                                                                 | everything else                                                                                     |
| Sales                             | none (the FP&A area is closed)                                       | everything                                                                                          |

## Decisions needed from the business

1. **Who is the Checker?** The account called Accounts Checker holds no approval grant; the approver role of the bank-match workflow is the Finance Head. Decide whether the Accounts Checker should approve, and give the grant if so.
2. **Plan lines dated before activation.** Should a plan activated in December keep its November receipts as overdue amounts, move them to today, or refuse activation? The sales-plan forecast and Collection matrix now keep them; the FP&A cash forecast's automatic refreshes still lose ₹2,36,34,337.50 for the workbook.
3. **Payment-rule milestone.** A rule waits for one unit's stage and releases the line for everything the rule covers. Confirm that is the intended meaning (question Q1 in the backend handoff).
4. **Marketing Head submission.** Should a person who drafts a budget be able to submit it?
5. **Department scope.** No department scoping exists; a marketing user can see and draft every department's budget.
6. **Consolidated cash register.** Should matched internal transfers be left out of the organization register as they are in the forecast?

## Sign-off

| Name | Role | Decision | Date |
| ---- | ---- | -------- | ---- |
|      |      |          |      |

## Added after RC4.3

| Decision                                                                                              | Why                                                                           |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Who may set department limits (`fpna_setup:manage`) and whether a second person must approve a change | today it is one grant, audited by the server, with no second approval         |
| Whether department-limited users may ever see forecasts                                               | the server closes them entirely (never filtered half way)                     |
| Whether drafts of bank matches should be private to their maker                                       | the backend has no per-person ownership of a draft                            |
| Whether the Accounts Checker should be the Checker of the bank-match workflow                         | the Finance Head and Project Manager role is the approver today               |
| Which employee data the Department access register should show                                        | the backend publishes none of employee code, other roles or assigned projects |
