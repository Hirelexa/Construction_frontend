import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Undo2, Copy, Trash2, Plus } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  Select,
  StatTile,
  Textarea,
  useToast,
} from '@shared/components'
import { useSession } from '@shared/auth/session'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  IntentKeys,
  isPending,
  isStaleVersion,
  salesPlans,
  monthsBetween,
  type PlanPreview,
} from '@shared/api/planning'
import {
  ProjectBoundary,
  PendingNotice,
  PickerField,
  OWNER_UNAVAILABLE,
  memberOptions,
  displayCount,
  displayMoney,
  loadPaymentPlans,
  loadTowers,
  monthLabel,
  useSpcfProject,
  useUnsavedWarning,
  usePlanningCan,
} from '@shared/planning'
import PlanGrid from './PlanGrid'
import {
  History,
  bulkSet,
  copyMonth,
  draftProblems,
  emptyDraft,
  newLineKey,
  removeLines,
  toPlanDraft,
  type Draft,
  type GridLine,
} from './planDraft'

const STEPS = [
  'General',
  'Inventory & pricing',
  'Monthly grid',
  'Receipts & channels',
  'Review',
] as const
const METHODS = ['tower', 'units', 'value', 'area', 'configuration', 'specific'] as const
const firstOfThisMonth = () => `${new Date().toISOString().slice(0, 7)}-01`

export default function PlanWizardPage() {
  const project = useSpcfProject()
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Sales planning"
        title="New sales plan"
        subtitle="Five steps from settings to approval. Totals always come from the server preview."
      />
      <ProjectBoundary project={project}>{(id) => <Wizard projectId={id} />}</ProjectBoundary>
    </div>
  )
}

