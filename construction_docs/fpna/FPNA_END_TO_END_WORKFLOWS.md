# FP&A end-to-end workflows (business user walkthrough)

Contract RC4: Bonsai_RC4_OpenAPI.json sha256 `9113bc79f4a1c24958cb774765e0a15f00769b66ce4320430ce64774b081132e` (61 operations, 81 schemas).
Contract RC4.1: Bonsai_RC4_1_OpenAPI.json sha256 `67440c1a7c32888d80dd35c3ac5500b12c75f2be265b4a41e020bae0bf912954` (11 operations; additive).
Runtime: `../Implementation_References/RC4_runtime/openapi.json` sha256 `db0f29cb03bc4d723c1b488389e0ab5663bdecd7270849fc71c7e7e6adec5ff0`; backend readiness PARTIAL.
Frontend: http://127.0.0.1:5173/crm/finance/fpna (use 127.0.0.1, not localhost). API: http://127.0.0.1:8099 (local synthetic database only).

## Accounts

| Account                                                         | Role            | Use it to                                                                                                                                        |
| --------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| admin@synthetic.test                                            | Administrator   | prepare and submit (maker); sees every screen, including the organization view and setup                                                         |
| project.manager@synthetic.test                                  | Project manager | decide (checker): approve, return, reject, activate, reopen                                                                                      |
| accounts.maker@synthetic.test / accounts.checker@synthetic.test | Accounts        | prepare budgets, movements, matches; read-only on decisions                                                                                      |
| viewer@synthetic.test                                           | Viewer          | read-only on most screens, no buttons that change anything                                                                                       |
| marketing.head@synthetic.test                                   | Marketing Head  | drafts budgets (`fpna_budget:edit`) and proposes movements; cannot submit, approve or run forecasts; may record marketing spend                  |
| finance.head@synthetic.test                                     | Finance Head    | decides budgets, movements, bank matches, draws and closes (`act` grants), requests reopening and exports; cannot draft, record or run forecasts |
| sales.exec@synthetic.test                                       | Sales executive | no FP&A access (every FP&A screen says so)                                                                                                       |

Passwords are **not** written in any document. They are in the local file `/private/tmp/claude-501/demo_credentials.json` on the machine that runs the test server (owner-only). Sign in once and stay signed in: logins are throttled (5 a minute, 40 a day per account). Pick the project **Cedar (synthetic)** in the header and fiscal year **2026** (April 2026 to March 2027) on the page. A person who submitted a record can never approve it: use two accounts.

## Workflow 1: annual marketing budget to month-end, by the roles that are meant to do each step

Run live on 23/12/2026 with the dedicated accounts: Marketing Head (`marketing.head@synthetic.test`), Finance Head (`finance.head@synthetic.test`), Accounts, Project Manager (management), Viewer and Sales. Admin was **not** substituted for a business role. Where a role could not do a step on its own, the step shows what the runtime did and who completed it.

