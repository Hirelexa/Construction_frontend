import { useState } from 'react'
import { Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
  Button,
  Card,
  DataTable,
  FormField,
  Input,
  Modal,
  Text,
  useToast,
  type Column,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import ManpowerCoverage from './ManpowerCoverage'
import { TableShimmer } from './TableShimmer'
import {
  createPlan,
  loadCoverage,
  loadPlanOptions,
  listPlanProjects,
  listPlans,
  updatePlan,
  type ManpowerPlan,
} from './manpowerApi'
import OptionField from './OptionField'
import { localDate } from './portals/site/today'
import { Problem } from './ui'
import { listTrades } from './workforceApi'

const SKILLS = [
  { value: 'skilled', label: 'Skilled' },
  { value: 'semi-skilled', label: 'Semi-skilled' },
  { value: 'unskilled', label: 'Unskilled' },
]
const emptyForm = (projectId: string) => ({
  project_id: projectId,
  work_site_id: '',
  activity_id: '',
  shift_id: '',
  trade_id: '',
  skill_level: '',
  required_count: '1',
  start_date: localDate(),
  end_date: '',
  estimated_daily_cost: '',
})

/**
 * HR-WFM-001: the headcount HR plans per trade, against the workers deployed (active allocations)
 * and present today. HR adds plan lines and closes the ones no longer needed.
 */
export default function ManpowerPlanView() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const [projectId, setProjectId] = useState('')
  const coverage = useAsync(`hrms:manpower:coverage:${projectId}:${revision}`, () =>
    loadCoverage({ projectId: projectId || undefined }),
  )
  const plans = useAsync(`hrms:manpower:plans:${projectId}:${revision}`, () =>
    listPlans('active', projectId || undefined),
  )
  const trades = useAsync('hrms:manpower:trades', () => listTrades())
  // HRMS-only HR has no CRM project list; this one is scoped by the HRMS server.
  const projectList = useAsync('hrms:manpower:projects', () => listPlanProjects())
  const projects = projectList.data ?? []

  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [form, setForm] = useState(() => emptyForm(''))
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }))
  const options = useAsync(
    `hrms:manpower:options:${form.project_id}`,
    () => loadPlanOptions(form.project_id),
    { enabled: open && !!form.project_id },
  )

  const save = async () => {
    setBusy(true)
    setProblem(null)
    try {
      await createPlan({
        project_id: form.project_id,
        work_site_id: form.work_site_id || null,
        activity_id: form.activity_id || null,
        shift_id: form.shift_id || null,
        trade_id: form.trade_id,
        skill_level: form.skill_level || null,
        required_count: Number(form.required_count),
        start_date: form.start_date,
        end_date: form.end_date || null,
        estimated_daily_cost: form.estimated_daily_cost || null,
      })
      toast('Plan line added')
      setOpen(false)
      setRevision((n) => n + 1)
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const close = async (plan: ManpowerPlan) => {
    try {
      await updatePlan(plan.id, { status: 'closed' })
      toast('Plan line closed')
      setRevision((n) => n + 1)
    } catch (error) {
      toast(errorMessage(error))
    }
  }

  const covered = new Map((coverage.data?.items ?? []).map((line) => [line.id, line]))
  const columns: Column<ManpowerPlan>[] = [
    {
      id: 'trade',
      header: 'Trade',
      render: (p) => p.trade_name + (p.skill_level ? ` · ${p.skill_level}` : ''),
    },
    {
      id: 'where',
      header: 'Where',
      render: (p) =>
        `${p.project_name}${p.work_site_name ? ` · ${p.work_site_name}` : ' · all sites'}`,
    },
    { id: 'planned', header: 'Planned', render: (p) => p.required_count },
    { id: 'deployed', header: 'Deployed', render: (p) => covered.get(p.id)?.deployed ?? '—' },
    {
      id: 'shortage',
      header: 'Shortage',
      render: (p) => {
        const line = covered.get(p.id)
        if (!line)
          return (
            <Text variant="caption" tone="muted">
              {p.end_date && p.end_date < localDate() ? 'Ended' : 'Not started'}
            </Text>
          )
        return line.shortage > 0 ? <Badge tone="danger">{line.shortage}</Badge> : 0
      },
    },
    {
      id: 'dates',
      header: 'Dates',
      render: (p) =>
        `${fmtDayYear(p.start_date)} – ${p.end_date ? fmtDayYear(p.end_date) : 'open'}`,
    },
    {
      id: 'actions',
      header: '',
      render: (p) => (
        <Button size="sm" onClick={() => void close(p)}>
          Close
        </Button>
      ),
    },
  ]

  const totals = coverage.data
  const error = coverage.error ?? plans.error

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-[240px]">
          <FormField label="Project">
            <OptionField
              aria-label="Coverage project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              placeholder="All projects"
              options={projects.map((p) => ({ value: p.id, label: p.name }))}
            />
          </FormField>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            setForm(emptyForm(projectId || projects[0]?.id || ''))
            setProblem(null)
            setOpen(true)
          }}
        >
          <Plus size={15} className="mr-1.5" />
          Add plan line
        </Button>
      </div>

      {error !== undefined && error !== null && <Problem>{errorMessage(error)}</Problem>}
      {totals && (
        <Text variant="body" tone="muted">
          Today: planned {totals.required} · deployed {totals.deployed} · present {totals.present} ·
          short by {totals.shortage}
        </Text>
      )}
      {coverage.data ? (
        <ManpowerCoverage
          trades={coverage.data.trades}
          emptyText="Add a plan line to compare the headcount you need with the workers deployed."
        />
      ) : (
        <TableShimmer
          label="Loading manpower plan"
          columns={[
            { id: 'trade', header: 'Trade', width: 160 },
            { id: 'planned', header: 'Planned', width: 100 },
            { id: 'deployed', header: 'Deployed', width: 100 },
            { id: 'variance', header: 'Variance', width: 110, variant: 'pill' },
          ]}
          rows={4}
        />
      )}

      {(plans.data?.items.length ?? 0) > 0 && (
        <Card padded={false}>
          <DataTable columns={columns} rows={plans.data?.items ?? []} rowKey={(p) => p.id} />
        </Card>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add plan line"
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={
                busy || !form.project_id || !form.trade_id || Number(form.required_count) < 1
              }
              onClick={() => void save()}
            >
              Add
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Project" required>
            <OptionField
              aria-label="Plan project"
              value={form.project_id}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  project_id: e.target.value,
                  work_site_id: '',
                  activity_id: '',
                }))
              }
              placeholder="Choose a project"
              options={projects.map((p) => ({ value: p.id, label: p.name }))}
            />
          </FormField>
          <FormField label="Site">
            <OptionField
              aria-label="Plan site"
              value={form.work_site_id}
              onChange={(e) => set('work_site_id', e.target.value)}
              placeholder="All sites of the project"
              options={(options.data?.sites ?? []).map((s) => ({ value: s.id, label: s.name }))}
            />
          </FormField>
          <FormField label="Trade" required>
            <OptionField
              aria-label="Plan trade"
              value={form.trade_id}
              onChange={(e) => set('trade_id', e.target.value)}
              placeholder="Choose a trade"
              options={(trades.data?.items ?? [])
                .filter((t) => t.status === 'active')
                .map((t) => ({ value: t.id, label: t.name }))}
            />
          </FormField>
          <FormField label="Skill level">
            <OptionField
              aria-label="Plan skill level"
              value={form.skill_level}
              onChange={(e) => set('skill_level', e.target.value)}
              placeholder="Any skill level"
              options={SKILLS}
            />
          </FormField>
          <FormField label="Activity">
            <OptionField
              aria-label="Plan activity"
              value={form.activity_id}
              onChange={(e) => set('activity_id', e.target.value)}
              placeholder="No particular activity"
              options={(options.data?.activities ?? []).map((a) => ({
                value: a.id,
                label: `${a.code} · ${a.name}`,
              }))}
            />
          </FormField>
          <FormField label="Shift">
            <OptionField
              aria-label="Plan shift"
              value={form.shift_id}
              onChange={(e) => set('shift_id', e.target.value)}
              placeholder="Any shift"
              options={(options.data?.shifts ?? []).map((s) => ({ value: s.id, label: s.name }))}
            />
          </FormField>
          <FormField label="Required workers" required>
            <Input
              aria-label="Required workers"
              type="number"
              min={1}
              value={form.required_count}
              onChange={(e) => set('required_count', e.target.value)}
            />
          </FormField>
          <FormField label="Estimated daily cost (₹)">
            <Input
              aria-label="Estimated daily cost"
              inputMode="decimal"
              value={form.estimated_daily_cost}
              onChange={(e) => set('estimated_daily_cost', e.target.value)}
            />
          </FormField>
          <FormField label="From" required>
            <Input
              aria-label="Plan start date"
              type="date"
              value={form.start_date}
              onChange={(e) => set('start_date', e.target.value)}
            />
          </FormField>
          <FormField label="Until">
            <Input
              aria-label="Plan end date"
              type="date"
              value={form.end_date}
              onChange={(e) => set('end_date', e.target.value)}
            />
          </FormField>
        </div>
        {problem && <Problem>{problem}</Problem>}
      </Modal>
    </div>
  )
}
