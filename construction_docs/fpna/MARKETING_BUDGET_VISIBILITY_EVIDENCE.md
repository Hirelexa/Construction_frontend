# Marketing Head: budget values visible, budget register empty (evidence for the backend)

Synthetic data, local backend, 23 December 2026. Project Cedar (synthetic) `aa3f7a34-0e23-4989-ad4e-b1b13823fc86`, fiscal year from 2026-04-01, one active budget `061bc081-e500-4072-95ec-58709d1d3acf` with three lines in three departments. Marketing Head: limited to the department "Marketing (synthetic)". Finance Head: all departments.

## Same project, user, fiscal year, status and pagination

| Request (all `GET /projects/{cedar}/fpna/…`)                               | Marketing Head                                                          | Finance Head                               |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------ |
| `overview?start=2026-04-01&end=2027-03-31&scope=project&as_of=2026-12-23`  | approved ₹1,20,00,000, consumed ₹3,50,000                               | approved ₹7,80,00,000, consumed ₹20,57,001 |
| `utilization?start=2026-04-01&end=2027-03-31&scope=project&limit=100`      | 12 rows, all plan `061bc081`, one department, baseline sum ₹1,20,00,000 | 36 rows, baseline sum ₹7,80,00,000         |
| `budgets?fiscal_start=2026-04-01&limit=20` (what the Annual planner sends) | 200, **0 items**                                                        | 200, 1 item                                |
| the same with `status=` draft, submitted, active, returned                 | 0 items each                                                            | 1 item for `active`, 0 otherwise           |
| `budgets/061bc081-…`                                                       | **404** "Budget not found."                                             | 200                                        |

## Finding

- **No frontend filter inconsistency.** The Annual planner sends `fiscal_start`, `status` (empty by default) and `limit=20`; replaying those parameters, and every status, by hand gives the same answers as above. The frontend adds no department, date or status filter of its own.
- **Server-side inconsistency.** Utilization and the overview return the Marketing slice of budget `061bc081`, so the server knows the person may see part of it, but the budget list and the budget read treat the whole budget as outside their scope (the backend's documented "mixed-department records are closed whole"). A department head therefore sees figures that belong to a budget they cannot open.
- In the browser the Marketing Head cannot select Cedar (their project list is Birch, Workbook Acceptance, F14 and Workbook Acceptance UI), so the empty register appears only through the API on Cedar. Birch has no budget.

## What is needed from the backend

Either list and read, for a limited person, the budget with only the lines of their department, or return the same empty answer from the overview and utilization. Business decision D-09 (`RC4_PENDING_BUSINESS_DECISIONS.md`) is the policy question. The frontend shows what the server returns.
