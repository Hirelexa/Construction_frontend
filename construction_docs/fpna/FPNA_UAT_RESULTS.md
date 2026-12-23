# FP&A UAT results

Contract RC4: Bonsai_RC4_OpenAPI.json sha256 `9113bc79f4a1c24958cb774765e0a15f00769b66ce4320430ce64774b081132e` (61 operations, 81 schemas).
Contract RC4.1: Bonsai_RC4_1_OpenAPI.json sha256 `67440c1a7c32888d80dd35c3ac5500b12c75f2be265b4a41e020bae0bf912954` (11 operations; additive).
Runtime: `../Implementation_References/RC4_runtime/openapi.json` sha256 `db0f29cb03bc4d723c1b488389e0ab5663bdecd7270849fc71c7e7e6adec5ff0`; backend readiness PARTIAL.
Frontend: http://127.0.0.1:5173/crm/finance/fpna (use 127.0.0.1, not localhost). API: http://127.0.0.1:8099 (local synthetic database only).

Runs of 22 and 23 December 2026 on the local synthetic environment with the real backend. Nothing was committed, pushed or deployed; no production data was used. Results are measured, not projected.

## 0. Update of 23 December 2026
| Item | Result |
|---|---|
| Backend corrections for F03, F14, F22, F24, inventory and plan saving | **not yet published**: the live server still gives the earlier figures. The checks are scripted (`e2e/fpna-financial-checks.mjs`, `e2e/fpna-workbook-ui.mjs`) and re-run in one command each. |
| Document scanning | now works through the supported workflow (a new upload passes the scan within about a minute; no bypass). The workbook import preview and new debt evidence both work. |
| Automatic forecast recalculation | observed: the server creates forecasts itself after changes. The forecast **list is oldest first** although the contract says newest first, so `limit=1` returned the oldest; the screens now sort by calculation time. |
| Dedicated Marketing Head and Finance Head accounts | available; the walkthrough was repeated with them (section 3). |
| Runtime against contracts | 72 operations compared again: only the `marketing_plan` mapping module and the debt-evidence response schema differ. |
| New frontend work | collections-basis panel, forecast freshness bar, reading again after a saved change, newest-forecast choice. |

## 1. Live API validation (22 December, unchanged)
| Check | Result |
|---|---|
| Runtime OpenAPI against the RC4 and RC4.1 contracts, 72 operations | 0 differences apart from the two gaps above |
| GET responses, 36 operations, field by field | 0 deviations |
| Mutation requests and responses, including errors | every body conforms; error bodies conform to `Rc4Error` |
| Source mappings | list, create, duplicate, foreign department, invalid module, non-manager, update, stale update, stale delete, delete all behave |
| Lenders | create, duplicate, short name, non-manager, rename, stale rename, deactivate, reactivate, refusal while a facility is in progress, viewer read-only, idempotent replay |
| Viewer display names | the runtime refuses `lookups?kind=user` to Viewer; people show as "A colleague". A `GET /fpna/people?ids=` operation is proposed in `RC4_1/RC4_2_PROPOSED_CHANGES.md` but is not agreed and was not integrated. |

