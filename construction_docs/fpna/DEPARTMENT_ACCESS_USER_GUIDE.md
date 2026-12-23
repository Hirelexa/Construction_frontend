# Department access user guide (RC4.3.1, default-deny)

## The three states

On every project a person is in exactly one state. The server decides it; the screen only reports it.

| State                    | When                                                                       | What they see                                                                                                              |
| ------------------------ | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **All departments**      | their role holds the all-departments grant (`fpna_access:all_departments`) | every department and the screens that compare or combine departments                                                       |
| **Assigned departments** | one or more department assignments, for every project or for this one      | only those departments, and only the screens that work department by department                                            |
| **No department**        | neither of the above                                                       | nothing departmental: lists are empty, a direct link to a record is refused, and the screen says no department is assigned |

**An assignment opens a department; it never narrows anyone to "everything else".** A person with nothing assigned does not see everything. Removing someone's last assignment leaves them with nothing, not with everything. The all-departments grant belongs to a role; no screen in the application grants or removes it.

## What a person sees

- **No department:** one message, "No department is assigned to you on this project", whatever address they opened. No financial list is requested at all. Ask an administrator.
- **Assigned departments:** a banner on every screen names the departments ("Limited access. You see and prepare only Marketing on this project."). Budgets, movements, carry-forwards, use of budget, cash lines, insights and approvals are offered for those departments. Screens that compare or combine departments (forecasts and their history, scenarios, bank reconciliation, company facilities, revenue plans, fund transfers, month close, audit, organization views) are not offered, and a link to one says "This screen is closed to you".
- **All departments:** no banner, every screen their role allows.

The access answer is read again at every screen change, so an assignment taken away while someone has a screen open is noticed at their next click. If the answer cannot be read, the screen shows an error with Retry and nothing financial; it never assumes the person is unrestricted.

## Where to manage it

FP&A, Controls, **Department access** (`/crm/finance/fpna/department-access`). Opening it needs the financial setup view grant; assigning and removing needs the setup manage grant (`fpna_setup:manage`). A person who is limited, or has no department, cannot open it.

1. **Your own access on this project:** which of the three states you are in.
2. **People with a department assigned:** the register. Each row shows the person, the departments assigned, whether the assignment is for every project or this one, and when their access last changed. **Assign a department** adds one (you choose the person, the department and "Only this project" or "Every project"). You cannot assign yourself anything; the server refuses it too.
3. **Check a person's effective access:** look a person up (or use _Effective access_ beside a row) to see exactly what the server applies to them on this project: the state, the departments, every assignment with its project, the financial areas open and closed to them, and the **access change history** (who assigned or removed what, and when).
   - _No department assigned_ says that nothing departmental is visible and that the person is not unrestricted.
   - _All departments_ warns that the access comes from the person's role; assigning or removing a department here does not change it.
4. **Remove** an assignment from the effective-access panel. If it is the person's last one, the dialog says they will then have no departmental access at all.

## Employee register and access requests (RC4.3.2, awaiting the backend)

- **Employee register** (top of the screen): search by name or employee code, filter by department. Columns: employee code, name, department, designation, financial roles, assigned projects, effective scope (all departments, assigned departments, no department) and access status. It shows only what the access lookup returns; it is not an HR record. **Effective access** beside a person opens the panel below.
- **Organization-wide changes need a second person.** Assigning a department **for every project** is not applied at once: the server answers that approval is required, and the screen sends it as an **access request** with your reason. A _different_ person decides it in **Access requests** (Approve, Reject; the requester may Cancel). Approve is offered only where the server lists it, so you never see Approve on your own request or on a request about yourself. A project-only assignment still applies at once.
- **Request access** (manage grant) lets you send a request for a person, a department and one project or every project, with a reason.
- Until the backend serves these operations, both panels say they are waiting for the server and the older register below keeps working.

## What the screen cannot show

Until the employee register is served, the older register shows what the API publishes: people and departments by name only, without employee codes, other roles or assigned projects. A role that can manage access but cannot search people (today the Finance Head and the Accounts Checker) sees each person as "A colleague" until their name appears in a record, and can open _Effective access_ only from the register; searching for a person needs a role that can look people up. This is recorded for the backend in `BACKEND_DEFECT_HANDOFF.md`.

## Who decides

Assigning and removing is audited by the server (the change history). Nothing needs a second approval today; the grant `fpna_setup:manage` is the control. Whether that is enough is a decision for the business (`RC4_PENDING_BUSINESS_DECISIONS.md`, D-04).

## Checked in a real browser

`e2e/fpna-rc431-access-ui.mjs` (31 of 31) and `e2e/fpna-rc431-security-api.mjs` (43 of 43): nothing assigned, assignment from the register, two departments, removal of one and then the last, the page a person already had open, sign-out and another person's sign-in, Back and Forward, a closed screen by direct link, another project, self-grant. See `RC4_3_1_INTEGRATION_REPORT.md`.
