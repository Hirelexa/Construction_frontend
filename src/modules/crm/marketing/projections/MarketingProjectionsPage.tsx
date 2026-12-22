import { useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  StatTile,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import {
  IntentKeys,
  isPending,
  marketingPlans,
  salesPlans,
  type MarketingPlan,
  type MarketingResult,
  everyPage,
} from '@shared/api/planning'
import {
  NamedSelect,
  ProjectBoundary,
  PendingNotice,
  PickerField,
  QueryBoundary,
  leadSourceOptions,
  displayCount,
  displayMoney,
  monthLabel,
  useRc2Query,
  useSpcfProject,
  useDirectory,
  usePlanningCan,
} from '@shared/planning'
import { RATE_LABELS, emptyForm, toDraft, validate, type MarketingForm } from './assumptions'

const thisMonth = () => `${new Date().toISOString().slice(0, 7)}-01`
const UNAVAILABLE = (
  <span
    title="Undefined: there were no attributable leads or bookings"
    className="text-foreground-muted"
  >
    unavailable
  </span>
)

/** Marketing projections: a reverse funnel from net bookings to leads and budget, per month. */
export default function MarketingProjectionsPage() {
  const project = useSpcfProject()
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Marketing projections"
        subtitle="Work back from the bookings a month needs to the leads, visits and budget that produce them. Planning here never buys ads; a budget goes live only through approval."
      />
      <ProjectBoundary project={project}>{(id) => <Body projectId={id} />}</ProjectBoundary>
    </div>
  )
}

