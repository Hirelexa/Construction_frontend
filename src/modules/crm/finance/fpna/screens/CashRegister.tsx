import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button, Card, DataTable, Drawer, FormField, Input } from '@shared/components'
import { fpna, fromPaise, toPaise, type rc4 } from '@shared/api/planning'
import { NamedSelect, QueryBoundary, displayMoney } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { LookupField } from '../LookupField'
import { usePagedList } from '../usePagedList'
import { LoadMore, Money, SourceList } from '../ui'
import { label } from '../format'
import { collectionLabel, collectionState } from '../collectionState'
import { sourceHref } from '../sourceLink'
import { CollectionBasis } from '../CollectionBasis'
import CollectionDates from '../CollectionDates'
import ClassifiedCash from '../ClassifiedCash'

const STAGES = ['planned', 'committed', 'invoiced', 'recorded', 'cleared', 'reversed']

/**
 * S11 inflows and S12 outflows. One register, filtered by direction: it lists each obligation at the
 * furthest stage it has reached (planned → committed → invoiced → recorded → cleared), with its
 * remaining amount and clearance reference. Money is posted at the source (an invoice, a bill, a
 * receipt), so this screen links there and offers no second posting form. Financing (loans) is shown
 * apart from operating money and is never revenue.
 */
/** A cash entry that is one leg of a transfer between projects. */
const isTransferLeg = (c: rc4.Rc4Cash) => c.source.entity_type === 'transfer'

