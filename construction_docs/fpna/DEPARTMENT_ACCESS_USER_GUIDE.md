# Department access user guide (RC4.3)

## What a department limit is

A limit narrows a person's financial view to some departments. One row is one person and one department, optionally on one project. A person can have several rows (all apply). A person with **no row is not limited** (they see everything their role allows). A person whose rows are all for other projects sees nothing on this project. A person who holds the **all-departments grant** is never limited, even if a row exists.

## What a limited person sees

| They see and prepare                                                                                                                                                                                                                                                    | Closed to them (the server answers 403)                                                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| budgets whose every line is theirs, their movements and carry-forwards, use of budget, the dashboard figures for their lines, cash lines coded to their departments, insights about their lines, their approvals, lookups of their departments, budget and cash exports | forecasts and forecast history, scenarios, bank reconciliation, company facilities and debt, revenue plans, fund transfers, month close, exceptions, audit, organization views |

The screens do not offer what is closed; a link to one says "This screen is closed to you" and names the departments the person is limited to. A banner on every screen says "Limited access" and lists them. The browser never filters departments itself: every answer comes from the server, which filters or refuses.

## Where to manage it

FP&A, Controls, **Department access** (`/crm/finance/fpna/department-access`). Anyone who can open FP&A setup sees it; adding and removing a limit needs the financial setup grant (`fpna_setup:manage`).

1. **Your own access on this project:** whether you are limited, to which departments, or whether you hold the all-departments grant. This is the server's answer for you.
2. **Look up a person** to list that person's rows, or leave it empty to list everyone's.
3. **Add a limit:** choose the person, the department and "Every project" or only this project. Adding narrows a person; it never gives access. You cannot change your own access.
4. **Remove** a limit: the person is no longer limited by that row; with no rows left they see every department again.
5. Under the list, a plain sentence says what the rows mean for the person you looked up, including "Not limited" when there is no row (with the warning that the all-departments grant also overrides any row).

## What the screen does not show

The backend does not publish a person's effective access from their role, their employee code, their other roles or their assigned projects, so the screen shows only the rows and your own access. If you need the full picture for another person, ask the person to open this screen (they see their own answer).

## Who approves what

Setting or removing a limit is audited by the server. Nothing needs a second approval today; the grant `fpna_setup:manage` is the control, and it is a decision for the business (see `RC4_BUSINESS_SIGNOFF.md`).