## 2. Acceptance F01-F25
| ID | Class | Result | Evidence |
|---|---|---|---|
| F01 | Live | pass | Activated budget: 12 x 10,00,000 from one line; create replay with same key returns same record; changed body with same key 409. |
| F02 | Live | pass | 100.00 equal = 11 x 8.33 + 8.37; weights totalling 108% refused (policy_missing); seasonal without basis refused. |
| F03 | Live (partial) | partial | A ₹6 lakh paid expense gives consumed ₹6,00,000, cleared ₹6,00,000, available and transferable ₹4,00,000 on a ₹10 lakh line; the budget identities hold on every live row. The ₹1 lakh unpaid invoice and ₹1 lakh commitment composition cannot be created through an API; the exact figures pass as a fixture. Awaiting the backend correction. |
| F04 | Live | pass | Carry 2 lakh April to May: revised 8 lakh / 12 lakh, baselines 10 lakh each; replayed approval 409; one movement. |
| F05 | Live | pass | Spread 2 lakh over 11 months: ten 18,181.82 + 18,181.80; conserved. |
| F06 | Live | pass | 1.5 lakh to construction and 0.5 lakh to sales, nets to zero; change after preview 409 stale_preview with no record written; unbalanced legs refused. |
| F07 | Live | pass | Reserve, lapse, supplement and deferral approved; carry past March into next year refused 422; legs not matching authority refused. |
| F08 | Live | pass | Two sessions: a second proposal for the same budget is refused at preview (only the remaining amount can move); concurrent creation gives two drafts but submitting is refused while both reserve more than is available; approval racing a 2 lakh expense is refused 409 over_allocated with no partial write and the revised budget unchanged. |
| F09 | Blocked (procurement); contractor equivalent live | blocked | Procurement coverage is unavailable (no purchase orders, supplier invoices or schedules in this ERP, flagged on every forecast). Contractor equivalent verified live: claimed and certified bills are commitments (10,50,000), approved payables invoiced (9,50,000), payments cleared (2,00,000). |
| F10 | Live (partial) | partial | Recognized revenue null with a reason, unreceived/pending/unbilled measures shown separately; the 1 crore worked figures were not rebuilt. |
| F11 | Live (partial) | partial | Seeded facility: sanctioned 5 crore, drawn 2 crore, undrawn 3 crore, outstanding 2 crore, no loan revenue; extra custom facility drawn 6 lakh. Cash-before-expenses arithmetic not rebuilt. |
| F12 | Live | pass | Zero-interest 1,20,000 over 12 = 10,000 monthly, final principal 0; nonzero, moratorium with capitalized interest, partial draws before first due, custom rows validated; wrong custom total rejected by the server. |
| F13 | Live | pass | 300000 bank row split 200000+100000 cleared once; replay with same key returns same match; reversal restores 300000 unmatched with 4 audit entries. |
| F14 | Live (partial) | partial | Closing = opening + inflows - outflows - debt service in every period of 22 complete forecasts. The exact 50/100/5/50/120 lakh inputs cannot be injected. With versus without new funding: the closing differs by ₹2,06,82,849.37 against new funding of ₹2,00,00,000 (debt service changes). Awaiting the backend correction; checked by e2e/fpna-financial-checks.mjs. |
| F15 | Live | pass | Organization forecast without the second project opening balance: complete=false, closing balances null, coverage names opening_balance as missing, no false zero. |
| F16 | Live | pass | 45-day delay shifted receipts only; total receipts equal; base forecast unchanged. |
| F17 | Live (partial) | partial | Insights cite evidence with source and as-of; confidence null; generated by rules. Not every seeded case was produced. |
| F18 | Live (partial) | partial | Unauthorized review 403; stale review 409; unknown insight on a proposal 404; expired and repeat conversion covered by fixtures; no model provider, so model timeout does not apply. |
| F19 | Live | pass | Self-approval 403; return with reason; resubmit; approve; audit lists created/submit/returned/return/submit/approved/approve. |
| F20 | Live | pass | Premature close 409; clean month closed; edit in closed month 409 locked_period; requester cannot approve own reopen; independent approval reopens; snapshot id survives. |
| F21 | Live | pass | Other project by URL: budget/facility/forecast/closure/job all 404; sales role 403 on everything; viewer cannot act; organization scope 403 scope_denied; export download 403 for another role. |
| F22 | Live (partial) | partial | Two projects consolidate into a complete organization forecast (opening ₹35,00,000 = ₹25,00,000 + ₹10,00,000, both projects listed, identities hold); a role without the organization grant is refused (403 scope_denied). Internal-transfer elimination cannot be exercised: no inter-project transfer can be created. Awaiting the backend correction. |
| F23 | Live | pass | Export of audit CSV with formula-like text is inert (leading apostrophe); role without grant denied; expiry is 24h ahead, expired download not waited for. |
| F24 | Live (partial) | partial | The original workbook goes through the real UI: import, column mapping and preview work (the file passes the server scan), and the preview shows 18 units and ₹30,26,28,000. Saving is refused: "The plan sells 6 flats of a tower that has 4 left" (flat inventory). The live server preview gives 18 units, 37,800 sq ft, ₹30,26,28,000, booking and agreement ₹3,02,62,800 each, but construction-linked ₹7,56,57,000 (expected ₹10,31,56,950): through April ₹10,55,69,300 (expected ₹12,37,38,050), through June ₹13,61,82,600 (expected ₹16,36,82,550). The backend correction is not yet published; the whole UI flow is scripted (e2e/fpna-workbook-ui.mjs) and stops at the save. |
| F25 | Live | pass | All 25 routes at 375/390/768/1024/1440/1920 as admin: 150 loads, no horizontal overflow, no failed request except the backend 500 on source mappings; other roles at 375 and 1440; forms and dialogs opened at 375/768/1440; failed-POST retry covered by idempotency tests. |