export default function CashRegister({ direction }: { direction: 'in' | 'out' }) {
  const { projectId, range, scope, today } = useFpna()
  const [search, setSearch] = useSearchParams()
  const [open, setOpen] = useState<string | null>(null)
  const f = {
    start: search.get('start') ?? range.start,
    end: search.get('end') ?? range.end,
    stage: search.get('stage') ?? '',
    source_module: search.get('source_module') ?? '',
    department_id: search.get('department_id') ?? '',
  }
  const set = (k: string, v: string) =>
    setSearch(
      (p) => {
        const n = new URLSearchParams(p)
        if (v) n.set(k, v)
        else n.delete(k)
        return n
      },
      { replace: true },
    )
  const valid = f.end >= f.start
  const list = usePagedList(
    `fpna-cash:${projectId}:${scope}:${direction}:${JSON.stringify(f)}`,
    (cursor) =>
      fpna.cash.list(projectId, {
        start: f.start,
        end: f.end,
        scope,
        direction,
        ...(f.stage ? { stage: f.stage } : {}),
        ...(f.source_module ? { source_module: f.source_module } : {}),
        ...(f.department_id ? { department_id: f.department_id } : {}),
        limit: 50,
        cursor,
      }),
    valid,
  )
  const sum = (items: readonly rc4.Rc4Cash[], k: 'amount' | 'remaining') =>
    fromPaise(items.reduce((a, c) => a + toPaise(c[k]), 0n))
  const columns = () => [
    {
      id: 's',
      header: 'Source',
      render: (c: rc4.Rc4Cash) => (
        <button className="text-left text-brand hover:underline" onClick={() => setOpen(c.id)}>
          {isTransferLeg(c) ? 'Internal transfer' : label(c.source.module)} · {c.source.reference}
        </button>
      ),
    },
    { id: 'k', header: 'Class', render: (c: rc4.Rc4Cash) => label(c.class) },
    { id: 'g', header: 'Stage', render: (c: rc4.Rc4Cash) => label(c.stage) },
    { id: 'a', header: 'Amount', render: (c: rc4.Rc4Cash) => <Money value={c.amount} /> },
    { id: 'r', header: 'Remaining', render: (c: rc4.Rc4Cash) => <Money value={c.remaining} /> },
    ...(direction === 'in'
      ? [
          {
            id: 'q',
            header: 'Collection status',
            render: (c: rc4.Rc4Cash) => collectionLabel(collectionState(c, today)),
          },
        ]
      : []),
    { id: 'd', header: 'Due', render: (c: rc4.Rc4Cash) => c.due_on ?? '—' },
    { id: 'f', header: 'Expected', render: (c: rc4.Rc4Cash) => c.forecast_on ?? '—' },
    { id: 'c', header: 'Cleared', render: (c: rc4.Rc4Cash) => c.cleared_on ?? '—' },
    { id: 'b', header: 'Bank reference', render: (c: rc4.Rc4Cash) => c.bank_ref ?? '—' },
  ]
  return (
    <div className="flex flex-col gap-4">
      {direction === 'in' && <CollectionBasis />}
      {direction === 'in' && <CollectionDates />}
      <ClassifiedCash direction={direction} />
      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <FormField label="From (inclusive)">
            <Input type="date" value={f.start} onChange={(e) => set('start', e.target.value)} />
          </FormField>
          <FormField label="To">
            <Input type="date" value={f.end} onChange={(e) => set('end', e.target.value)} />
          </FormField>
          <FormField label="Stage">
            <NamedSelect
              options={STAGES.map((s) => ({ id: s, label: label(s) }))}
              placeholder="All stages"
              value={f.stage}
              onChange={(v) => set('stage', v)}
            />
          </FormField>
          <FormField label="Source module">
            <Input
              value={f.source_module}
              placeholder="e.g. finance"
              onChange={(e) => set('source_module', e.target.value.trim())}
            />
          </FormField>
          <LookupField
            kind="department"
            label="Department"
            value={f.department_id}
            onChange={(id) => set('department_id', id)}
          />
        </div>
        {!valid && (
          <p role="alert" className="mt-2 text-caption text-danger">
            The end date cannot be before the start date.
          </p>
        )}
      </Card>
      {valid && (
        <QueryBoundary
          query={list.query}
          what={direction === 'in' ? 'Cash inflows' : 'Cash outflows'}
          operations={['rc4ListCash']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="Nothing in this range"
          emptyHint="Widen the dates or clear a filter."
        >
          {() => {
            const operating = list.items.filter((c) => c.class !== 'financing')
            const financing = list.items.filter((c) => c.class === 'financing')
            return (
              <>
                {list.hasMore && (
                  <p role="status" className="text-caption text-foreground-muted">
                    Totals cover the {list.items.length} rows loaded so far.
                  </p>
                )}
                <Card padded={false}>
                  <h3 className="px-4 pt-3 text-label font-medium">
                    {direction === 'in'
                      ? 'Operating and investing inflows'
                      : 'Operating and investing outflows'}
                  </h3>
                  <DataTable
                    embedded
                    rowKey={(c) => c.id}
                    rows={operating}
                    emptyMessage="None in this range."
                    columns={columns()}
                  />
                  <p className="px-4 py-2 text-caption text-foreground-muted">
                    Amount {displayMoney(sum(operating, 'amount'))} · remaining{' '}
                    {displayMoney(sum(operating, 'remaining'))}
                  </p>
                  {operating.some(isTransferLeg) && (
                    <p className="px-4 pb-2 text-caption text-foreground-muted">
                      Includes {operating.filter(isTransferLeg).length} internal transfer leg
                      {operating.filter(isTransferLeg).length === 1 ? '' : 's'} (
                      {displayMoney(sum(operating.filter(isTransferLeg), 'amount'))}). Money moved
                      between projects is neither income nor spending; the consolidated forecast
                      leaves a transfer out once both legs are matched to the bank.
                    </p>
                  )}
                  <LoadMore list={list} />
                </Card>
                <Card padded={false}>
                  <h3 className="px-4 pt-3 text-label font-medium">
                    {direction === 'in'
                      ? 'Financing received (loans) — not revenue'
                      : 'Financing paid (principal, interest, fees)'}
                  </h3>
                  <DataTable
                    embedded
                    rowKey={(c) => c.id}
                    rows={financing}
                    emptyMessage="No financing movements in this range."
                    columns={columns()}
                  />
                  <p className="px-4 py-2 text-caption text-foreground-muted">
                    Amount {displayMoney(sum(financing, 'amount'))}
                  </p>
                </Card>
              </>
            )
          }}
        </QueryBoundary>
      )}
      {open && <CashDrawer id={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function CashDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { projectId } = useFpna()
  const q = useRc2Query(`fpna-cash-one:${projectId}:${id}`, () => fpna.cash.get(projectId, id))
  return (
    <Drawer open title="Cash movement" subtitle={id.slice(0, 8)} onClose={onClose}>
      <QueryBoundary query={q} what="Cash movement" operations={['rc4GetCash']}>
        {(c) => (
          <div className="flex flex-col gap-3">
            <dl className="grid grid-cols-2 gap-3 text-body">
              <div>
                <dt className="text-caption text-foreground-muted">Obligation</dt>
                <dd>{c.obligation_key}</dd>
              </div>
              <div>
                <dt className="text-caption text-foreground-muted">Stage</dt>
                <dd>{label(c.stage)}</dd>
              </div>
              <div>
                <dt className="text-caption text-foreground-muted">Amount</dt>
                <dd>
                  <Money value={c.amount} />
                </dd>
              </div>
              <div>
                <dt className="text-caption text-foreground-muted">Remaining</dt>
                <dd>
                  <Money value={c.remaining} />
                </dd>
              </div>
            </dl>
            <SourceList sources={[c.source]} />
            {sourceHref(c.source) && (
              <Link className="text-brand hover:underline" to={sourceHref(c.source)!}>
                Open the source to act on it
              </Link>
            )}
            <p className="text-caption text-foreground-muted">
              Cash is posted where it arises. This register only reads it.
            </p>
            <Button onClick={onClose}>Close</Button>
          </div>
        )}
      </QueryBoundary>
    </Drawer>
  )
}