| #   | Step (intended role)                                                                     | Result | Observed                                                                                                                                                          |
| --- | ---------------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | Finance head cannot draft a budget                                                       | pass   | preview as finance head -> 403                                                                                                                                    |
| 1   | Marketing head creates the annual marketing budget                                       | pass   | draft draft, v1, total 12000000.00                                                                                                                                |
| 1.1 | Marketing head submits it (finding: the edit grant does not include submit)              | FAIL   | marketing head submit -> 403; submitted by pm instead -> 200                                                                                                      |
| 2.0 | Marketing head cannot approve or activate                                                | pass   | approve as marketing head -> 403                                                                                                                                  |
| 2.1 | Accounts (edit only) cannot approve                                                      | pass   | -> 403                                                                                                                                                            |
| 2   | Finance head reviews, approves and activates                                             | pass   | approve 200, activate 200 -> active                                                                                                                               |
| 3   | Budget distributed over 12 months (read by the finance head)                             | pass   | 12 months x 1000000.00                                                                                                                                            |
| 4   | Marketing head records marketing spend; the budget is consumed                           | pass   | spend 201; consumed 200000.00 -> 350000.00; available 400000.00 -> 250000.00                                                                                      |
| 5   | Outstanding commitments reduce the transferable balance (finance head reads)             | pass   | revised 5000000.00, consumed 700000.00, committed 1090000.00, transferable 3210000.00                                                                             |
| 6   | Marketing head proposes the carry-forward                                                | pass   | carry 62500.00 Dec->Jan; marketing head submit -> 403, submitted by pm -> 200                                                                                     |
| 7   | Finance head approves the redistribution; the marketing head cannot                      | pass   | marketing head approve -> 403; finance head approve -> 200 approved                                                                                               |
| 8   | Revised monthly budget is reflected (marketing head reads)                               | pass   | Dec adjustment -462500.00, Jan adjustment 462500.00 (includes earlier approved carry); baselines 1000000.00/1000000.00                                            |
| 9   | A customer collection updates the position (recorded by the finance head)                | pass   | payment 201; collections 700000.00 -> 750000.00                                                                                                                   |
| 10  | Company loan draw: accounts records it, the finance head approves                        | pass   | drawn 20100000.00 -> 20150000.00; recorder approving own -> 403; evidence passed the supported scan                                                               |
| 11  | Bank reconciliation                                                                      | pass   | accounts proposes (submit 403, submitted by pm); proposer approving own -> 403; finance head approves -> 200; cash matched 0.00 -> 50000.00                       |
| 12  | Forecast: accounts runs it, the finance head reads it; finance head cannot run           | pass   | accounts run 202 -> succeeded; finance head run -> 403; forecasts 29 -> 37                                                                                        |
| 13  | Insights: the project manager analyses; marketing head can only view                     | pass   | pm analyse 200; marketing head analyse 403; marketing head reads 200                                                                                              |
| 14  | Management (project manager) reviews the recommendation; the finance head cannot         | pass   | pm review 200; finance head review 403                                                                                                                            |
| 15  | Month-end: accounts prepares, the finance head closes; a change in the month is refused  | pass   | accounts approve -> 403; finance head -> 200; status closed; expense dated in the month -> 409 locked_period                                                      |
| 16  | Reopening: the finance head requests, the project manager approves; the requester cannot | pass   | request 200; requester approving own -> 403; independent approval 200 -> draft; snapshot kept 4485549d                                                            |
| 17  | Viewer is read-only                                                                      | pass   | read 200, draft budget 403, propose movement 403                                                                                                                  |
| 18  | Sales executive has no FP&A access                                                       | pass   | context 403, budgets 403                                                                                                                                          |
| 19  | Department scope                                                                         | FAIL   | departments visible: {'marketing_head': 3, 'finance_head': 3, 'accounts': 3}. The runtime applies no department scope: every FP&A role sees all three departments |

### What the role run showed

- **Maker-checker holds**: the Marketing Head and Accounts can never approve; the Finance Head and Project Manager decide only what someone else submitted; the requester of a reopening cannot approve it; the Viewer is read-only; the Sales executive has no FP&A access.
- **The edit grant does not include submit.** `fpna_budget:edit` (Marketing Head, Accounts) lets a person draft and preview but the runtime refuses `submit` (403) for budgets, movements, matches, debt events and closes, because every action needs the `act` grant. So a draft prepared by the Marketing Head had to be submitted by the Project Manager on their behalf, and only then could the Finance Head approve. With the intended roles, a Marketing Head cannot complete the hand-over alone. This is a permission-design finding for the backend, not something the frontend can or should work around.
- **No department scope.** Every FP&A role sees all three departments' budget lines; nothing restricts the Marketing Head to Marketing. The scope rule asked for is not enforced by the runtime.
- **Marketing Head cannot pick a channel for spend.** Recording marketing spend works (`marketing:spend`), but the channel list (`/lead-sources`) is refused (403) for that role, so the spend form cannot offer channels.
- **Insights**: analysing and reviewing need the Project Manager (or Administrator); the Marketing Head and Finance Head can only read them.
- **Forecasts**: running needs Accounts, the Project Manager or Administrator; the Finance Head reads them.
- **Automatic recalculation is now visible**: new forecasts (with and without new funding) appeared on their own after the changes in this run (forecast count 29 → 37 within 80 seconds, while one was requested). The screens pick the newest by calculation time and the freshness bar says when each was calculated.

