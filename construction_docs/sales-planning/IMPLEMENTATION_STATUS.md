# Sales planning, payments and cash flow — frontend implementation status

Branch: `feat/sales-planning-payments-cashflow-fe` (from `main` f97028f, which already contains `origin/development` incl. Planning & Commercial). Nothing pushed, merged or deployed. Changes are uncommitted in the working tree.

## Contract lock

| Artifact | SHA-256 | Role |
|---|---|---|
| Bonsai_Sales_Payments_Cashflow_OpenAPI_rc2.json | `63bf2cf1819d8c9eeb619070c99054bb88f59b94b2c88c44d4effc78dcc761c9` (verified by the generator, which refuses any other file) | Design target for the 68 new operations. Copy kept byte-for-byte in `contract/`. |
| Construction_Backend_OpenAPI_f70d631.json | `6396e1340985fc97985253e2d28f126b7962d01b807014a1dec9e67a88c22219` | Read-only baseline for the 872 existing operations. Not vendored; legacy callers keep their hand-written types. |

- Generated: `src/shared/api/planning/rc2.generated.ts` via `node scripts/gen-rc2-types.mjs` (125 schemas, 68 operations).
- Renames: `Performance` → `SalesPlanPerformance`, `RowIssue` → `PlanningImportRowIssue`. All wire fields and operation IDs unchanged. RC2 and legacy types are never merged.
- The runtime export (`docs/sales-planning/openapi.json` from the backend session) does not exist yet, so the contract diff of the 68-operation subset is **not done**.

## Capability gating

Every RC2 call goes through `call()` (`src/shared/api/planning/transport.ts`) → the existing `authedFetch` (one `/api/v1`, token refresh, 403 access reload). No operation is verified yet (`VERIFIED_OPERATIONS` is empty), so each rejects with `PendingCapabilityError` before any network call and screens show "waiting for the server". For local integration set `VITE_SPCF_VERIFIED_OPS=listSalesPlans,getSalesPlan,…`. Fixtures and the mock transport exist only in tests.
Proposed permissions (`sales_planning:*` …) are read from `getPlanningAccess`; until it is verified they are all false, so write actions are disabled rather than offered and refused.

## Screens and routes

| Route | Component | Operations | Permission | Tests |
|---|---|---|---|---|
| /crm/sales/planning | sales/planning/PlanningListPage | listSalesPlans | sales:view (route), sales_planning:view | spcfScreens (pending, list, empty) |
| /crm/sales/planning/new | PlanWizardPage + PlanGrid + planDraft | previewSalesPlan, createSalesPlan, actSalesPlan | sales_planning:create/action (proposed) | planDraft.test, spcfScreens (steps, unsaved warning, disabled save) |
| /crm/sales/planning/:planId | PlanDetailPage | getSalesPlan, salesPerformance, listPlanningApprovals, actSalesPlan | sales_planning:* | spcfScreens (columns, reason, stale 409, same key on retry) |
| /crm/sales/planning/:planId/compare | PlanComparePage + planCompare | getSalesPlan | sales_planning:view | — (planCompare logic untested) |
| /crm/sales/targets | TargetsPage (unchanged) + new tabs "Targets", "Planning & Projections" in SalesLayout | legacy only | sales:view | existing |
| /crm/marketing/projections | marketing/projections/MarketingProjectionsPage + assumptions | listMarketingPlans, previewMarketing, createMarketingPlan, actMarketingPlan, marketingPerformance | marketing_planning:* | assumptions.test, spcfScreens (route) |
| /crm/finance/payments | finance/spcf/PaymentsPage, SubmissionForm, submissionState | listPaymentSubmissions, createPaymentSubmission, actPaymentSubmission, getEvidence, uploadPlanningFile, ageing, listLoans, listRefunds | payment_evidence:*, collections:view | submissionState.test, spcfScreens |
| /crm/finance/forecast | ForecastPage + forecastView | recalculate, getForecastJob, getForecast, funding, listForecastEntries, listScenarios | forecast:* | forecastView.test, spcfScreens (pending) |
| /crm/finance/collections | CollectionsPage + collectionMatrix | collections | collections:view | collectionMatrix.test |
| /crm/finance/scenarios | ScenariosPage | listScenarios, createScenario | forecast:create | — |
| /crm/finance/statements/:bookingId | StatementPage (linked from BookingDetailPage) | financialPosition | finance:view | — |
| /crm/milestones (Billing tab) | milestones/BillingTab | previewBilling, createBillingBatch, actBilling | finance:invoice (tab hidden otherwise) | — |
| /project-management/payment-rules | project-management/planning/payment-rules/PaymentRulesPage | listPaymentRules, createPaymentRule, getPaymentPlanVersion | roles:manage | — |
| Sidebar group "Sales Planning & Projections" | navigation.ts | — | sales:view, marketing:view, finance:view | sidebar.test |

