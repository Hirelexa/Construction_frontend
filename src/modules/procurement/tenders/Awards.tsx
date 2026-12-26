import { useState } from 'react'
import { Link, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, DataTable, FormField, Textarea } from '@shared/components'
import type { rc5 } from '@shared/api/planning'
import {
  ActionBar,
  allPages,
  AuditTrail,
  Boundary,
  compareDecimal,
  DraftFooter,
  editPermission,
  localDate,
  Money,
  newLineKey,
  qty,
  RecordHeader,
  Register,
  docPath,
  screen,
  sourcing,
  useAccess,
  useDraft,
  useOptionLabel,
  useP5Query,
  useRecord,
  Workspace,
  type Status,
} from '../core'
import { DecimalInput, EDITABLE, Facts, RecordRoute, Section, sumQty, unitRate, useCanPrepare } from '../setup/kit'
import { BidNote, DocPicker, NeedLabel, useNeed } from './shared'

type Award = rc5.Rc5Award
type Winner = rc5.Rc5Winner
type Row = rc5.Rc5Comparison
type AwardRecord = rc5.Rc5AwardRecord

const AWARD_STATUSES: readonly Status[] = ['draft', 'submitted', 'returned', 'rejected', 'approved', 'cancelled', 'superseded']
const P09 = screen('P09').path

/** P09 Comparison and award. */
export function AwardsPage() {
  return (
    <Routes>
      <Route index element={<AwardHome />} />
      <Route path="new" element={<NewAward />} />
      <Route path=":id" element={<RecordRoute screenId="P09" kind="award" render={(id) => <AwardDetail id={id} />} />} />
    </Routes>
  )
}

function AwardHome() {
  const nav = useNavigate()
  const prepare = useCanPrepare('award')
  return (
    <Workspace
      id="P09"
      actions={
        prepare ? (
          <Button variant="primary" onClick={() => nav(`${P09}/new`)}>
            Compare and award
          </Button>
        ) : undefined
      }
    >
      <Register kind="award" statuses={AWARD_STATUSES} filters={['status', 'search', 'dates', 'vendor']} />
    </Workspace>
  )
}

const refKey = (r: rc5.Rc5Ref) => `${r.id}:${r.line_key ?? ''}`

/** Every comparison row of one RFQ (all pages, bounded), so the lowest offer is never judged from page one. */
function useComparison(rfqId: string | undefined) {
  const { projectId } = useAccess()
  return useP5Query(
    `cmp:${projectId}:${rfqId ?? ''}`,
    () => allPages((cursor) => sourcing.compare(projectId, rfqId as string, { cursor, limit: 100 }), 2000),
    Boolean(rfqId),
  )
}

/** Groups rows by requisition line and marks, per group, the lowest landed price per comparable unit among eligible offers. */
function grouped(rows: readonly Row[]) {
  const groups = new Map<string, Row[]>()
  for (const r of rows) groups.set(refKey(r.need), [...(groups.get(refKey(r.need)) ?? []), r])
  return [...groups.entries()].map(([key, list]) => {
    const eligible = list.filter((r) => r.eligible)
    const lowest = eligible.reduce<string | null>((m, r) => (m === null || compareDecimal(r.comparable_unit, m) < 0 ? r.comparable_unit : m), null)
    return { key, need: list[0].need, rows: list, lowest }
  })
}
const isLowest = (r: Row, lowest: string | null) => r.eligible && lowest !== null && compareDecimal(r.comparable_unit, lowest) === 0

function NewAward() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [rfqId, setRfqId] = useState(params.get('rfq') ?? '')
  const rfq = useRecord('rfq', rfqId || undefined)
  return (
    <Workspace id="P09" record="New award">
      <Card>
        <div className="flex flex-col gap-4">
          <FormField label="Closed RFQ to award" required>
            <DocPicker kind="rfq" statuses={['closed']} label="RFQ" value={rfqId} onChange={setRfqId} />
          </FormField>
          {rfqId && (
            <Boundary state={rfq} what="The RFQ">
              {(r) => (
                <AwardEditor
                  key={`${r.id}:${r.version}`}
                  initial={{ rfq: { kind: 'rfq', id: r.id, version: r.version }, selection_reason: '', lines: [] }}
                  onSaved={(a) => nav(docPath('award', a.id))}
                  onCancel={() => nav(P09)}
                />
              )}
            </Boundary>
          )}
        </div>
      </Card>
    </Workspace>
  )
}