### Persistence after refresh

`e2e/fpna-persist.mjs` (11 checks, first run) and the role run above re-read every result through a fresh API call; both held.

## Workflow 2: budget allocation methods

1. Twelve-month grid › Add a line › Distribution **equal / manual / percentage**: amounts are worked out exactly (paise, last month takes the residue).
2. Distribution **seasonal / sales / history**: choose the server snapshot under "Based on"; the twelve weights fill in; preview; save.
3. **history** without a snapshot: "Use that budget's recorded spending pattern" reads an earlier budget's real consumption.
4. **milestone**: shows that the server returned no milestone snapshot; nothing is invented.
5. **recommendation**: choose a reviewed AI insight as the basis, set the weights yourself; the budget still needs the normal approval.

## Workflow 3: company facility with a custom repayment schedule

Company facilities › New facility › method **custom** › enter the lender's instalments › **Check on the server** › Save as draft › submit and approve (two different people with `act`) › Debt schedule shows the **contractual** schedule › upload evidence (it passes the server's file scan within about a minute) › record a draw (Accounts records; Finance Head approves) › drawn and undrawn update, a `recorded` inflow appears on Cash inflows. A draw above the sanction is refused (409).

## Workflow 4: organization consolidated forecast

Consolidated forecast (needs the organization grant) › choose reserve and opening source › Run both forecasts › the freshness bar shows when they were calculated and from which sources › with/without funding, funding gaps, cash by project, budget use by department; a missing authorized project is named; an incomplete result shows "—".

## Workflow 5: how a collection is made up (new)

Cash inflows › "How collections are calculated": bank-cleared collections, projected collections from the latest forecast, outstanding receivables by booking › open a booking for its schedule by stage (booking, agreement, construction-linked) with demanded, paid, outstanding and still to come › choose a sales plan: the payment plan's stages and triggers, the receipts by month and stage as the server calculates them, a "collected through" month total, and the sales lines (tower, units, area, rate) behind any month. A construction-progress percentage and cumulative eligibility are not supplied by the server and are not shown.

## Workflow 6: the original workbook through the UI (F24)

Sales planning › Import and export › choose the original workbook › map columns › Preview import (the file passes the scan; 18 rows accepted, 18 units, ₹30,26,28,000) › Create draft plan → **refused by the server: "The plan sells 6 flats of a tower that has 4 left"**. The rest of the flow (open, submit, approve, forecast, collections by month, refresh) is scripted in `e2e/fpna-workbook-ui.mjs` and runs the moment the server accepts the plan.

## Workflow 7: AI insight to approved budget movement

AI insights › Analyse › review evidence › Create a budget proposal (server preview) › save as a movement draft › submit and approve by two different people. Reviewing an insight changes nothing by itself.

## Workflow 8: source setup (RC4.1)

Lenders › New lender; Financial sources › read completeness, then New mapping so that records of a module count toward a budget line.

## Added: transfers between projects, end to end

1. Accounts Maker, source project, Fund transfers, New transfer: destination project, both accounts, amount, date, reference, reason. Save as draft, then Submit with a reason.
2. An independent approver of the source project approves (the Accounts Checker holds no approval grant today; the Finance Head and Project Manager do). Approving plans a cash-out in the source and a cash-in in the destination.
3. The Accounts Maker records the bank movement (executed date, bank reference, reason). Nothing is sent to a bank.
4. Reconcile: pick one bank row per leg and propose the matches; each project's Bank reconciliation lists its match; a Project Manager submits it; the Checker role of that project approves it. The transfer shows as reconciled with nothing remaining.
5. Consolidated forecast (organization scope): the transfer is listed as "Left out (matched)" and the organization totals do not move. Each project's own forecast shows its leg.
6. Reversal: reverse the matches first (the screen refuses while a leg is matched), then an independent person reverses the transfer; both projects return to their earlier figures.

## Added: reopening an exact forecast

Rolling cash flow shows the forecast reference in the freshness bar. "open exactly this one" keeps that forecast on screen with a notice; "Follow the newest forecast instead" returns to following the newest calculation with the same inputs.