Counts: 16 live pass (F01, F02, F04, F05, F06, F07, F08, F12, F13, F15, F16, F19, F20, F21, F23, F25); 8 partial (F03, F10, F11, F14, F17, F18, F22, F24); 1 blocked (F09, procurement; the contractor equivalent passes).

### Financial transparency checks (new)
`e2e/fpna-financial-checks.mjs` (latest run): F03 identities pass on all 36 rows, the worked example is absent; F14 identity passes on all complete forecasts, the with/without comparison fails (₹2,06,82,849.37 against ₹2,00,00,000); F22 complete organization forecast and the restricted role pass; F24 totals pass, construction-linked and through-April/June fail (as in the F24 row). 5 of 9 pass; the four failures are exactly the items waiting for the backend.

## 3. Business walkthrough with the intended roles
| # | Step (intended role) | Result | Observed |
|---|---|---|---|
| 0 | Finance head cannot draft a budget | pass | preview as finance head -> 403 |
| 1 | Marketing head creates the annual marketing budget | pass | draft draft, v1, total 12000000.00 |
| 1.1 | Marketing head submits it (finding: the edit grant does not include submit) | FAIL | marketing head submit -> 403; submitted by pm instead -> 200 |
| 2.0 | Marketing head cannot approve or activate | pass | approve as marketing head -> 403 |
| 2.1 | Accounts (edit only) cannot approve | pass | -> 403 |
| 2 | Finance head reviews, approves and activates | pass | approve 200, activate 200 -> active |
| 3 | Budget distributed over 12 months (read by the finance head) | pass | 12 months x 1000000.00 |
| 4 | Marketing head records marketing spend; the budget is consumed | pass | spend 201; consumed 200000.00 -> 350000.00; available 400000.00 -> 250000.00 |
| 5 | Outstanding commitments reduce the transferable balance (finance head reads) | pass | revised 5000000.00, consumed 700000.00, committed 1090000.00, transferable 3210000.00 |
| 6 | Marketing head proposes the carry-forward | pass | carry 62500.00 Dec->Jan; marketing head submit -> 403, submitted by pm -> 200 |
| 7 | Finance head approves the redistribution; the marketing head cannot | pass | marketing head approve -> 403; finance head approve -> 200 approved |
| 8 | Revised monthly budget is reflected (marketing head reads) | pass | Dec adjustment -462500.00, Jan adjustment 462500.00 (includes earlier approved carry); baselines 1000000.00/1000000.00 |
| 9 | A customer collection updates the position (recorded by the finance head) | pass | payment 201; collections 700000.00 -> 750000.00 |
| 10 | Company loan draw: accounts records it, the finance head approves | pass | drawn 20100000.00 -> 20150000.00; recorder approving own -> 403; evidence passed the supported scan |
| 11 | Bank reconciliation | pass | accounts proposes (submit 403, submitted by pm); proposer approving own -> 403; finance head approves -> 200; cash matched 0.00 -> 50000.00 |
| 12 | Forecast: accounts runs it, the finance head reads it; finance head cannot run | pass | accounts run 202 -> succeeded; finance head run -> 403; forecasts 29 -> 37 |
| 13 | Insights: the project manager analyses; marketing head can only view | pass | pm analyse 200; marketing head analyse 403; marketing head reads 200 |
| 14 | Management (project manager) reviews the recommendation; the finance head cannot | pass | pm review 200; finance head review 403 |
| 15 | Month-end: accounts prepares, the finance head closes; a change in the month is refused | pass | accounts approve -> 403; finance head -> 200; status closed; expense dated in the month -> 409 locked_period |
| 16 | Reopening: the finance head requests, the project manager approves; the requester cannot | pass | request 200; requester approving own -> 403; independent approval 200 -> draft; snapshot kept 4485549d |
| 17 | Viewer is read-only | pass | read 200, draft budget 403, propose movement 403 |
| 18 | Sales executive has no FP&A access | pass | context 403, budgets 403 |
| 19 | Department scope | FAIL | departments visible: {'marketing_head': 3, 'finance_head': 3, 'accounts': 3}. The runtime applies no department scope: every FP&A role sees all three departments |

