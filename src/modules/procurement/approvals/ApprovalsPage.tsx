import type { ComponentType, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { rc5 } from '@shared/api/planning'
import { Badge, Button, Card, Checkbox, DataTable, FormField, type Column } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import {
  actionLabel,
  Boundary,
  docPath,
  invalidateProcurement,
  KIND_LABEL,
  LoadMore,
  Money,
  reviews,
  stamp,
  StatusBadge,
  useAccess,
  useHere,
  useListFilters,
  useOptionLabel,
  useP5Pages,
  useRecord,
  Workspace,
  type DocKind,
  type Kind,
  type Status,
} from '../core'
import { PolicyDetail } from '../setup'
import { BeneficiaryDetail, useBeneficiary, VendorDetail } from '../vendors'
import { ItemDetail, StoreDetail } from '../catalogue'
import { RequisitionDetail } from '../requisitions'
import { AwardDetail, QuoteDetail, RfqDetail } from '../tenders'
import { OrderDetail } from '../orders'
import { ReceiptDetail } from '../receiving'
import { InspectionDetail } from '../quality'
import { ReturnDetail } from '../returns'
import { StockDetail } from '../stock'
import { AdjustmentDetail, AdvanceDetail, InvoiceDetail, PaymentDetail, SettlementDetail } from '../payables'
import { kindOptions } from '../reports/DocPicker'

type Approval = rc5.Rc5Approval
type Detail = ComponentType<{ id: string; onChanged?: () => void }>

/** The owner screen's own detail for each family; each carries its single ActionBar, so the decision is taken there once. */
const DETAIL: Record<Kind, Detail> = {
  policy: PolicyDetail,
  vendor: VendorDetail,
  beneficiary: BeneficiaryDetail,
  item: ItemDetail,
  store: StoreDetail,
  requisition: RequisitionDetail,
  rfq: RfqDetail,
  quote: QuoteDetail,
  award: AwardDetail,
  order: OrderDetail,
  receipt: ReceiptDetail,
  inspection: InspectionDetail,
  return: ReturnDetail,
  stock: StockDetail,
  invoice: InvoiceDetail,
  adjustment: AdjustmentDetail,
  advance: AdvanceDetail,
  payment: PaymentDetail,
  settlement: SettlementDetail,
}

/**
 * P27 Procurement and AP approvals (rc5ListApprovals): the review queue, filtered by `?mine=1` and `?kind=`, with `?open=<review>`
 * showing that review beside the queue. The decision is submitted once through the source family's own action (rc5Act…) in
 * its detail; afterwards the queue (which the Action Center reads too) is asked again. Opening a review decides nothing and
 * does not touch notification read state.
 */
export function ApprovalsPage() {
  const { projectId } = useAccess()
  const f = useListFilters()
  const user = useOptionLabel('user')
  const mine = f.get('mine') === '1'
  const kind = (f.get('kind') || undefined) as Kind | undefined
  const openId = f.get('open')
  const pages = useP5Pages(`appr:${projectId}:${mine}:${kind ?? ''}`, (cursor) =>
    reviews.approvals(projectId, { mine: mine || undefined, kind, cursor, limit: 50 }),
  )
  const refresh = () => {
    invalidateProcurement()
    pages.query.reload()
  }
  const selected = openId ? pages.items.find((a) => a.id === openId) : undefined

  const cols: Column<Approval>[] = [
    {
      id: 'subj',
      header: 'Review of',
      render: (a) => (
        <button type="button" className="text-left text-brand hover:underline" onClick={() => f.set('open', a.id)}>
          {KIND_LABEL[a.subject.kind]} · v{a.subject_version}
        </button>
      ),
    },
    { id: 'lvl', header: 'Level', render: (a) => a.level },
    { id: 'by', header: 'Requested by', render: (a) => user(a.requested_by) },
    { id: 'to', header: 'Assigned to', render: (a) => (a.assigned_to ? user(a.assigned_to) : 'Unassigned') },
    { id: 'due', header: 'Due', render: (a) => <Due at={a.due_at} /> },
    { id: 'act', header: 'Allowed actions', render: (a) => a.actions.map(actionLabel).join(', ') || 'None for you' },
  ]

  return (
    <Workspace id="P27" chips={[mine && 'My queue', kind && KIND_LABEL[kind]]}>
      <div className={`grid gap-4 ${openId ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : ''}`}>
        <Card padded={false} className={openId ? 'hidden lg:block' : undefined}>
          <div className="grid gap-3 border-b border-line px-4 py-3 sm:grid-cols-2">
            <FormField label="Family">
              <NamedSelect options={kindOptions()} placeholder="Every family" value={kind ?? ''} onChange={(v) => f.set('kind', v)} />
            </FormField>
            <div className="flex items-end pb-2">
              <Checkbox label="Only reviews assigned to me" checked={mine} onChange={(e) => f.set('mine', e.target.checked ? '1' : '')} />
            </div>
          </div>
          <Boundary
            state={pages.query}
            what="The review queue"
            isEmpty={(d) => d.items.length === 0}
            emptyTitle="Nothing waiting for review"
            emptyHint={mine ? 'Nothing is assigned to you with these filters.' : 'No open reviews match these filters.'}
          >
            {() => (
              <>
                <div className={openId ? 'hidden' : 'hidden md:block'}>
                  <DataTable embedded rowKey={(a) => a.id} rows={pages.items} columns={cols} />
                </div>
                <ul className={`flex flex-col divide-y divide-line ${openId ? '' : 'md:hidden'}`}>
                  {pages.items.map((a) => (
                    <li key={a.id} className={`px-4 py-3 ${a.id === openId ? 'bg-brand/5' : ''}`}>
                      <button
                        type="button"
                        className="flex w-full flex-col gap-1 text-left"
                        aria-current={a.id === openId ? 'true' : undefined}
                        onClick={() => f.set('open', a.id)}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-medium text-brand">{KIND_LABEL[a.subject.kind]}</span>
                          <span className="text-caption">Level {a.level}</span>
                        </span>
                        <span className="text-caption text-foreground-body">Requested by {user(a.requested_by)}</span>
                        <span className="text-caption">
                          <Due at={a.due_at} />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <LoadMore pages={pages} />
              </>
            )}
          </Boundary>
        </Card>
        {openId && (
          <section aria-label="Review" className="flex min-w-0 flex-col gap-3">
            <div>
              <Button size="sm" variant="outline" onClick={() => f.set('open', '')}>
                Back to the queue
              </Button>
            </div>
            {selected ? (
              <Review key={selected.id} approval={selected} onChanged={refresh} />
            ) : pages.query.status === 'ready' ? (
              <Card>
                <p className="text-body text-foreground-muted">
                  This review is not in the queue shown (it may be decided, reassigned or on a later page).
                </p>
              </Card>
            ) : null}
          </section>
        )}
      </div>
    </Workspace>
  )
}

function Due({ at }: { at: string | null }) {
  if (!at) return <span className="text-foreground-muted">No due date</span>
  const late = Date.parse(at) < Date.now()
  return (
    <span className="flex flex-wrap items-center gap-1">
      {stamp(at)}
      {late && <Badge tone="danger">Overdue</Badge>}
    </span>
  )
}

/** One review: level, people, due date, version under review against the current one, amount and allowed actions, then the detail. */
function Review({ approval: a, onChanged }: { approval: Approval; onChanged: () => void }) {
  const user = useOptionLabel('user')
  const here = useHere()
  const D = DETAIL[a.subject.kind]
  return (
    <>
      <Card>
        <h2 className="mb-2 text-subheading font-semibold">
          {KIND_LABEL[a.subject.kind]} · level {a.level}
        </h2>
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-body sm:grid-cols-2">
          <Fact label="Requested by">{user(a.requested_by)}</Fact>
          <Fact label="Assigned to">{a.assigned_to ? user(a.assigned_to) : 'Unassigned'}</Fact>
          <Fact label="Due">
            <Due at={a.due_at} />
          </Fact>
          <Fact label="Allowed actions for you">{a.actions.map(actionLabel).join(', ') || 'None'}</Fact>
          {a.subject.kind === 'beneficiary' ? (
            <BeneficiaryVersion id={a.subject.id} reviewed={a.subject_version} />
          ) : (
            <DocVersion kind={a.subject.kind} id={a.subject.id} reviewed={a.subject_version} />
          )}
        </dl>
        <p className="mt-3 text-caption text-foreground-muted">
          Decide in the record below; the decision is recorded once against this review. You cannot decide something you
          prepared. Notifications keep their own read state.{' '}
          <Link className="text-brand hover:underline" to={docPath(a.subject.kind, a.subject.id, here)}>
            Open on its own screen
          </Link>
        </p>
      </Card>
      <D id={a.subject.id} onChanged={onChanged} />
    </>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-caption text-foreground-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function Stale({ reviewed, current, status }: { reviewed: number; current: number | undefined; status?: Status }) {
  return (
    <>
      <Fact label="Version">
        Under review v{reviewed}
        {current !== undefined && ` · current v${current}`} {status && <StatusBadge status={status} />}
      </Fact>
      {current !== undefined && current !== reviewed && (
        <p role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-caption sm:col-span-2">
          The record changed after this review was opened (v{reviewed} → v{current}). A decision on the old version is refused;
          reload the queue before deciding.
        </p>
      )}
    </>
  )
}

function DocVersion({ kind, id, reviewed }: { kind: DocKind; id: string; reviewed: number }) {
  const q = useRecord(kind, id)
  const r = q.data
  return (
    <>
      <Stale reviewed={reviewed} current={r?.version} status={r?.status} />
      <Fact label="Amount (gross)">
        <Money value={r?.amounts?.gross ?? null} strong />
      </Fact>
      <Fact label="Net">
        <Money value={r?.amounts?.net ?? null} />
      </Fact>
    </>
  )
}

function BeneficiaryVersion({ id, reviewed }: { id: string; reviewed: number }) {
  const q = useBeneficiary(id)
  return <Stale reviewed={reviewed} current={q.data?.version} status={q.data?.status} />
}