function Wizard({ projectId }: { projectId: string }) {
  const toast = useToast()
  const navigate = useNavigate()
  const can = usePlanningCan(projectId)
  const towers = useAsync(`wiz-towers:${projectId}`, () => loadTowers(projectId))
  const plans = useAsync(`wiz-plans:${projectId}`, () => loadPaymentPlans(projectId))
  const [step, setStep] = useState(0)
  const me = useSession()
  const [draft, setDraft] = useState<Draft>(() => {
    const d = emptyDraft(firstOfThisMonth())
    return { ...d, general: { ...d.general, owner_id: me?.id ?? '' } }
  })
  const [baseline] = useState(() => JSON.stringify(draft))
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [pasteErrors, setPasteErrors] = useState<{ row: number; message: string }[]>([])
  const [bulk, setBulk] = useState({ field: 'rate_per_sqft' as keyof GridLine, value: '' })
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const history = useRef(new History<Draft['lines']>())
  const [undoable, setUndoable] = useState(false)
  const keys = useRef(new IntentKeys())
  const [saved, setSaved] = useState(false)
  const dirty = !saved && JSON.stringify(draft) !== baseline
  useUnsavedWarning(dirty)

  const problems = useMemo(() => draftProblems(draft), [draft])
  const months = useMemo(
    () =>
      draft.general.date_to > draft.general.date_from
        ? monthsBetween(draft.general.date_from, draft.general.date_to)
        : [],
    [draft.general.date_from, draft.general.date_to],
  )
  const setGeneral = (patch: Partial<Draft['general']>) =>
    setDraft((d) => ({ ...d, general: { ...d.general, ...patch } }))
  const latest = useRef(draft)
  useEffect(() => {
    latest.current = draft
  })
  // One history snapshot per user action (never inside a state updater, which may run twice).
  const editLines = (fn: (l: GridLine[]) => GridLine[]) => {
    history.current.push(latest.current.lines)
    setUndoable(true)
    setDraft((d) => ({ ...d, lines: fn(d.lines) }))
  }
  const undo = () => {
    const prev = history.current.undo()
    if (prev) setDraft((d) => ({ ...d, lines: prev }))
    setUndoable(history.current.canUndo)
  }

  const addRow = (month: string, towerId: string) =>
    editLines((l) => [
      ...l,
      {
        key: newLineKey(),
        month,
        tower_id: towerId,
        quantity: '1',
        area_per_unit_sqft: '',
        rate_per_sqft: '',
        premium_per_unit: '0',
        discount_per_unit: '0',
        payment_plan_id: plans.data?.find((p) => p.is_default)?.id ?? '',
      },
    ])

  // Server preview drives every total. A newer edit makes an older answer stale: it is ignored.
  const [preview, setPreview] = useState<{
    body: string
    state: 'loading' | 'ready' | 'pending' | 'error'
    data?: PlanPreview
    error?: string
  }>({ body: '', state: 'loading' })
  const body =
    problems.general.length === 0 && problems.lines.length === 0
      ? JSON.stringify(toPlanDraft(draft))
      : ''
  useEffect(() => {
    if (!body || step < 3) return
    let live = true
    const timer = setTimeout(() => {
      setPreview({ body, state: 'loading' })
      salesPlans.preview(projectId, keys.current.keyFor('preview', body), JSON.parse(body)).then(
        (data) => live && setPreview({ body, state: 'ready', data }),
        (e: unknown) =>
          live &&
          setPreview({ body, state: isPending(e) ? 'pending' : 'error', error: errorMessage(e) }),
      )
    }, 400)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [body, step, projectId])
  const previewCurrent = preview.body === body

  const save = async (submit: boolean) => {
    setSaving(true)
    setSaveError(null)
    try {
      const payload = JSON.parse(body)
      const plan = await salesPlans.create(
        projectId,
        keys.current.keyFor('create', payload),
        payload,
      )
      keys.current.settle('create')
      if (submit)
        await salesPlans.act(
          projectId,
          keys.current.keyFor(`submit:${plan.id}`, { v: plan.version }),
          plan.id,
          {
            action: 'submit',
            expected_version: plan.version,
            ...(draft.reason ? { reason: draft.reason } : {}),
          },
        )
      toast(submit ? 'Plan submitted for approval' : 'Draft saved')
      history.current.clear()
      setSaved(true)
      navigate(`/crm/sales/planning/${plan.id}`)
    } catch (e) {
      setSaveError(
        isPending(e)
          ? 'The server has not confirmed plan saving yet. Your draft is kept on this page.'
          : isStaleVersion(e)
            ? 'The plan changed on the server. Reload it before submitting.'
            : errorMessage(e),
      )
    } finally {
      setSaving(false)
    }
  }

  if (towers.error || plans.error)
    return (
      <EmptyState
        title="Could not load towers or payment plans"
        description={errorMessage(towers.error ?? plans.error)}
      />
    )
  const towerList = towers.data ?? []
  const planList = plans.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <ol aria-label="Steps" className="flex flex-wrap gap-2">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              aria-current={i === step ? 'step' : undefined}
              onClick={() => setStep(i)}
              className={`rounded-full border px-3 py-1 text-caption font-medium ${i === step ? 'border-brand bg-pale text-brand' : 'border-line text-foreground-body'}`}
            >
              {i + 1}. {s}
            </button>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Plan name" required>
              <Input
                value={draft.general.name}
                onChange={(e) => setGeneral({ name: e.target.value })}
              />
            </FormField>
            <PickerField
              label="Plan owner"
              required
              value={draft.general.owner_id}
              valueLabel={draft.general.owner_id === me?.id ? `${me.name} (you)` : undefined}
              onChange={(id) => setGeneral({ owner_id: id })}
              load={memberOptions(projectId)}
              unavailableHint={OWNER_UNAVAILABLE}
              placeholder="Who answers for this plan"
            />
            <FormField label="Start month" required>
              <Input
                type="month"
                value={draft.general.date_from.slice(0, 7)}
                onChange={(e) =>
                  e.target.value && setGeneral({ date_from: `${e.target.value}-01` })
                }
              />
            </FormField>
            <FormField label="End month (exclusive)" required>
              <Input
                type="month"
                value={draft.general.date_to.slice(0, 7)}
                onChange={(e) => e.target.value && setGeneral({ date_to: `${e.target.value}-01` })}
              />
            </FormField>
            <FormField label="Planning method">
              <Select
                options={METHODS}
                value={draft.general.method}
                onChange={(e) =>
                  setGeneral({ method: e.target.value as Draft['general']['method'] })
                }
              />
            </FormField>
            <FormField label="Currency">
              <Input
                value={draft.general.currency}
                maxLength={3}
                onChange={(e) => setGeneral({ currency: e.target.value.toUpperCase() })}
              />
            </FormField>
            {problems.general.length > 0 && (
              <ul className="text-caption text-foreground-muted sm:col-span-2">
                {problems.general.slice(0, 3).map((m) => (
                  <li key={m}>• {m}</li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      )}

      {step === 1 && (
        <Card>
          <h2 className="text-subheading text-foreground-ink">Towers and payment plans</h2>
          <p className="mt-1 text-desc text-foreground-muted">
            Effective rate, premiums and the ownership and mortgage exclusion reasons for each unit
            come from the server preview. This step lists what the plan can use.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <h3 className="text-label font-medium">Towers</h3>
              <ul className="mt-1 text-body">
                {towerList.map((t) => (
                  <li key={t.id}>{t.name}</li>
                ))}
                {towerList.length === 0 && <li className="text-foreground-muted">None found</li>}
              </ul>
            </div>
            <div>
              <h3 className="text-label font-medium">Payment plans</h3>
              <ul className="mt-1 text-body">
                {planList.map((p) => (
                  <li key={p.id}>
                    {p.name} {p.is_default && <Badge>Default</Badge>}{' '}
                    {!p.is_active && <Badge tone="warning">Inactive</Badge>}
                  </li>
                ))}
              </ul>
              <Link className="text-caption text-brand hover:underline" to="/crm/finance/invoices">
                Open the payment plan editor
              </Link>
            </div>
          </div>
          <div className="mt-3">
            <PendingNotice
              what="Unit-level pricing and exclusion reasons"
              operations={['previewSalesPlan']}
            />
          </div>
        </Card>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <FormField label="Add a line for">
              <Select
                aria-label="Month to add"
                id="add-month"
                options={months.map(monthLabel)}
                placeholder="Month"
                onChange={(e) => {
                  const m = months[e.target.selectedIndex - 1]
                  const t = towerList[0]
                  if (m && t) addRow(m, t.id)
                  e.target.value = ''
                }}
              />
            </FormField>
            <Button size="sm" onClick={undo} disabled={!undoable} aria-label="Undo last change">
              <Undo2 size={16} aria-hidden="true" /> Undo
            </Button>
            <Button
              size="sm"
              disabled={selected.size === 0}
              onClick={() => {
                editLines((l) => removeLines(l, selected))
                setSelected(new Set())
              }}
            >
              <Trash2 size={16} aria-hidden="true" /> Remove selected
            </Button>
            <Button
              size="sm"
              disabled={months.length < 2 || draft.lines.length === 0}
              onClick={() =>
                editLines((l) => {
                  const last = months.filter((m) => l.some((x) => x.month === m)).pop()
                  const next = months.find((m) => !l.some((x) => x.month === m))
                  return last && next ? copyMonth(l, last, next) : l
                })
              }
            >
              <Copy size={16} aria-hidden="true" /> Copy last month forward
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <FormField label="Bulk edit selected">
              <Select
                options={[
                  'rate_per_sqft',
                  'area_per_unit_sqft',
                  'quantity',
                  'premium_per_unit',
                  'discount_per_unit',
                ]}
                value={bulk.field}
                onChange={(e) => setBulk({ ...bulk, field: e.target.value as keyof GridLine })}
              />
            </FormField>
            <FormField label="Value">
              <Input
                value={bulk.value}
                onChange={(e) => setBulk({ ...bulk, value: e.target.value.trim() })}
              />
            </FormField>
            <Button
              size="sm"
              disabled={selected.size === 0 || !bulk.value}
              onClick={() => editLines((l) => bulkSet(l, selected, bulk.field, bulk.value))}
            >
              Apply to {selected.size}
            </Button>
          </div>
          {draft.lines.length === 0 ? (
            <EmptyState
              icon={<Plus />}
              title="No lines yet"
              description="Add a line for a month above, or paste rows from a spreadsheet after adding lines."
            />
          ) : (
            <PlanGrid
              lines={draft.lines}
              towers={towerList}
              plans={planList}
              problems={problems.lines}
              selected={selected}
              onSelected={setSelected}
              onChange={(key, field, value) =>
                editLines((l) => l.map((x) => (x.key === key ? { ...x, [field]: value } : x)))
              }
              onPaste={(updates, errors) => {
                setPasteErrors(errors)
                if (updates.length)
                  editLines((l) =>
                    l.map((x, i) => {
                      const u = updates.filter((y) => y.index === i)
                      return u.length
                        ? { ...x, ...Object.fromEntries(u.map((y) => [y.field, y.value])) }
                        : x
                    }),
                  )
              }}
            />
          )}
          {pasteErrors.length > 0 && (
            <ul role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
              {pasteErrors.slice(0, 8).map((e, i) => (
                <li key={i}>
                  Row {e.row}: {e.message}
                </li>
              ))}
            </ul>
          )}
          {problems.lines.length > 0 && (
            <p role="status" className="text-caption text-danger">
              {problems.lines.length} cell{problems.lines.length === 1 ? '' : 's'} need attention
              before a preview can run.
            </p>
          )}
        </div>
      )}

      {step >= 3 && (
        <PreviewPanel preview={preview} current={previewCurrent} ready={Boolean(body)} />
      )}

      {step === 4 && (
        <Card>
          <FormField label="Reason or note for the approver">
            <Textarea
              value={draft.reason}
              maxLength={300}
              onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
            />
          </FormField>
          {saveError && (
            <p role="alert" className="mt-2 text-body text-danger">
              {saveError}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              disabled={!body || saving || !can('sales_planning:create')}
              onClick={() => save(false)}
            >
              Save draft
            </Button>
            <Button
              variant="primary"
              disabled={
                !body ||
                saving ||
                !previewCurrent ||
                preview.state !== 'ready' ||
                !can('sales_planning:submit')
              }
              onClick={() => save(true)}
            >
              Submit for approval
            </Button>
          </div>
          {!can('sales_planning:create') && (
            <p className="mt-2 text-caption text-foreground-muted">
              Saving needs the sales planning create permission, which your role does not have. Your
              draft stays on this page.
            </p>
          )}
        </Card>
      )}

      <div className="flex justify-between">
        <Button disabled={step === 0} onClick={() => setStep(step - 1)}>
          Back
        </Button>
        <Button
          variant="primary"
          disabled={step === STEPS.length - 1}
          onClick={() => setStep(step + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  )
}

function PreviewPanel({
  preview,
  current,
  ready,
}: {
  preview: { state: string; data?: PlanPreview; error?: string }
  current: boolean
  ready: boolean
}) {
  if (!ready)
    return (
      <EmptyState
        title="Complete the earlier steps to preview"
        description="The preview needs valid settings and at least one valid line."
      />
    )
  if (preview.state === 'pending')
    return <PendingNotice what="The plan preview" operations={['previewSalesPlan']} />
  if (preview.state === 'error')
    return (
      <div role="alert" className="rounded-card bg-danger-soft px-4 py-3 text-body">
        {preview.error}
      </div>
    )
  if (preview.state === 'loading' || !preview.data)
    return (
      <Card>
        <p role="status" className="text-body text-foreground-muted">
          Calculating preview…
        </p>
      </Card>
    )
  const d = preview.data
  return (
    <div className="flex flex-col gap-3" aria-busy={!current}>
      {!current && (
        <p role="status" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
          Out of date: you changed the plan after this preview. Refreshing…
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatTile label="Units" value={displayCount(d.totals.units)} />
        <StatTile label="Area (sq ft)" value={d.totals.area_sqft} />
        <StatTile label="Sales value" value={displayMoney(d.totals.sales_value, d.currency)} />
      </div>
      <Card padded={false}>
        <table className="w-full text-input">
          <caption className="px-4 pt-3 text-left text-subheading">
            Projected receipts by month
          </caption>
          <thead>
            <tr className="text-label text-foreground-body">
              <th className="px-4 py-2 text-left">Month</th>
              <th className="px-2 text-right">Booking</th>
              <th className="px-2 text-right">AOS</th>
              <th className="px-2 text-right">CLP</th>
              <th className="px-4 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {d.receipts.map((r) => (
              <tr key={r.month} className="border-t border-line tabular-nums">
                <td className="px-4 py-2">{monthLabel(r.month)}</td>
                <td className="px-2 text-right">{displayMoney(r.booking, d.currency)}</td>
                <td className="px-2 text-right">{displayMoney(r.aos, d.currency)}</td>
                <td className="px-2 text-right">{displayMoney(r.clp, d.currency)}</td>
                <td className="px-4 text-right font-medium">{displayMoney(r.total, d.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {[
        ...d.conflicts.map((i) => ({ i, blocking: true })),
        ...d.warnings.map((i) => ({ i, blocking: false })),
      ].map(({ i, blocking }, idx) => (
        <p
          key={idx}
          role={blocking ? 'alert' : 'status'}
          className={`rounded-control px-3 py-2 text-caption ${blocking ? 'bg-danger-soft' : 'bg-warning-soft'}`}
        >
          {i.message}
          {i.field ? ` (${i.field})` : ''}
        </p>
      ))}
    </div>
  )
}
