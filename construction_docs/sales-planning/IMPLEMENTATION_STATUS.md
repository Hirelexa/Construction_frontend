# Sales planning, payments and cash flow — frontend implementation status

Branch: `feat/sales-planning-payments-cashflow-fe` (from `main` f97028f, which already contains `origin/development` incl. Planning & Commercial). Nothing pushed, merged or deployed. Changes are uncommitted in the working tree.

## Contract lock

| Artifact | SHA-256 | Role |
|---|---|---|
| Bonsai_Sales_Payments_Cashflow_OpenAPI_rc2.json | `63bf2cf1819d8c9eeb619070c99054bb88f59b94b2c88c44d4effc78dcc761c9` (verified by the generator, which refuses any other file) | Design target for the 68 new operations. Copy kept byte-for-byte in `contract/`. |
| Construction_Backend_OpenAPI_f70d631.json | `6396e1340985fc97985253e2d28f126b7962d01b807014a1dec9e67a88c22219` | Baseline for the 872 existing operations. Not vendored. |
| Backend runtime export (`Implementation_References/backend_runtime_export/openapi.json`) | `6c3d46660b8f872802e13ad227b79053f394e95d476a297435b8b3c549fafd86` (951 operations, migration head 0121). Earlier export `10c09906…cc04a` (940) is superseded. | Compared with RC2 on 2026-12-21; see FRONTEND_BACKEND_CONTRACT_DIFF.md. |
| `rc2-supplement-1.json` | `b2f8870b85c036c21a2119ff72c7b9908dd5d256d7ede2e83b6078453062c431` | 11 additive operations (certificates, adjustments, cash reconciliation, user lookup, permission catalogue). Types in `supp1.generated.ts`. |

- Generated: `src/shared/api/planning/rc2.generated.ts` via `node scripts/gen-rc2-types.mjs` (125 schemas, 68 operations, now with `requiredQuery`).
- Renames: `Performance` → `SalesPlanPerformance`, `RowIssue` → `PlanningImportRowIssue`; the runtime export also renames duplicates to `app__core__planning_contract__*`.
- **Contract diff** (`node scripts/contract-report.mjs`): all 68 RC2 operations exist at runtime; 65 are identical on method, path, parameters, request body, success response and idempotency header; 3 differ only in document encoding (multipart component with `contentMediaType`, `oneOf` vs `anyOf` for `SubmissionCreate`, media-type order). The 8 differences reported earlier were re-examined: 5 were parameter order, optional idempotency header and schema-name aliases. Every object schema matches on properties, required lists and enums. RC2 itself is unchanged, so none of the gaps listed under "Backend dependencies" has been published yet.
- `contract-manifest.json` and `contract-validation.md` now exist in `backend_runtime_export/` and were read.

## Capability gating

All 68 operations are enabled (`VERIFIED_OPERATIONS` = the RC2 table) because the runtime export matches RC2. This is contract verification, not live verification: no request has been made to a running backend. `VITE_SPCF_DISABLED_OPS=a,b` switches single operations off (they then reject with `PendingCapabilityError` before any network call and screens say so). Required query parameters (`as_of`, `forecast_id`, `source_id`) are enforced in `buildPath`.
Permissions are the registered backend keys (`sales_planning:*`, `marketing_planning:*`, `billing_rules:*`, `billing:*`, `payment_evidence:*`, `collections:*`, `loans:*`, `refunds:*`, `forecast:*`, `certification:*`, `planning:*`). `usePlanningCan` uses the server's `getPlanningAccess` list once loaded and the session's permissions before that; `actionPermission()` keeps maker (submit/issue/verify) apart from checker (approve/confirm).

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

## Verification (measured, 2026-12-21)
- `npm run check` (format:check + lint + typecheck + build): passes.
- `npm test`: **1538 passed, 12 failed** (1550). Baseline verified on a clean worktree of the actual branch base `f97028f`: the same 12 tests fail there (CRM top-nav order, campaign analytics ×2, dashboard analytics, partners navigation, HRMS ×5, overview ×2). No new regression.
- New tests since the first pass: `spcfWorkflows.test.tsx` (10: billing preview/submit/approve/issue/reject-with-reason, tab visibility, payment rules read-only vs create vs blocked, refund reject/approve by permission), `rbacMatrix.test.tsx` (3 roles), idempotency contract test, plus the earlier `spcfCredit.test.tsx` (13).
- Browser pass (mocked API): 16 pages × 6 widths, 96 loads, 0 overflow, 0 errors; 768 px shell overflow fixed. See RESPONSIVE_QA_REPORT.md.
- **No test ran against a real backend**; none was reachable (see LIVE_INTEGRATION_REPORT.md).