function AwardEditor({
  initial,
  existing,
  onSaved,
  onCancel,
  onReload,
}: {
  initial: Award
  existing?: AwardRecord
  onSaved: (r: AwardRecord) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const draft = useDraft('award', initial, existing ? { id: existing.id, version: existing.version } : null)
  const prepare = useCanPrepare('award')
  const cmp = useComparison(draft.data.rfq.id)
  const d = draft.data
  const e = draft.fields
  const set = (patch: Partial<Award>) => draft.setData((x) => ({ ...x, ...patch }))
  const winnerOf = (r: Row) => d.lines.find((w) => refKey(w.offer) === refKey(r.quote_line))
  const allocate = (r: Row, quantity: string) =>
    draft.setData((x) => {
      const others = x.lines.filter((w) => refKey(w.offer) !== refKey(r.quote_line))
      if (!quantity) return { ...x, lines: others }
      const prior = x.lines.find((w) => refKey(w.offer) === refKey(r.quote_line))
      const w: Winner = { key: prior?.key ?? newLineKey(), offer: r.quote_line, quantity }
      return { ...x, lines: [...others, w] }
    })
  const groups = cmp.status === 'ready' ? grouped(cmp.data.items) : []
  const chosen = groups.flatMap((g) => g.rows.filter((r) => winnerOf(r)).map((r) => ({ r, g })))
  const nonLowest = chosen.some(({ r, g }) => !isLowest(r, g.lowest))
  const needsWaiver = chosen.some(({ r }) => !r.eligible || r.flags.length > 0)
  return (
    <div className="flex flex-col gap-4">
      <BidNote />
      <p role="note" className="rounded-control bg-info-soft px-3 py-2 text-caption">
        Nothing is selected for you. The lowest eligible price per comparable unit is marked; enter a quantity against each offer you
        choose. A line may be split between suppliers within what remains to be sourced.
      </p>
      <Boundary state={cmp} what="The comparison" isEmpty={(c) => c.items.length === 0} emptyTitle="No eligible offers to compare">
        {(c) => (
          <div className="flex flex-col gap-4">
            {!c.complete && (
              <p role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
                Not every offer could be loaded, so the lowest price marked below may not be the lowest overall.
              </p>
            )}
            {groups.map((g) => (
              <CompareGroup key={g.key} group={g} winnerOf={winnerOf} onAllocate={allocate} errors={e} lines={d.lines} />
            ))}
          </div>
        )}
      </Boundary>
      {e.lines && <p className="text-caption text-danger">{e.lines}</p>}
      <FormField label={nonLowest ? 'Selection reason (why a higher-cost offer is chosen)' : 'Selection reason'} required error={e.selection_reason}>
        <Textarea maxLength={1000} value={d.selection_reason} onChange={(ev) => set({ selection_reason: ev.target.value })} />
      </FormField>
      {nonLowest && d.selection_reason.trim().length < 3 && (
        <p className="text-caption text-warning">An offer other than the lowest eligible one is chosen: explain why.</p>
      )}
      <FormField label={needsWaiver ? 'Waiver reason (required: a chosen offer carries flags)' : 'Waiver reason (only if a policy condition is waived)'} error={e.waiver_reason}>
        <Textarea maxLength={1000} value={d.waiver_reason ?? ''} onChange={(ev) => set({ waiver_reason: ev.target.value || undefined })} />
      </FormField>
      {needsWaiver && (d.waiver_reason ?? '').trim().length < 3 && (
        <p className="text-caption text-warning">A chosen offer is flagged or not eligible: record the waiver and its reason.</p>
      )}
      <DraftFooter draft={draft} revising={Boolean(existing)} canEdit={prepare} onReload={onReload} onSaved={(r) => onSaved(r)} />
      {onCancel && (
        <Button variant="ghost" className="self-start" onClick={onCancel}>
          Cancel
        </Button>
      )}
    </div>
  )
}

function CompareGroup({
  group,
  winnerOf,
  onAllocate,
  errors,
  lines,
  readOnly,
}: {
  group: ReturnType<typeof grouped>[number]
  winnerOf: (r: Row) => Winner | undefined
  onAllocate?: (r: Row, quantity: string) => void
  errors?: Record<string, string>
  lines?: readonly Winner[]
  readOnly?: boolean
}) {
  const vendor = useOptionLabel('vendor')
  const { line } = useNeed(group.need)
  const allocated = sumQty(group.rows.map((r) => winnerOf(r)?.quantity).filter((q): q is string => Boolean(q)))
  const over = allocated && line ? compareDecimal(allocated, line.quantity, 3) > 0 : false
  return (
    <section className="flex flex-col gap-2 rounded-card border border-line p-4" aria-label="Offers for one requisition line">
      <NeedLabel need={group.need} />
      <div className="hidden md:block">
        <DataTable
          embedded
          rowKey={(r) => refKey(r.quote_line)}
          rows={group.rows}
          columns={[
            { id: 'v', header: 'Supplier', render: (r) => vendor(r.vendor_id) },
            { id: 'o', header: 'Offered', render: (r) => qty(r.offered) },
            { id: 'u', header: 'Landed per unit', render: (r) => <span className="tabular-nums">{unitRate(r.comparable_unit)}</span> },
            { id: 'l', header: 'Landed total', render: (r) => <Money value={r.landed} /> },
            { id: 'd', header: 'Delivery', render: (r) => localDate(r.delivery_on) },
            { id: 'e', header: 'Eligibility', render: (r) => <Eligibility r={r} lowest={group.lowest} /> },
            { id: 'f', header: 'Flags', render: (r) => (r.flags.length ? r.flags.join('; ') : '—') },
            {
              id: 'a',
              header: readOnly ? 'Awarded' : 'Award quantity',
              render: (r) =>
                readOnly ? (
                  winnerOf(r) ? <strong>{qty(winnerOf(r)?.quantity)}</strong> : '—'
                ) : (
                  <AllocationInput r={r} value={winnerOf(r)?.quantity ?? ''} onAllocate={onAllocate} errors={errors} lines={lines} />
                ),
            },
          ]}
        />
      </div>
      <ul className="flex flex-col divide-y divide-line md:hidden">
        {group.rows.map((r) => (
          <li key={refKey(r.quote_line)} className="flex flex-col gap-1 py-3 text-caption">
            <span className="flex items-center justify-between gap-2">
              <span className="text-body font-medium">{vendor(r.vendor_id)}</span>
              <Eligibility r={r} lowest={group.lowest} />
            </span>
            <span>
              {unitRate(r.comparable_unit)} per unit · <Money value={r.landed} /> landed · {qty(r.offered)} offered
            </span>
            <span>Delivery {localDate(r.delivery_on)}</span>
            {r.flags.length > 0 && <span className="text-warning">{r.flags.join('; ')}</span>}
            {readOnly ? (
              winnerOf(r) && <strong>Awarded {qty(winnerOf(r)?.quantity)}</strong>
            ) : (
              <AllocationInput r={r} value={winnerOf(r)?.quantity ?? ''} onAllocate={onAllocate} errors={errors} lines={lines} />
            )}
          </li>
        ))}
      </ul>
      <p className="text-caption">
        Allocated {allocated ? qty(allocated) : '—'}
        {line ? ` of ${qty(line.quantity)} requested` : ''} (guidance; the server checks what remains)
        {over && (
          <Badge tone="warning" className="ml-2">
            More than requested
          </Badge>
        )}
      </p>
    </section>
  )
}

function Eligibility({ r, lowest }: { r: Row; lowest: string | null }) {
  if (!r.eligible) return <Badge tone="danger">Not eligible</Badge>
  return isLowest(r, lowest) ? <Badge tone="success">Lowest eligible</Badge> : <Badge tone="neutral">Eligible</Badge>
}

function AllocationInput({
  r,
  value,
  onAllocate,
  errors,
  lines,
}: {
  r: Row
  value: string
  onAllocate?: (r: Row, quantity: string) => void
  errors?: Record<string, string>
  lines?: readonly Winner[]
}) {
  const i = lines?.findIndex((w) => refKey(w.offer) === refKey(r.quote_line)) ?? -1
  const err = i >= 0 ? (errors?.[`lines.${i}.quantity`] ?? errors?.[`lines.${i}.offer`]) : undefined
  return (
    <div className="flex flex-col gap-1">
      <DecimalInput places={3} label="Award quantity" value={value} placeholder="Not chosen" invalid={Boolean(err)} onChange={(v) => onAllocate?.(r, v)} />
      {err && <span className="text-caption text-danger">{err}</span>}
    </div>
  )
}

/** P09 award detail: the comparison as decided, reasons, approval and the hand-off to ordering. Reusable by the approvals screen. */
export function AwardDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const { can } = useAccess()
  const q = useRecord('award', id)
  const prepare = useCanPrepare('award')
  const [editing, setEditing] = useState(false)
  const done = () => {
    q.reload()
    onChanged?.()
  }
  return (
    <div className="flex flex-col gap-4">
      <Boundary state={q} what="The award">
        {(r) => (
          <>
            <RecordHeader kind="award" record={r} actions={<ActionBar kind="award" record={r} onDone={done} />}>
              <div className="flex flex-wrap items-center gap-3">
                {prepare && EDITABLE.has(r.status) && !editing && (
                  <Button size="sm" onClick={() => setEditing(true)}>
                    Edit
                  </Button>
                )}
                {/* Only the award reference goes to ordering; the order screen reads the approved shares itself. */}
                {r.status === 'approved' && can(editPermission('order')) && (
                  <Link className="text-caption font-medium text-brand hover:underline" to={`${screen('P10').path}/new?award=${r.id}`}>
                    Prepare purchase orders from this award
                  </Link>
                )}
              </div>
              {editing ? (
                <AwardEditor
                  key={r.version}
                  initial={r.data}
                  existing={r}
                  onCancel={() => setEditing(false)}
                  onReload={done}
                  onSaved={() => {
                    setEditing(false)
                    done()
                  }}
                />
              ) : (
                <Facts
                  items={[
                    ['RFQ', <Link key="r" className="text-brand hover:underline" to={docPath('rfq', r.data.rfq.id)}>Open RFQ (version {r.data.rfq.version})</Link>],
                    ['Selection reason', r.data.selection_reason],
                    ['Waiver', r.data.waiver_reason ?? 'None'],
                    ['Awarded lines', String(r.data.lines.length)],
                  ]}
                />
              )}
            </RecordHeader>
            {!editing && <AwardedComparison award={r} />}
            <AuditTrail subjectId={r.id} />
          </>
        )}
      </Boundary>
    </div>
  )
}

function AwardedComparison({ award }: { award: AwardRecord }) {
  const cmp = useComparison(award.data.rfq.id)
  const winnerOf = (r: Row) => award.data.lines.find((w) => refKey(w.offer) === refKey(r.quote_line))
  return (
    <Section title="Comparison and allocation">
      <BidNote />
      <Boundary state={cmp} what="The comparison" isEmpty={(c) => c.items.length === 0} emptyTitle="The comparison is not available">
        {(c) => {
          const groups = grouped(c.items)
          const shown = new Set(c.items.map((x) => refKey(x.quote_line)))
          const unseen = award.data.lines.filter((w) => !shown.has(refKey(w.offer)))
          return (
            <div className="mt-2 flex flex-col gap-3">
              {groups.map((g) => (
                <CompareGroup key={g.key} group={g} winnerOf={winnerOf} readOnly />
              ))}
              {unseen.length > 0 && (
                <p className="text-caption text-foreground-muted">
                  {unseen.length} awarded line{unseen.length === 1 ? ' is' : 's are'} not in the comparison released to you.
                </p>
              )}
            </div>
          )
        }}
      </Boundary>
    </Section>
  )
}
