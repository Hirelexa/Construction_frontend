# Procurement and AP core (RC5, lead-owned)

Contract: `construction_docs/procurement/contract/Bonsai_RC5_OpenAPI.json` (1.0.0-rc.5.1, sha256 `32548aba…11bc7`),
generated to `src/shared/api/planning/rc5.generated.ts` and exported as the `rc5` namespace from `@shared/api/planning`
(`import type { rc5 } from '@shared/api/planning'`). Rules: `../Implementation_References/RC5_Parallel/RC5_Rules.md` and
`RC4_Bridge.md`.

Import everything from `../core` (or `@modules/procurement/core`). Never edit files in this folder from a domain folder.

## Shape of a screen

- Each domain folder exports page components from its `index.ts`. The lead mounts each at its canonical path with `/*`,
  inside `<ProcurementProvider>`, so a page uses nested `<Routes>`: `index` (register), `new` (create), `:id` (detail).
  Canonical paths are in `routes.ts` (`screen('P10').path`); a record's address is `docPath(kind, id, from)`.
- Wrap each page in `<Workspace id="P10" record={ref} chips={[...]}>`. It draws the breadcrumb and the project.
- `useAccess()` gives `projectId`, `ctx` (rc5GetContext), `can(key)`, `canAny(keys)` and `canAction(kind, record, action)`.
  - `can` intersects the role's grant and the server's effective `ctx.permissions`.
  - Never grant from route visibility or from the pipe-delimited `x-permission` summary.
  - `canAction` needs `record.actions` to list the action, plus the exact `x-action-permissions` key, and blocks
    self-decisions.

## Reads

- `useP5Query(key, (signal) => …)` returns `P5State`. Its states are `idle`, `loading`, `pending`, `unavailable` (404 with
  no envelope, 429 or 503), `denied` (403), `notfound` (neutral 404), `error` and `ready`.
- Put the project, filters, cutoff and cursor in `key`. Identity and grants are added by the hook.
- Render the state with `<Boundary state what isEmpty>`.
- `useP5Pages(key, (cursor, signal) => …)` gives cursor pages. Render `<LoadMore pages>` with it.
- Use `allPages(...)` when an aggregate must not come from page one. It reports `complete: false` when it stopped early.
- `useRecord(kind, id)` reads one record.
- `<Register kind=… filters=[…] columns=[…]>` is the searchable list. Its filters live in the URL, so they are restored on
  back navigation.

## Writes

- `useDraft(kind, initialData, existing?)` and `<DraftFooter draft revising canEdit onSaved>` give the flow data, preview,
  confirm, then create or revise.
  - An edit drops the preview's digest.
  - A 422 keeps the input and fills `draft.fields`; a 409 sets `draft.stale`.
  - Idempotency keys are per intent and reused only for an identical retry.
- `newLineKey()` gives each new line a stable UUID. Keep it while editing.
- `<PreviewPanel preview>` shows the server's amounts, blockers and review flags, per-line impact, and authority before and
  after.
- `<ActionBar kind record onDone extra={{ post: { match_digest } }}>` shows every allowed action. It handles reason,
  `approval_id` from the record, `effective_on` for reversals, 409 and invalidation. Never default to approve.
- Specific calls: `lookups`, `references`, `sourcing`, `stock`, `payables`, `beneficiaries`, `reviews`, `exportsApi`,
  `files`. Use `invalidateProcurement()` after any other confirmed write.

## Shared UI

- `Money` (INR, null shown as "—"), `StatusBadge`, `IssueList`, `AmountsGrid`, `FeedStrip`, `ErrorNote`, `describeError`
  and `fieldErrors`.
- `OptionSelect kind=… parentId` and `useOptionLabel(kind)` for lookups. Opaque ids stay internal.
- `EvidenceUpload purpose value onChange`, `EvidenceList ids` and `useAllClean(ids)`. Scan states are pending, clean,
  rejected and failed. Download is offered for clean files only, through the authenticated client.
- `ExportButton report scopeKey` and `TaskStatus task`: bounded polling, stopping at a terminal state, unmount or scope change.
- `RecordHeader kind record actions` and `AuditTrail subjectId`.
- Decimal guidance: `lineEstimate`, `sumMoney`, `subMoney`, `compareDecimal`.
- Formatting: `qty`, `inr`, `localDate`, `stamp`, `today(ctx.timezone)`.
- Labels: `STATUS_LABEL`, `actionLabel` and `KIND_LABEL`.

## Hard rules

Use exact decimal strings and never floats. The server owns financial totals, and an estimate is labelled as one.
- Never infer missing amounts from page one.
- Keep null, ₹0 and negative values distinct.
- Never show raw storage URLs, full account numbers or bank details, and never keep bank data in browser-persisted state.
- No "Send money"; no client-generated ledger or clearance.
- An automation grant alone never opens procurement or AP.