Finance tabs added: Customer payments, Rolling forecast, Collection matrix, Scenarios, Automation (the existing automation route was not in the tab array). Tab bar scrolls horizontally on narrow widths.
`MarketingPage` is unchanged; the marketing tab bar now always shows (Projections added).

## Shared infrastructure
`src/shared/api/planning/` (generated types, transport, adapters, month/money helpers, legacy mappers, capability registry), `src/shared/planning/` (project resolution, `useRc2Query`, boundaries, formatters, unsaved-changes warning, `usePlanningCan`). `ApiError` now carries `requestId` (body `request_id`, else `X-Request-ID`).

## Verification (measured)
- `npm run check` (format:check + lint + typecheck + build): passes.
- `npx vitest run`: see "Commands run" below for the final numbers. 12 failures exist on the untouched base (date-dependent tests); none is caused by this work.
- Not run: a live-backend or browser journey (plan → booking → payment → revised forecast). No backend implements these operations yet, so none could be.

## Outstanding, honest list
1. Contract diff against the backend's runtime export, and per-operation verification. Blocked on the backend session.
2. Not built: collection follow-ups/promises/disputes UI, loan creation and disbursement requests, refund requests, bank disbursal packs, planning import (Excel mapping + row errors) and export screens, executive summaries/notification links, advisory explanations, revision-reason timeline, salesperson/partner split, inventory exclusion reasons (need the preview payload), tower → obligation drill beyond the entries list. Adapters exist for most.
3. The PM "affected agreements" preview has no RC2 operation; it shows a pending notice.
4. Booking statement link assumes the local booking ID equals the backend booking ID; verify when the backend lands.
5. Owner and opening-source fields are plain ID inputs (no picker endpoint is defined in RC2).
6. Sidebar: parent items (Sales, Marketing, Finance) also highlight on the group's child routes because matching is by prefix.
7. Untested screens: compare, scenarios, statement, billing tab, payment rules, marketing editor interactions.
8. Responsive widths were designed (overflow containers, stacked grids) but not checked in a browser at phone/tablet/desktop.
9. `npm ci` was run in place to restore missing dependencies (jsqr, html2canvas, jspdf); the lockfile is unchanged.

## Commands run
- `node scripts/gen-rc2-types.mjs` → schemas=125 operations=68 (hash verified).
- `npm ci` (restored missing packages; lockfile untouched).
- `npm run check` → pass.
- `npx vitest run` → 1496 passed, 12 failed (1508 total). The same 12 tests fail on an untouched checkout of `main` (date-dependent analytics, HRMS and overview tests, plus the CRM top-nav order tests). Two tests this work did change (Finance tab list, sidebar items) were updated for the new tabs and items and pass.
- New tests: `src/shared/api/planning/planning.test.ts` (24: hash/operation lock, month normalisation, exact money, acceptance fixture ₹302,628,000 and monthly receipts, payment-mode literals, proof_id removal, multipart, blob, auth refresh with the same idempotency key, request IDs, pending gating, intent keys), `planDraft.test.ts`, `forecastView.test.ts`, `collectionMatrix.test.ts`, `submissionState.test.ts`, `assumptions.test.ts`, `src/modules/crm/spcfScreens.test.tsx` (14). All fixture/mock-transport tests; none is a live integration test.

