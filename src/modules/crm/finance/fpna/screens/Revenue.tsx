import { useRef, useState } from 'react'
import { Button, Card, DataTable, FormField, Input, Textarea, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import {
  IntentKeys,
  fpna,
  moneyInput,
  salesPlans,
  sumMoney,
  toPaise,
  fromPaise,
  type rc4,
} from '@shared/api/planning'
import { NamedSelect, QueryBoundary, displayMoney, monthLabel } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { GroupedBars } from '../charts'
import { usePagedList } from '../usePagedList'
import { CoverageStrip, DecisionBar, LoadMore, Money, Panel, StatusBadge } from '../ui'

const diff = (a: string | null, b: string | null): string | null =>
  a === null || b === null ? null : fromPaise(toPaise(a) - toPaise(b))

/**
 * S10 Revenue planning. Bookings, billed value, collections, planned revenue and recognized revenue
 * are separate measures. Recognized revenue exists only when an accounting source supplies it; when
 * it does not, it is shown as unavailable with the reason and is never filled from customer receipts.
 */
export default function Revenue() {
  const { projectId, range, scope } = useFpna()
  const list = usePagedList(`fpna-rev:${projectId}:${scope}:${range.start}`, (cursor) =>
    fpna.revenue.list(projectId, { start: range.start, end: range.end, scope, limit: 50, cursor }),
  )
  return (
    <div className="flex flex-col gap-4">
      <QueryBoundary
        query={list.query}
        what="Revenue"
        operations={['rc4ListRevenue']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No revenue figures for this fiscal year"
      >
        {() => {
          const rows = list.items
          const periods = rows.map((r) => r.month)
          const noRecognized = rows.every((r) => r.recognized_revenue === null)
          return (
            <>
              <CoverageStrip coverage={uniqueCoverage(rows)} />
              {noRecognized && (
                <p role="status" className="rounded-control bg-info-soft px-3 py-2 text-caption">
                  Recognized revenue is unavailable: no accounting source has supplied it.
                  Collections are not used in its place.
                </p>
              )}
              <Card>
                <GroupedBars
                  periods={periods}
                  summary={`Bookings, billed, collected and planned revenue by month, ${periods.length} months`}
                  series={[
                    { name: 'Bookings', color: '#2563eb', values: rows.map((r) => r.bookings) },
                    { name: 'Billed', color: '#7c3aed', values: rows.map((r) => r.billed) },
                    { name: 'Collected', color: '#059669', values: rows.map((r) => r.collected) },
                    {
                      name: 'Planned revenue',
                      color: '#d97706',
                      values: rows.map((r) => r.planned_revenue),
                    },
                    {
                      name: 'Recognized revenue',
                      color: '#dc2626',
                      values: rows.map((r) => r.recognized_revenue),
                    },
                  ]}
                />
              </Card>
              <Card padded={false}>
                <DataTable
                  rowKey={(r) => `${r.project_id}${r.month}`}
                  rows={rows}
                  columns={[
                    { id: 'm', header: 'Month', render: (r) => monthLabel(r.month) },
                    { id: 'b', header: 'Bookings', render: (r) => <Money value={r.bookings} /> },
                    { id: 'i', header: 'Billed', render: (r) => <Money value={r.billed} /> },
                    { id: 'c', header: 'Collected', render: (r) => <Money value={r.collected} /> },
                    {
                      id: 'p',
                      header: 'Planned revenue',
                      render: (r) => <Money value={r.planned_revenue} />,
                    },
                    {
                      id: 'r',
                      header: 'Recognized revenue',
                      render: (r) => <Money value={r.recognized_revenue} />,
                    },
                    {
                      id: 'v1',
                      header: 'Billed − bookings',
                      render: (r) => <Money value={diff(r.billed, r.bookings)} />,
                    },
                    {
                      id: 'v2',
                      header: 'Collected − billed',
                      render: (r) => <Money value={diff(r.collected, r.billed)} />,
                    },
                    {
                      id: 'v3',
                      header: 'Recognized − planned',
                      render: (r) => (
                        <Money value={diff(r.recognized_revenue, r.planned_revenue)} />
                      ),
                    },
                  ]}
                />
                <LoadMore list={list} />
              </Card>
            </>
          )
        }}
      </QueryBoundary>
      <Plans />
    </div>
  )
}

function uniqueCoverage(rows: readonly rc4.Rc4Revenue[]): rc4.Rc4Coverage[] {
  const m = new Map<string, rc4.Rc4Coverage>()
  for (const r of rows)
    for (const c of r.coverage) if (!m.has(c.source) || c.status !== 'complete') m.set(c.source, c)
  return [...m.values()]
}

function Plans() {
  const { projectId, fiscalStart, can } = useFpna()
  const [creating, setCreating] = useState(false)
  const list = usePagedList(`fpna-rev-plans:${projectId}:${fiscalStart}`, (cursor) =>
    fpna.revenue.plans(projectId, { fiscal_start: fiscalStart, limit: 20, cursor }),
  )
  return (
    <Panel
      title="Annual revenue plans"
      actions={
        <Button
          size="sm"
          variant="primary"
          disabled={!can('fpna_revenue:edit')}
          onClick={() => setCreating(true)}
        >
          New revenue plan
        </Button>
      }
    >
      <QueryBoundary
        query={list.query}
        what="Revenue plans"
        operations={['rc4ListRevenuePlans']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No revenue plan for this fiscal year"
      >
        {() => (
          <>
            <DataTable
              embedded
              rowKey={(p) => p.id}
              rows={list.items}
              columns={[
                { id: 'n', header: 'Plan', render: (p) => p.data.name },
                { id: 'v', header: 'Version', render: (p) => `v${p.version}` },
                { id: 's', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
                {
                  id: 't',
                  header: 'Planned total',
                  render: (p) => <Money value={sumMoney(p.data.months.map((m) => m.amount))} />,
                },
                {
                  id: 'a',
                  header: 'Decision',
                  render: (p) => (
                    <DecisionBar
                      record={{
                        id: p.id,
                        version: p.version,
                        status: p.status,
                        approval_id: p.approval_id,
                        actions: p.actions,
                      }}
                      noun="revenue plan"
                      permission="fpna_revenue:act"
                      run={(key, body) => fpna.revenue.actPlan(projectId, key, p.id, body)}
                      onDone={list.reload}
                    />
                  ),
                },
              ]}
            />
            <LoadMore list={list} />
          </>
        )}
      </QueryBoundary>
      {creating && (
        <CreatePlan
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false)
            list.reload()
          }}
        />
      )}
    </Panel>
  )
}

function CreatePlan({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { projectId, fiscalStart, months } = useFpna()
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const plans = useRc2Query(`fpna-rev-src:${projectId}`, () =>
    salesPlans.list(projectId, { limit: 100 }),
  )
  const [f, setF] = useState({
    name: '',
    reason: '',
    source: '',
    amounts: Array<string>(12).fill(''),
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const src = plans.data?.items.find((p) => p.id === f.source)
  const amounts = f.amounts.map((a) => moneyInput(a))
  const problems = [
    f.name.trim().length < 2 && 'Name the plan.',
    !src && 'Choose the approved sales plan this revenue plan rests on.',
    amounts.some((a) => a === null || a.startsWith('-')) &&
      'Every month needs a revenue amount of zero or more.',
    f.reason.trim().length < 3 && 'Give the reason.',
  ].filter(Boolean) as string[]
  const save = async () => {
    if (!src || problems.length) return
    const body: rc4.Rc4RevenueInput = {
      name: f.name.trim(),
      fiscal_start: fiscalStart,
      months: months.map((m, i) => ({ month: m, amount: amounts[i] as string })),
      reason: f.reason.trim(),
      source: {
        module: 'sales',
        entity_type: 'sales_plan',
        entity_id: src.id,
        project_id: projectId,
        version: src.version,
        reference: src.name,
      },
    }
    setBusy(true)
    setError(null)
    try {
      await fpna.revenue.createPlan(projectId, keys.current.keyFor('create', body), body)
      toast('Revenue plan saved as a draft')
      onDone()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card className="mt-3">
      <h3 className="text-label font-medium">New revenue plan</h3>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <FormField label="Name" required>
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </FormField>
        <FormField label="Based on sales plan" required>
          <NamedSelect
            options={(plans.data?.items ?? []).map((p) => ({
              id: p.id,
              label: `${p.name} · ${p.status}`,
            }))}
            placeholder="Choose"
            value={f.source}
            onChange={(v) => setF({ ...f, source: v })}
          />
        </FormField>
      </div>
      <div
        className="mt-3 grid grid-cols-3 gap-2 md:grid-cols-6 xl:grid-cols-12"
        role="group"
        aria-label="Planned revenue by month"
      >
        {months.map((m, i) => (
          <FormField key={m} label={monthLabel(m)}>
            <Input
              inputMode="decimal"
              value={f.amounts[i]}
              onChange={(e) =>
                setF({
                  ...f,
                  amounts: f.amounts.map((x, n) => (n === i ? e.target.value.trim() : x)),
                })
              }
            />
          </FormField>
        ))}
      </div>
      <p className="mt-1 text-caption text-foreground-muted">
        Total {amounts.every((a) => a) ? displayMoney(sumMoney(amounts as string[])) : '—'}
      </p>
      <FormField label="Reason" required>
        <Textarea
          maxLength={1000}
          value={f.reason}
          onChange={(e) => setF({ ...f, reason: e.target.value })}
        />
      </FormField>
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
      {problems[0] && <p className="mt-2 text-caption text-foreground-muted">{problems[0]}</p>}
      <div className="mt-3 flex gap-3">
        <Button variant="primary" disabled={busy || problems.length > 0} onClick={save}>
          {busy ? 'Saving…' : 'Save as draft'}
        </Button>
        <Button onClick={onClose}>Cancel</Button>
      </div>
    </Card>
  )
}