function Body({ projectId }: { projectId: string }) {
  const plans = useRc2Query(`mkt-plans:${projectId}`, () =>
    everyPage((cursor, limit) => marketingPlans.list(projectId, { cursor, limit })),
  )
  const [editing, setEditing] = useState(false)
  const can = usePlanningCan(projectId)
  return (
    <>
      <div>
        <Button
          variant="primary"
          size="sm"
          disabled={!can('marketing_planning:create')}
          onClick={() => setEditing(true)}
        >
          <Plus size={16} aria-hidden="true" /> New projection
        </Button>
      </div>
      {editing && (
        <Editor
          projectId={projectId}
          onClose={() => setEditing(false)}
          onDone={() => {
            setEditing(false)
            plans.reload()
          }}
        />
      )}
      <QueryBoundary
        query={plans}
        what="Marketing projections"
        operations={['listMarketingPlans']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No projections yet"
        emptyHint="Create one for a month of a sales plan."
      >
        {(d) => (
          <div className="flex flex-col gap-4">
            {d.items.map((p) => (
              <PlanCard
                key={`${p.id}:${p.version}`}
                projectId={projectId}
                plan={p}
                onChanged={plans.reload}
              />
            ))}
          </div>
        )}
      </QueryBoundary>
    </>
  )
}

function PlanCard({
  projectId,
  plan,
  onChanged,
}: {
  projectId: string
  plan: MarketingPlan
  onChanged: () => void
}) {
  const toast = useToast()
  const can = usePlanningCan(projectId)
  const keys = useRef(new IntentKeys())
  const perf = useRc2Query(`mkt-perf:${projectId}:${plan.id}:${plan.version}`, () =>
    everyPage((cursor, limit) => marketingPlans.performance(projectId, plan.id, { cursor, limit })),
  )
  const [err, setErr] = useState<string | null>(null)
  const f = plan.funnel
  const submit = async () => {
    const body = { action: 'submit' as const, expected_version: plan.version }
    try {
      await marketingPlans.act(projectId, keys.current.keyFor(plan.id, body), plan.id, body)
      toast('Sent for approval')
      onChanged()
    } catch (e) {
      setErr(isPending(e) ? 'The server has not confirmed this yet.' : errorMessage(e))
    }
  }
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-subheading text-foreground-ink">
          {monthLabel(plan.month)} · target {plan.target} net bookings <Badge>{plan.status}</Badge>
        </h2>
        <div className="flex gap-2">
          <Link to={`/crm/campaign?plan=${plan.id}`}>
            <Button size="sm">Campaigns</Button>
          </Link>
          {plan.allowed_actions.includes('submit') && can('marketing_planning:submit') && (
            <Button size="sm" variant="primary" onClick={submit}>
              Submit budget for approval
            </Button>
          )}
        </div>
      </div>
      {err && (
        <p role="alert" className="text-danger">
          {err}
        </p>
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatTile label="Gross bookings" value={displayCount(f.gross_bookings)} />
        <StatTile label="Negotiations" value={displayCount(f.negotiations)} />
        <StatTile
          label="Completed visits"
          value={displayCount(f.completed_visits)}
          note={`${f.scheduled_visits} scheduled`}
        />
        <StatTile label="Qualified" value={displayCount(f.qualified)} />
        <StatTile label="Leads" value={displayCount(f.leads)} note={`${f.paid_leads} paid`} />
        <StatTile
          label="Budget"
          value={displayMoney(f.budget, f.currency)}
          note={`Activity starts ${f.activity_start}`}
        />
      </div>
      {f.warnings.map((w, i) => (
        <p
          key={i}
          role="status"
          className="mt-2 rounded-control bg-warning-soft px-3 py-2 text-caption"
        >
          {w.message}
        </p>
      ))}
      <h3 className="mt-4 text-label font-medium">Actual against plan, by channel</h3>
      <QueryBoundary
        query={perf}
        what="Channel results"
        operations={['marketingPerformance']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No results yet"
      >
        {(d) => <ResultTable projectId={projectId} results={d.items} />}
      </QueryBoundary>
    </Card>
  )
}

function ResultTable({ projectId, results }: { projectId: string; results: MarketingResult[] }) {
  const dir = useDirectory(projectId)
  const drill = (c: string, kind: string) => `/crm/sales/${kind}?source=${c}`
  return (
    <DataTable
      rowKey={(r) => r.channel_id}
      rows={results}
      columns={[
        {
          id: 'ch',
          header: 'Channel',
          render: (r) => (
            <Link
              className="text-brand hover:underline"
              to={`/crm/marketing/channels/${r.channel_id}`}
            >
              {dir.sourceName(r.channel_id)}
            </Link>
          ),
        },
        { id: 'spend', header: 'Spend', render: (r) => displayMoney(r.spend, r.currency) },
        {
          id: 'leads',
          header: 'Unique leads',
          render: (r) => (
            <Link className="text-brand hover:underline" to={drill(r.channel_id, 'leads')}>
              {r.unique_leads}
            </Link>
          ),
        },
        {
          id: 'visits',
          header: 'Completed visits',
          render: (r) => (
            <Link className="text-brand hover:underline" to={drill(r.channel_id, 'site-visits')}>
              {r.completed_visits}
            </Link>
          ),
        },
        {
          id: 'bookings',
          header: 'Net bookings',
          render: (r) => (
            <Link className="text-brand hover:underline" to={drill(r.channel_id, 'bookings')}>
              {r.bookings - r.cancellations}
            </Link>
          ),
        },
        {
          id: 'cpl',
          header: 'Cost / lead',
          render: (r) => (r.cpl === null ? UNAVAILABLE : displayMoney(r.cpl, r.currency)),
        },
        {
          id: 'cpb',
          header: 'Cost / net booking',
          render: (r) =>
            r.cost_per_booking === null
              ? UNAVAILABLE
              : displayMoney(r.cost_per_booking, r.currency),
        },
        { id: 'var', header: 'Variance', render: (r) => displayMoney(r.variance, r.currency) },
      ]}
    />
  )
}

function Editor({
  projectId,
  onClose,
  onDone,
}: {
  projectId: string
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const location = useLocation()
  // A workbook read on the import screen arrives as router state; the person still reviews and saves it.
  const [form, setForm] = useState<MarketingForm>(() => {
    const base = emptyForm(thisMonth())
    const imported = (location.state as { imported?: Partial<MarketingForm> } | null)?.imported
    return imported
      ? {
          ...base,
          ...imported,
          rates: { ...base.rates, ...imported.rates },
          pipeline: { ...base.pipeline, ...imported.pipeline },
        }
      : base
  })
  const salesPlanList = useRc2Query(`mkt-sales-plans:${projectId}`, () =>
    everyPage((cursor, limit) => salesPlans.list(projectId, { cursor, limit })),
  )
  const problems = validate(form)
  const [shown, setShown] = useState(false)
  const [preview, setPreview] = useState<{
    state: 'idle' | 'loading' | 'ready' | 'pending' | 'error'
    data?: MarketingPlan
    error?: string
  }>({ state: 'idle' })
  const set = <K extends keyof MarketingForm>(k: K, v: MarketingForm[K]) =>
    setForm((c) => ({ ...c, [k]: v }))
  const body = problems.length === 0 ? toDraft(form) : null
  const run = async () => {
    if (!body) return
    setPreview({ state: 'loading' })
    try {
      setPreview({
        state: 'ready',
        data: await marketingPlans.preview(projectId, keys.current.keyFor('preview', body), body),
      })
    } catch (e) {
      setPreview(isPending(e) ? { state: 'pending' } : { state: 'error', error: errorMessage(e) })
    }
  }
  const save = async () => {
    if (!body) return
    try {
      await marketingPlans.create(projectId, keys.current.keyFor('create', body), body)
      toast('Projection saved as a draft')
      onDone()
    } catch (e) {
      setPreview(isPending(e) ? { state: 'pending' } : { state: 'error', error: errorMessage(e) })
    }
  }
  return (
    <Card>
      <h2 className="text-subheading">New projection</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        <FormField label="Sales plan" required>
          <NamedSelect
            options={(salesPlanList.data?.items ?? []).map((p) => ({ id: p.id, label: p.name }))}
            placeholder="Choose"
            value={form.sales_plan_id}
            onChange={(id) => set('sales_plan_id', id)}
          />
        </FormField>
        <FormField label="Booking month" required>
          <Input
            type="month"
            value={form.month.slice(0, 7)}
            onChange={(e) => e.target.value && set('month', `${e.target.value}-01`)}
          />
        </FormField>
        <FormField label="Net bookings needed" required>
          <Input
            inputMode="numeric"
            value={form.target}
            onChange={(e) => set('target', e.target.value.trim())}
          />
        </FormField>
        <FormField label="Sales cycle (days)">
          <Input
            inputMode="numeric"
            value={form.cycle_days}
            onChange={(e) => set('cycle_days', e.target.value.trim())}
          />
        </FormField>
      </div>
      <h3 className="mt-4 text-label font-medium">Conversion rates (as exact fractions)</h3>
      <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.keys(RATE_LABELS) as (keyof typeof RATE_LABELS)[]).map((k) => (
          <fieldset key={k} className="rounded-control border border-line p-2">
            <legend className="px-1 text-caption">{RATE_LABELS[k]}</legend>
            <div className="flex items-center gap-1">
              <Input
                aria-label={`${RATE_LABELS[k]} numerator`}
                inputMode="numeric"
                value={form.rates[k].numerator}
                onChange={(e) =>
                  set('rates', {
                    ...form.rates,
                    [k]: { ...form.rates[k], numerator: e.target.value.trim() },
                  })
                }
              />{' '}
              <span>/</span>
              <Input
                aria-label={`${RATE_LABELS[k]} denominator`}
                inputMode="numeric"
                value={form.rates[k].denominator}
                onChange={(e) =>
                  set('rates', {
                    ...form.rates,
                    [k]: { ...form.rates[k], denominator: e.target.value.trim() },
                  })
                }
              />
            </div>
          </fieldset>
        ))}
        <FormField label="Cancellation (%)">
          <Input
            inputMode="decimal"
            value={form.cancellation}
            onChange={(e) => set('cancellation', e.target.value.trim())}
          />
        </FormField>
      </div>
      <h3 className="mt-4 text-label font-medium">Pipeline already in progress</h3>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        {(['qualified', 'completed_visits', 'negotiations'] as const).map((k) => (
          <FormField key={k} label={k.replace('_', ' ')}>
            <Input
              inputMode="numeric"
              value={form.pipeline[k]}
              onChange={(e) => set('pipeline', { ...form.pipeline, [k]: e.target.value.trim() })}
            />
          </FormField>
        ))}
      </div>
      <h3 className="mt-4 text-label font-medium">Channel budget split (shares total 100%)</h3>
      {form.channels.map((c, i) => (
        <div key={i} className="mt-2 grid items-end gap-2 sm:grid-cols-[1fr_100px_120px_auto_auto]">
          <PickerField
            label="Channel (lead source)"
            value={c.channel_id}
            onChange={(id) =>
              set(
                'channels',
                form.channels.map((x, n) => (n === i ? { ...x, channel_id: id } : x)),
              )
            }
            load={leadSourceOptions()}
            placeholder="Search lead sources"
          />
          <FormField label="Share %">
            <Input
              inputMode="decimal"
              value={c.share}
              onChange={(e) =>
                set(
                  'channels',
                  form.channels.map((x, n) =>
                    n === i ? { ...x, share: e.target.value.trim() } : x,
                  ),
                )
              }
            />
          </FormField>
          <FormField label="Cost / lead">
            <Input
              inputMode="decimal"
              value={c.cpl}
              onChange={(e) =>
                set(
                  'channels',
                  form.channels.map((x, n) => (n === i ? { ...x, cpl: e.target.value.trim() } : x)),
                )
              }
            />
          </FormField>
          <label className="flex items-center gap-1 text-caption">
            <input
              type="checkbox"
              checked={c.paid}
              onChange={(e) =>
                set(
                  'channels',
                  form.channels.map((x, n) => (n === i ? { ...x, paid: e.target.checked } : x)),
                )
              }
            />{' '}
            Paid
          </label>
          <Button
            size="sm"
            aria-label={`Remove channel ${i + 1}`}
            onClick={() =>
              set(
                'channels',
                form.channels.filter((_, n) => n !== i),
              )
            }
          >
            <Trash2 size={14} aria-hidden="true" />
          </Button>
        </div>
      ))}
      <Button
        size="sm"
        className="mt-2"
        onClick={() =>
          set('channels', [...form.channels, { channel_id: '', share: '', cpl: '', paid: true }])
        }
      >
        <Plus size={14} aria-hidden="true" /> Add channel
      </Button>
      {shown && problems.length > 0 && (
        <ul role="alert" className="mt-3 rounded-control bg-danger-soft px-3 py-2 text-caption">
          {problems.map((p, i) => (
            <li key={i}>{p.message}</li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={() => (body ? run() : setShown(true))}>Preview</Button>
        <Button variant="primary" onClick={() => (body ? save() : setShown(true))}>
          Save draft
        </Button>
        <Button onClick={onClose}>Close</Button>
      </div>
      {preview.state === 'pending' && (
        <div className="mt-3">
          <PendingNotice what="The funnel preview" operations={['previewMarketing']} />
        </div>
      )}
      {preview.state === 'error' && (
        <p role="alert" className="mt-2 text-danger">
          {preview.error}
        </p>
      )}
      {preview.state === 'loading' && (
        <p role="status" className="mt-2 text-foreground-muted">
          Calculating…
        </p>
      )}
      {preview.state === 'ready' && preview.data && (
        <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <StatTile label="Leads" value={displayCount(preview.data.funnel.leads)} />
          <StatTile label="Qualified" value={displayCount(preview.data.funnel.qualified)} />
          <StatTile label="Visits" value={displayCount(preview.data.funnel.completed_visits)} />
          <StatTile label="Negotiations" value={displayCount(preview.data.funnel.negotiations)} />
          <StatTile
            label="Gross bookings"
            value={displayCount(preview.data.funnel.gross_bookings)}
          />
          <StatTile
            label="Budget"
            value={displayMoney(preview.data.funnel.budget, preview.data.funnel.currency)}
          />
        </div>
      )}
      {preview.state === 'idle' && (
        <EmptyState
          title="Preview not run"
          description="The server computes the funnel; nothing here is estimated on this page."
        />
      )}
    </Card>
  )
}