## RC2 operation tracker (68)
| operationId | Method and path | Proposed capability | Screen | Backend verified |
|---|---|---|---|---|
| listSalesPlans | GET /sales-plans | sales_planning:view | Sales planning (list, wizard, detail, compare) | pending |
| createSalesPlan | POST /sales-plans | sales_planning:create | Sales planning (list, wizard, detail, compare) | pending |
| getSalesPlan | GET /sales-plans/{plan_id} | sales_planning:view | Sales planning (list, wizard, detail, compare) | pending |
| updateSalesPlan | PATCH /sales-plans/{plan_id} | sales_planning:edit | Sales planning (list, wizard, detail, compare) | pending |
| actSalesPlan | POST /sales-plans/{plan_id}/actions | sales_planning:action | Sales planning (list, wizard, detail, compare) | pending |
| previewSalesPlan | POST /sales-plans/preview | sales_planning:view | Sales planning (list, wizard, detail, compare) | pending |
| salesPerformance | GET /sales-plans/{plan_id}/performance | sales_planning:view | Plan detail → performance table | pending |
| listMarketingPlans | GET /marketing-plans | marketing_planning:view | Marketing projections | pending |
| createMarketingPlan | POST /marketing-plans | marketing_planning:create | Marketing projections | pending |
| getMarketingPlan | GET /marketing-plans/{id} | marketing_planning:view | Marketing projections | pending |
| updateMarketingPlan | PATCH /marketing-plans/{id} | marketing_planning:edit | Marketing projections | pending |
| actMarketingPlan | POST /marketing-plans/{id}/actions | marketing_planning:action | Marketing projections | pending |
| previewMarketing | POST /marketing-plans/preview | marketing_planning:view | Marketing projections editor | pending |
| marketingPerformance | GET /marketing-plans/{id}/performance | marketing_planning:view | Marketing projections results | pending |
| listPaymentRules | GET /payment-milestone-mappings | billing_rules:view | PM → Billing & payment rules | pending |
| createPaymentRule | POST /payment-milestone-mappings | billing_rules:create | PM → Billing & payment rules | pending |
| getPaymentRule | GET /payment-milestone-mappings/{id} | billing_rules:view | PM → Billing & payment rules | pending |
| updatePaymentRule | PATCH /payment-milestone-mappings/{id} | billing_rules:edit | PM → Billing & payment rules | pending |
| previewBilling | POST /billing-batches/preview | finance:invoice | Milestones → Billing tab | pending |
| createBillingBatch | POST /billing-batches | finance:invoice | Milestones → Billing tab | pending |
| getBillingBatch | GET /billing-batches/{id} | finance:view | Milestones → Billing tab | pending |
| actBilling | POST /billing-batches/{id}/actions | billing:action | Milestones → Billing tab | pending |
| listPaymentSubmissions | GET /payment-submissions | payment_evidence:view | Finance → Customer payments → evidence | pending |
| createPaymentSubmission | POST /payment-submissions | payment_evidence:create | Finance → Customer payments → evidence | pending |
| getPaymentSubmission | GET /payment-submissions/{id} | payment_evidence:view | Finance → Customer payments → evidence | pending |
| actPaymentSubmission | POST /payment-submissions/{id}/actions | payment_evidence:action | Finance → Customer payments → evidence | pending |
| financialPosition | GET /bookings/{booking_id}/financial-position | finance:view | Finance → Statement | pending |
| ageing | GET /receivables/ageing | collections:view | Finance → Customer payments → ageing | pending |
| listFollowups | GET /collection-followups | collections:view | Not yet built (adapter only) | pending |
| createFollowup | POST /collection-followups | collections:create | Not yet built (adapter only) | pending |
| getFollowup | GET /collection-followups/{id} | collections:view | Not yet built (adapter only) | pending |
| actFollowup | POST /collection-followups/{id}/actions | collections:action | Not yet built (adapter only) | pending |
| listLoans | GET /customer-loans | loans:view | Finance → Customer payments → loans (list only) | pending |
| createLoan | POST /customer-loans | loans:create | Finance → Customer payments → loans (list only) | pending |
| getLoan | GET /customer-loans/{id} | loans:view | Finance → Customer payments → loans (list only) | pending |
| actLoan | POST /customer-loans/{id}/actions | loans:action | Finance → Customer payments → loans (list only) | pending |
| createDisbursement | POST /customer-loans/{id}/disbursements | loans:request | Not yet built (adapter only) | pending |
| listRefunds | GET /refund-requests | refunds:view | Finance → Customer payments → refunds (list only) | pending |
| createRefund | POST /refund-requests | refunds:create | Finance → Customer payments → refunds (list only) | pending |
| getRefund | GET /refund-requests/{id} | refunds:view | Finance → Customer payments → refunds (list only) | pending |
| actRefund | POST /refund-requests/{id}/actions | refunds:action | Finance → Customer payments → refunds (list only) | pending |
| listScenarios | GET /forecast-scenarios | forecast:view | Finance → Scenarios | pending |
| createScenario | POST /forecast-scenarios | forecast:create | Finance → Scenarios | pending |
| getScenario | GET /forecast-scenarios/{id} | forecast:view | Finance → Scenarios | pending |
| updateScenario | PATCH /forecast-scenarios/{id} | forecast:edit | Finance → Scenarios | pending |
| compareScenarios | POST /forecast-scenarios/compare | forecast:view | Finance → Scenarios | pending |
| recalculate | POST /cashflow-forecasts/recalculate | forecast:calculate | Finance → Rolling forecast | pending |
| getForecastJob | GET /forecast-jobs/{job_id} | forecast:view | Finance → Rolling forecast | pending |
| getForecast | GET /cashflow-forecasts/{id} | forecast:view | Finance → Rolling forecast | pending |
| listForecastEntries | GET /cashflow-forecasts/{id}/entries | forecast:view | Finance → Rolling forecast drill-down | pending |
| collections | GET /collection-forecasts | collections:view | Finance → Collection matrix | pending |
| funding | GET /funding-requirements | forecast:view | Finance → Rolling forecast | pending |
| financialHealth | GET /financial-health | forecast:view | Adapter only | pending |
| previewImport | POST /planning-imports/preview | planning:import | Adapter only (import UI pending) | pending |
| confirmImport | POST /planning-imports/confirm | planning:import | Adapter only (import UI pending) | pending |
| createExport | POST /planning-exports | planning:export | Adapter only (export UI pending) | pending |
| getPlanningAccess | GET /planning-access | planning:view | usePlanningCan (all screens) | pending |
| listPlanningApprovals | GET /planning-approvals | planning:review | Plan detail → approval timeline | pending |
| listPlanningAudit | GET /planning-audit | planning:audit | Adapter only | pending |
| listExceptions | GET /planning-exceptions | planning:view | Adapter only | pending |
| actException | POST /planning-exceptions/{id}/actions | planning:resolve | Adapter only | pending |
| getStatement | GET /bookings/{booking_id}/financial-statement | finance:view | Finance → Statement (export pending) | pending |
| getEvidence | GET /payment-submissions/{id}/evidence | payment_evidence:view | Finance → Customer payments (proof download) | pending |
| getPlanningConfiguration | GET /planning-configuration | planning:view | Adapter only | pending |
| updatePlanningConfiguration | PATCH /planning-configuration | planning:configure | Adapter only | pending |
| uploadPlanningFile | POST /planning-files | planning:upload | Payment proof form | pending |
| downloadPlanningFile | GET /planning-files/{document_id}/download | planning:download | Adapter only (download helper) | pending |
| getPaymentPlanVersion | GET /payment-plans/{plan_id}/version | finance:view | PM → Billing & payment rules | pending |