## New in this pass (screens)
| Route | Component | Operations | Permission |
|---|---|---|---|
| `/crm/finance/payments?tab=followups` | `spcf/FollowupsTab` (register, ageing buckets, promise, next date, assign, dispute, escalate, resolve, activity history, reminder log) | ageing, listFollowups, createFollowup, actFollowup, financialPosition | collections:view/create/action/assign |
| `…?tab=loans` | `spcf/LoansTab` (create, sanction, request documents, disbursement requests with demand splits, history) | listLoans, createLoan, actLoan, createDisbursement, listPlanningAudit | loans:* |
| `…?tab=refunds` | `spcf/RefundsTab` (settlement-linked request, eligible amount, payment choice, approve/reject, record settlement with evidence, bank-line match). Never sends money. | listRefunds, createRefund, actRefund, uploadPlanningFile | refunds:* |
| `/crm/sales/planning/transfer` | `PlanningTransferPage` (sales workbook: upload, column mapping incl. headingless columns, local duplicate/row checks, server preview, confirm → draft; marketing workbook read in the browser into the projection editor; exports xlsx/pdf) | uploadPlanningFile, previewImport, confirmImport, createExport, downloadPlanningFile | planning:import/export/upload |
| `/crm/executive` | `ExecutivePage` (sales, marketing, payments, construction, cash; every card links only if the role may open the records; 13-week table when the forecast is weekly) | many reads | any planning view key |
| `/crm/action-center` | `ActionCenterPage` (exceptions, approvals, derived funding-risk and construction-delay signals, planning notifications; Mark read only calls the notification endpoint) | listExceptions, listPlanningApprovals, actException (assign only), funding, getForecast | none required |
| forecast page | `ExplainPanel` (deterministic "why these numbers" from periods, entries and source status, with source links) | listForecastEntries | forecast:view |

Also: searchable pickers (`EntityPicker`/`PickerField`) replace raw ID inputs for booking, tower, unit, plan owner, bank account (forecast opening source), milestone/certificate, lead source, sales plan, marketing plan; named selects replace ID selects; tables show names via `useDirectory`. Booking IDs are validated as UUIDs (`isBackendId`) before the statement link or page is used; seeded/local IDs are refused. Permission catalogue (`admin/config.ts`) lists all 11 new modules; navigation, route guards (`PermissionGate`), finance/sales/marketing tabs and action buttons use them. Notification links from the server (`/finance/refunds`…) are mapped to real routes (`shared/notifications/links.ts`).

## Supplement 1 integration (Phase 2)
| Operation | Frontend use |
|---|---|
| lookupPlanningUsers | Plan owner and collector pickers and name display (replaces the admin members endpoint) |
| listCertificates, createCertificate, previewCertificate, getCertificate, actCertificate, certificateImpact | Milestones → Certificates tab (preview impact, issue, revoke with reason); Billing tab now picks a certificate by reference and takes its version and scope from it (previously it wrongly used a milestone ID) |
| listAdjustments, actAdjustment | "Adjustments to review" in the Certificates tab (`certification:adjust`) |
| cashReconciliation, planningPermissionCatalogue | Typed adapters only (`cashReconciliation`, `planningLookups.permissionCatalogue`); **no screen yet** |
Enabled with the 68 (79 operations). `certification:*` is in the role catalogue and gates the tab and actions. Not yet exercised against a server.

## Backend dependencies found (exact)
1. `previewImport` supports only `kind=sales`; `marketing` and `receivables` answer 422 "not available yet". Marketing workbooks are therefore read client-side into the editor; collection workbooks cannot be imported.
2. No upload purpose for dispute evidence (`uploadPlanningFile` purposes: import_xlsx, payment_proof, settlement_evidence) and `FollowupAction` has no document field, so disputes cannot carry documents.
3. `Refund` rows carry no `booking_id` (only settlement and payment IDs), so the refund list cannot show the customer.
4. No operation lists or returns the latest forecast for a scenario; the app remembers the last forecast ID opened per browser (`forecastMemory`).
5. (Resolved by supplement 1 `lookupPlanningUsers`; untested live.)
6. Notification and action links written by the server (`/finance/payments`, `/finance/refunds`, `/finance/collections`, `/milestones/billing`, `/planning/actions`) are not app routes; mapped on the frontend.
7. (Resolved by supplement 1 certificates; untested live.)
8. Financial impact of delays is approximated from forecast entries whose expected date is later than the contract date; there is no server figure for it. "Expected receipts" and "Potential collections" rely on a forecast being opened first.
9. Import columns are mapped by heading, or by column letter A–ZZ for a headingless column (matches the server's rule); marketing/receivables fields are undefined server-side.
10. The PM "affected agreements" preview still has no RC2 operation.

## Outstanding
- No live-backend journey; `e2e/live-smoke.mjs` is written but has never run.
- Salesperson/partner split, inventory exclusion reasons and a revision-reason timeline are not built (need payload fields not in RC2).
- Sidebar parent items also highlight on child routes (prefix matching).
- Pre-existing failing tests (see below) are untouched.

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

## Commands run (this pass)
- `node scripts/diff-rc2-runtime.mjs contract/…rc2.json ../Construction_backend/docs/sales-planning/openapi.json`
- `node scripts/gen-rc2-types.mjs` (adds `requiredQuery`), `npm run check`, `npm test`.