Findings are in FPNA_END_TO_END_WORKFLOWS.md: the edit grant cannot submit, no department scope, the marketing head cannot list channels, deciders are only Administrator, Project Manager and Finance Head.
Earlier run with Administrator and Project Manager only (22 December, 16 of 16 steps) is superseded by this one for role questions and kept as functional evidence.

## 4. UI and UX checks
- Layout: 25 screens at 375, 390, 768, 1024, 1440, 1920 px as Administrator, re-run after the new panels (150 loads); roles at 375 and 1440; forms and dialogs at 375, 768, 1440.
- Text audit over all 25 screens: no raw identifiers, no unformatted amounts, no broken values, a title on every screen.
- Unavailable is never zero: overview, forecast periods, consolidated forecast, insights and the collections basis show "—" with the reason wherever the server returns null.
- Freshness: calculated time, sources read, changed-since (from the server's `last_changed_at`), in progress / failed / waiting for a worker, incomplete projection and missing sources.
- Reads after a saved change: a decision, match, movement or other saved FP&A change makes the screens read again; a test checks the budget is re-read after a decision.

## 5. Frontend test quality
| | Result |
|---|---|
| FP&A and related tests | pass (see the run in section 6) |
| Full suite at this point | 66 failed of 1651
| Untouched HEAD 8176003 | 93 failed of 1614 |

## 6. Classification of the failing frontend tests
The line before 22 December, upstream commit `637d78d`, fails 14 of 1535 tests. Upstream commit `113ce12` ("Load lists 20 rows at a time with a shared page loader") then fails 67: it **broke 53 tests** (dashboard 30, owners 16, campaign automations 2, projectForm, workforce, leadPartner, access, workerDocuments) even though it edited many of those test files. Later merges up to `8176003` bring the total to 93.

| Class | Tests | Evidence |
|---|---|---|
| Mock incompatibility (project list and page size changed to 20) | 28, **fixed**: `spcfCredit` 12, `spcfWorkflows` 8, `spcfRc3` 8 (my RC3 tests) | the app now reads lists 20 at a time; changing only `limit=100` to `limit=20` in those mocks makes all 32 pass |
| Baseline, present on untouched HEAD, caused by upstream commits | the remaining 65 failures (dashboard, owners, hrms, campaign, overview, admin, partners, app navigation order) | each fails identically on HEAD and has no RC4 code in its path; 53 were introduced by `113ce12`; the page-size change alone does not repair them |
| Flaky | `workerDocuments > adds a document of a listed type…` and `setupChecklist > tells the parent about each status` | pass in one run and fail in the next on the same code, including at the same fixed date |
| New regressions from RC4 / RC4.1 work | **0** | no failing test ID exists on this tree that does not also fail on untouched HEAD, apart from the flaky ones above |

No assertion was weakened and no unrelated test was edited.
