# Department financial access

Source: `screens/DepartmentAccess.tsx`, `EmployeeRegister.tsx`. Operations include `rc432SearchPeople` and the access request operations.

## What it is for
Shows which departments each person may see and prepare financially, and lets an authorized person assign a department or request an organization-wide one.

## Panels
1. Your own access on this project: all departments (a role grant, not changed here), assigned departments only, or no department.
2. Employee register: search by name or employee code, filter by department; "Effective access" beside a person opens their effective access. Only people you are authorized to administer are listed.
3. Access requests: filter by status (pending, approved, rejected, cancelled, all). "Request access" opens a dialog.
4. People with a department assigned: "Assign a department" (Person, Department, Applies to this project only or every project, Reason).
5. Check a person's effective access.

## Rules
- An organization-wide (every project) change is not applied until a different person approves. Nobody approves their own request or one that gives themselves access.
- Request dialog: Person, Department, Reason (all required); sent for a different person to decide.
- Which screens a person opens also depends on their financial permissions.

## Known limits
A role that cannot search people finds no one in the lookup; use Effective access from the register.
