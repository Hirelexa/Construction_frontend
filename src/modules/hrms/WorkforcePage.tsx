import { useEffect, useState } from 'react'
import { HardHat, Plus } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Tabs,
  Text,
  useToast,
  type BadgeTone,
  type Column,
} from '@shared/components'
import type { ProjectDetail } from '@shared/projects/projectsApi'
import { fmtDayYear, inr } from '@shared/utils/format'
import { TableShimmer } from './TableShimmer'
import { loadWorkSites } from './api'
import { useRevision } from './helpers'
import OptionField, { type SelectOption } from './OptionField'
import { Problem } from './ui'
import ClearancePanel from './ClearancePanel'
import ListSearch from './ListSearch'
import { matchesQuery } from './search'
import SearchSelect from './SearchSelect'
import WorkerDocumentsDialog from './WorkerDocumentsDialog'
import MobileField from './MobileField'
import {
  digitsOnly,
  EMPTY_MOBILE,
  formatMobile,
  idNumberError,
  joinMobile,
  mobileError,
  splitMobile,
  type Mobile,
} from './mobile'
import ReplacementQueue from './ReplacementQueue'
import ManpowerPlanView from './ManpowerPlanView'
import { RequisitionQueue, TransferQueue } from './ManpowerQueues'
import {
  activateWorkOrder,
  addRate,
  allocateWorker,
  closeWorkOrder,
  createTrade,
  createWorker,
  createWorkOrder,
  endAllocation,
  getInboxCounts,
  listAllocations,
  listContractorOptions,
  listRates,
  listTrades,
  listWorkers,
  listWorkOrders,
  rejectWorker,
  updateRate,
  updateWorker,
  updateWorkOrder,
  verifyWorker,
  workerAction,
  type Allocation,
  type Rate,
  type Worker,
  type WorkerAction,
  type WorkerStatus,
  type WorkOrder,
} from './workforceApi'

type Tab =
  | 'workers'
  | 'orders'
  | 'allocations'
  | 'replacements'
  | 'clearance'
  | 'plan'
  | 'requisitions'
  | 'transfers'
const TABS: readonly Tab[] = [
  'workers',
  'orders',
  'allocations',
  'replacements',
  'clearance',
  'plan',
  'requisitions',
  'transfers',
]

const todayIso = () => new Date().toISOString().slice(0, 10)
const CUSTOM_TRADE = '__custom_trade__'
const SKILL_LEVELS: SelectOption[] = [
  { value: 'skilled', label: 'Skilled' },
  { value: 'semi-skilled', label: 'Semi-skilled' },
  { value: 'unskilled', label: 'Unskilled' },
]
const skillLevelLabel = (value: string | null) =>
  SKILL_LEVELS.find((option) => option.value === value)?.label ?? value ?? '—'

const WORKER_TONE: Record<WorkerStatus, BadgeTone> = {
  pending_verification: 'warning',
  active: 'success',
  inactive: 'neutral',
  blocked: 'danger',
  demobilised: 'neutral',
}
const WORKER_LABEL: Record<WorkerStatus, string> = {
  pending_verification: 'Pending verification',
  active: 'Active',
  inactive: 'Inactive',
  blocked: 'Rejected',
  demobilised: 'Demobilised',
}
const COMPLIANCE_TONE = {
  compliant: 'success',
  pending: 'warning',
  expired: 'danger',
  missing: 'neutral',
} as const
const ID_TYPES: SelectOption[] = [
  { value: 'aadhaar', label: 'Aadhaar' },
  { value: 'voter_id', label: 'Voter ID' },
  { value: 'driving_licence', label: 'Driving licence' },
  { value: 'passport', label: 'Passport' },
  { value: 'other', label: 'Other' },
]
/** What HR may do to a worker in each status. */
const WORKER_ACTIONS: Record<WorkerStatus, WorkerAction[]> = {
  pending_verification: [],
  active: ['deactivate', 'demobilise', 'block'],
  inactive: ['reactivate', 'demobilise', 'block'],
  blocked: [],
  demobilised: [],
}
const ACTION_LABEL: Record<WorkerAction, string> = {
  block: 'Block',
  deactivate: 'Deactivate',
  reactivate: 'Reactivate',
  demobilise: 'Demobilise',
}
const ORDER_TONE = { draft: 'neutral', active: 'success', closed: 'neutral' } as const

/**
 * Contract workforce: workers (register, then HR verifies), work orders with their effective-dated
 * rates, and the allocation of verified workers to a work order. What each button offers follows
 * the person's HRMS permissions; the server checks every request again.
 */
export default function WorkforcePage({ projects }: { projects: readonly ProjectDetail[] }) {
  const canInitiate = useCan('hrms:worker_initiate')
  const canVerify = useCan('hrms:worker_verify')
  const canManage = useCan('hrms:manage')
  const canAllocate = useCan('hrms:allocation_manage')
  const canClear = useCan('hrms:clearance_manage')
  const canRates = useCan('hrms:wage_manage')
  const canSeeRates = useCan('hrms:wage_rate_view')
  const canPlan = useCan('hrms:manpower_plan')
  const toast = useToast()
  const [rev, bump] = useRevision()
  const [searchParams] = useSearchParams()
  // HR notifications link to ?tab=requisitions or ?tab=transfers; open that tab if it is shown.
  const [tab, setTab] = useState<Tab>(() => {
    const asked = searchParams.get('tab') as Tab | null
    if (!asked || !TABS.includes(asked)) return 'workers'
    if (asked === 'replacements') return canVerify || canAllocate ? asked : 'workers'
    if (asked === 'clearance') return canVerify || canClear ? asked : 'workers'
    if (asked === 'plan' || asked === 'requisitions' || asked === 'transfers') {
      return canPlan ? asked : 'workers'
    }
    return asked
  })
  const [busy, setBusy] = useState(false)

  const workers = useAsync(`hrms:wf:workers:${rev}`, () => listWorkers())
  // The Workers tab's search runs on the server (name, code or mobile), a moment after typing stops.
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const wait = window.setTimeout(() => setQuery(search.trim()), 300)
    return () => window.clearTimeout(wait)
  }, [search])
  const found = useAsync(
    `hrms:wf:workers:search:${query}:${rev}`,
    () => listWorkers({ q: query }),
    {
      enabled: query !== '',
    },
  )
  const orders = useAsync(`hrms:wf:orders:${rev}`, () => listWorkOrders())
  const allocations = useAsync(`hrms:wf:alloc:${rev}`, () => listAllocations())
  // What is waiting for verification is sent in by others: always ask again.
  const inbox = useAsync(`hrms:wf:inbox:${rev}`, () => getInboxCounts(), {
    enabled: canVerify,
    freshFor: 0,
  })
  const trades = useAsync(`hrms:wf:trades:${rev}`, () => listTrades())
  const contractors = useAsync('hrms:wf:contractors', () => listContractorOptions())
  const sites = useAsync('hrms:wf:sites', () => loadWorkSites())

  const workerRows = workers.data?.items ?? []
  const orderRows = orders.data?.items ?? []
  const allocationRows = allocations.data?.items ?? []
  const tradeRows = trades.data?.items ?? []
  const contractorRows = contractors.data?.items ?? []
  const contractorName = new Map(contractorRows.map((c) => [c.id, c.name]))
  const tradeName = new Map(tradeRows.map((t) => [t.id, t.name]))
  const workerById = new Map(workerRows.map((w) => [w.id, w]))
  const orderById = new Map(orderRows.map((o) => [o.id, o]))

  const projectName = new Map(projects.map((p) => [p.id, p.name]))
  const siteById = new Map((sites.data ?? []).map((s) => [s.id, s.name]))
  // Work orders and allocations are filtered here: their lists load in full.
  const [orderSearch, setOrderSearch] = useState('')
  const [allocationSearch, setAllocationSearch] = useState('')
  const shownOrders = orderRows.filter((o) =>
    matchesQuery(
      orderSearch,
      o.work_order_no,
      contractorName.get(o.contractor_id),
      projectName.get(o.project_id),
      o.package,
      o.status,
    ),
  )
  const shownAllocations = allocationRows.filter((a) => {
    const worker = workerById.get(a.worker_id)
    const order = orderById.get(a.work_order_id)
    return matchesQuery(
      allocationSearch,
      worker?.full_name,
      worker?.worker_code,
      worker?.mobile,
      order?.work_order_no,
      order ? projectName.get(order.project_id) : null,
      a.work_site_id ? siteById.get(a.work_site_id) : null,
      a.status,
    )
  })
  const [problem, setProblem] = useState<string | null>(null)
  const run = async (work: () => Promise<unknown>, done: string, close?: () => void) => {
    setBusy(true)
    setProblem(null)
    try {
      await work()
      toast(done)
      close?.()
      bump()
    } catch (err) {
      setProblem(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  // Add worker
  const [workerOpen, setWorkerOpen] = useState(false)
  const [wName, setWName] = useState('')
  const [wContractor, setWContractor] = useState('')
  const [wTrade, setWTrade] = useState('')
  const [wCustomTrade, setWCustomTrade] = useState('')
  const [wSkill, setWSkill] = useState('skilled')
  const [wMobile, setWMobile] = useState<Mobile>(EMPTY_MOBILE)
  const [wIdType, setWIdType] = useState('aadhaar')
  const [wIdNumber, setWIdNumber] = useState('')
  const isCustomWorkerTrade = wTrade === CUSTOM_TRADE

  // Status change (HR): block, deactivate, reactivate, demobilise
  const [changing, setChanging] = useState<{ worker: Worker; action: WorkerAction } | null>(null)
  const [changeReason, setChangeReason] = useState('')

  // Edit worker
  const [editWorker, setEditWorker] = useState<Worker | null>(null)
  const [eName, setEName] = useState('')
  const [eTrade, setETrade] = useState('')
  const [eCustomTrade, setECustomTrade] = useState('')
  const [eMobile, setEMobile] = useState<Mobile>(EMPTY_MOBILE)
  const [eSkill, setESkill] = useState('')

  // Edit work order
  const [editOrder, setEditOrder] = useState<WorkOrder | null>(null)
  const [eManpower, setEManpower] = useState('')
  const [eEnd, setEEnd] = useState('')

  // Edit rate
  const [editRate, setEditRate] = useState<Rate | null>(null)
  const [eDaily, setEDaily] = useState('')
  const [eOvertime, setEOvertime] = useState('')

  // Documents
  const [docsFor, setDocsFor] = useState<Worker | null>(null)

  // Trade
  const [tradeOpen, setTradeOpen] = useState(false)
  const [tCode, setTCode] = useState('')
  const [tName, setTName] = useState('')

  // Work order
  const [orderOpen, setOrderOpen] = useState(false)
  const [oNo, setONo] = useState('')
  const [oContractor, setOContractor] = useState('')
  const [oProject, setOProject] = useState('')
  const [oManpower, setOManpower] = useState('10')
  const [oStart, setOStart] = useState(todayIso)
  const [oOvertime, setOOvertime] = useState('4')

  // Rate
  const [rateFor, setRateFor] = useState<WorkOrder | null>(null)
  const [rTrade, setRTrade] = useState('')
  const [rDaily, setRDaily] = useState('')
  const [rOvertime, setROvertime] = useState('')
  const [rFrom, setRFrom] = useState(todayIso)
  const rates = useAsync(
    `hrms:wf:rates:${rateFor?.id ?? ''}:${rev}`,
    () => listRates(rateFor?.id ?? ''),
    { enabled: !!rateFor && canSeeRates },
  )

  // Allocation
  const [allocOpen, setAllocOpen] = useState(false)
  const [aWorker, setAWorker] = useState('')
  const [aOrder, setAOrder] = useState('')
  const [aSite, setASite] = useState('')
  const [aStart, setAStart] = useState(todayIso)
  const [aOverride, setAOverride] = useState('')

  const workerColumns: Column<Worker>[] = [
    { id: 'code', header: 'Code', width: 110, render: (w) => w.worker_code },
    { id: 'name', header: 'Worker', render: (w) => w.full_name },
    {
      id: 'trade',
      header: 'Trade',
      render: (w) =>
        w.custom_trade_name ? (
          <div>
            <span className="inline-flex items-center gap-2">
              <span>{w.custom_trade_name}</span>
              <Badge tone="info">Custom</Badge>
            </span>
            {w.status === 'pending_verification' && (
              <span className="block text-caption text-foreground-muted">HR review required</span>
            )}
          </div>
        ) : (
          (tradeName.get(w.trade_id ?? '') ?? '—')
        ),
    },
    { id: 'skill', header: 'Skill level', render: (w) => skillLevelLabel(w.skill_level) },
    {
      id: 'contractor',
      header: 'Contractor',
      render: (w) => contractorName.get(w.contractor_id) ?? '—',
    },
    { id: 'mobile', header: 'Mobile', render: (w) => formatMobile(w.mobile) },
    {
      id: 'id',
      header: 'ID',
      width: 110,
      render: (w) => (w.id_last4 ? `•••• ${w.id_last4}` : '—'),
    },
    {
      id: 'status',
      header: 'Status',
      render: (w) => <Badge tone={WORKER_TONE[w.status]}>{WORKER_LABEL[w.status]}</Badge>,
    },
    {
      id: 'compliance',
      header: 'Documents',
      render: (w) => (
        <Badge tone={COMPLIANCE_TONE[w.compliance_status ?? 'missing']}>
          {w.compliance_status ?? 'missing'}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: '',
      width: 360,
      render: (w) => (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => {
              setProblem(null)
              setDocsFor(w)
            }}
          >
            Documents
          </Button>
          {canInitiate && ['pending_verification', 'active'].includes(w.status) && (
            <Button
              size="sm"
              onClick={() => {
                setProblem(null)
                setEName(w.full_name)
                setETrade(w.custom_trade_name ? CUSTOM_TRADE : (w.trade_id ?? ''))
                setECustomTrade(w.custom_trade_name ?? '')
                setEMobile(splitMobile(w.mobile))
                setESkill(w.skill_level ?? '')
                setEditWorker(w)
              }}
            >
              Edit
            </Button>
          )}
          {canVerify &&
            WORKER_ACTIONS[w.status].map((action) => (
              <Button
                key={action}
                size="sm"
                disabled={busy}
                onClick={() => {
                  setProblem(null)
                  setChangeReason('')
                  setChanging({ worker: w, action })
                }}
              >
                {ACTION_LABEL[action]}
              </Button>
            ))}
          {canVerify && w.status === 'pending_verification' && (
            <>
              <Button
                size="sm"
                variant="primary"
                disabled={busy}
                onClick={() => void run(() => verifyWorker(w.id), 'Worker verified')}
              >
                {w.custom_trade_name ? 'Approve & add trade' : 'Verify'}
              </Button>
              <Button
                size="sm"
                disabled={busy}
                onClick={() => void run(() => rejectWorker(w.id), 'Worker rejected')}
              >
                Reject
              </Button>
            </>
          )}
        </div>
      ),
    },
  ]

  const orderColumns: Column<WorkOrder>[] = [
    { id: 'no', header: 'Work order', width: 120, render: (o) => o.work_order_no },
    {
      id: 'contractor',
      header: 'Contractor',
      render: (o) => contractorName.get(o.contractor_id) ?? '—',
    },
    { id: 'project', header: 'Project', render: (o) => projectName.get(o.project_id) ?? '—' },
    {
      id: 'manpower',
      header: 'Allocated',
      width: 110,
      render: (o) => `${o.allocated} / ${o.authorised_manpower || '—'}`,
    },
    {
      id: 'dates',
      header: 'Period',
      render: (o) =>
        `${fmtDayYear(o.start_date)}${o.end_date ? ` – ${fmtDayYear(o.end_date)}` : ' onward'}`,
    },
    {
      id: 'status',
      header: 'Status',
      render: (o) => <Badge tone={ORDER_TONE[o.status]}>{o.status}</Badge>,
    },
    {
      id: 'actions',
      header: '',
      width: 250,
      render: (o) => (
        <div className="flex flex-wrap gap-2">
          {canManage && o.status === 'draft' && (
            <Button
              size="sm"
              variant="primary"
              disabled={busy}
              onClick={() => void run(() => activateWorkOrder(o.id), 'Work order activated')}
            >
              Activate
            </Button>
          )}
          {canManage && o.status === 'active' && (
            <Button
              size="sm"
              disabled={busy}
              onClick={() => void run(() => closeWorkOrder(o.id), 'Work order closed')}
            >
              Close
            </Button>
          )}
          {canManage && o.status !== 'closed' && (
            <Button
              size="sm"
              onClick={() => {
                setProblem(null)
                setEManpower(String(o.authorised_manpower))
                setEEnd(o.end_date ?? '')
                setEditOrder(o)
              }}
            >
              Edit
            </Button>
          )}
          {canSeeRates && (
            <Button size="sm" onClick={() => setRateFor(o)}>
              Rates
            </Button>
          )}
        </div>
      ),
    },
  ]

  const allocationColumns: Column<Allocation>[] = [
    {
      id: 'worker',
      header: 'Worker',
      render: (a) => workerById.get(a.worker_id)?.full_name ?? '—',
    },
    {
      id: 'order',
      header: 'Work order',
      render: (a) => orderById.get(a.work_order_id)?.work_order_no ?? '—',
    },
    {
      id: 'period',
      header: 'Period',
      render: (a) =>
        `${fmtDayYear(a.start_date)}${a.end_date ? ` – ${fmtDayYear(a.end_date)}` : ' onward'}`,
    },
    {
      id: 'status',
      header: 'Status',
      render: (a) => <Badge tone={a.status === 'active' ? 'success' : 'neutral'}>{a.status}</Badge>,
    },
    {
      id: 'actions',
      header: '',
      width: 130,
      render: (a) =>
        canAllocate && a.status === 'active' ? (
          <Button
            size="sm"
            disabled={busy}
            onClick={() => void run(() => endAllocation(a.id, todayIso()), 'Allocation ended')}
          >
            End today
          </Button>
        ) : null,
    },
  ]

  const loading = workers.loading || orders.loading || allocations.loading
  const loadError = workers.error ?? orders.error ?? allocations.error
  const activeWorkers = workerRows.filter((w) => w.status === 'active')
  const activeOrders = orderRows.filter((o) => o.status === 'active')

  return (
    <div className="space-y-5">
      <PageHeader
        title="Contract workforce"
        hideTitle
        subtitle="Register contract workers, verify them, manage work orders and rates, and allocate workers to sites."
        actions={
          <>
            {canManage && (
              <Button onClick={() => setTradeOpen(true)}>
                <Plus size={15} className="mr-1.5" />
                Add trade
              </Button>
            )}
            {canInitiate && (
              <Button
                variant="primary"
                disabled={tradeRows.length === 0 || contractorRows.length === 0}
                onClick={() => {
                  setProblem(null)
                  setWContractor(contractorRows[0]?.id ?? '')
                  setWTrade(tradeRows[0]?.id ?? '')
                  setWorkerOpen(true)
                }}
              >
                <Plus size={15} className="mr-1.5" />
                Add worker
              </Button>
            )}
            {canManage && (
              <Button
                disabled={contractorRows.length === 0 || projects.length === 0}
                onClick={() => {
                  setProblem(null)
                  setOContractor(contractorRows[0]?.id ?? '')
                  setOProject(projects[0]?.id ?? '')
                  setOrderOpen(true)
                }}
              >
                <Plus size={15} className="mr-1.5" />
                New work order
              </Button>
            )}
            {canAllocate && (
              <Button
                disabled={activeWorkers.length === 0 || activeOrders.length === 0}
                onClick={() => {
                  setProblem(null)
                  setAWorker('')
                  setAOrder(activeOrders[0]?.id ?? '')
                  setASite('')
                  setAllocOpen(true)
                }}
              >
                <Plus size={15} className="mr-1.5" />
                Allocate worker
              </Button>
            )}
          </>
        }
        kpis={[
          { label: 'Workers', value: String(workers.data?.total ?? 0), info: 'Registered' },
          {
            label: 'Awaiting verification',
            value: String(workerRows.filter((w) => w.status === 'pending_verification').length),
            info: 'HR to verify',
          },
          {
            label: 'Active work orders',
            value: String(activeOrders.length),
            info: 'Open for work',
          },
        ]}
      />

      {canVerify && inbox.data && (
        <Card>
          <Text variant="body">
            <strong>HR inbox</strong> · {inbox.data.workers_to_verify} workers to verify ·{' '}
            {inbox.data.documents_expiring} documents expiring within 30 days ·{' '}
            {inbox.data.muster_rolls_to_verify} muster rolls to verify
          </Text>
        </Card>
      )}

      <Tabs
        items={[
          { id: 'workers', label: 'Workers', count: workers.data?.total ?? 0 },
          { id: 'orders', label: 'Work orders', count: orders.data?.total ?? 0 },
          { id: 'allocations', label: 'Allocations', count: allocations.data?.total ?? 0 },
          ...(canVerify || canAllocate ? [{ id: 'replacements', label: 'Replacements' }] : []),
          ...(canVerify || canClear ? [{ id: 'clearance', label: 'Clearance & gate passes' }] : []),
          ...(canPlan
            ? [
                { id: 'plan', label: 'Manpower plan' },
                { id: 'requisitions', label: 'Requisitions' },
                { id: 'transfers', label: 'Transfers' },
              ]
            : []),
        ]}
        active={tab}
        onChange={(id) => setTab(id as Tab)}
      />

      {loadError !== undefined && loadError !== null && (
        <Card role="alert" className="border-danger/40 bg-danger-soft/40">
          <Text variant="body" tone="danger">
            {errorMessage(loadError)}
          </Text>
        </Card>
      )}

      {loading && !workers.data ? (
        <TableShimmer
          label="Loading contract workforce"
          columns={[
            { id: 'code', header: 'Code', width: 120 },
            { id: 'worker', header: 'Worker', width: 150 },
            { id: 'trade', header: 'Trade', width: 120 },
            { id: 'skill', header: 'Skill level', width: 110 },
            { id: 'contractor', header: 'Contractor', width: 130 },
            { id: 'status', header: 'Worker status', width: 110, variant: 'pill' },
            { id: 'docs', header: 'Document status', width: 120, variant: 'pill' },
          ]}
          rows={4}
        />
      ) : tab === 'workers' ? (
        workerRows.length === 0 ? (
          <EmptyState
            icon={<HardHat size={28} />}
            title="No workers registered yet"
            description="Add a trade, then register workers under a contractor. HR verifies each worker before they can be allocated."
          />
        ) : (
          <div className="flex flex-col gap-3">
            <ListSearch
              label="Search workers"
              placeholder="Search by name, code or mobile"
              value={search}
              onChange={setSearch}
              matched={query === search.trim() ? found.data?.total : undefined}
              noun="worker"
            />
            {query && found.data?.items.length === 0 ? (
              <EmptyState
                icon={<HardHat size={28} />}
                title="No workers match"
                description="Try part of the name, the worker code (W-000012) or the mobile number."
              />
            ) : (
              <Card padded={false}>
                <DataTable
                  columns={workerColumns}
                  rows={query ? (found.data?.items ?? []) : workerRows}
                  rowKey={(w) => w.id}
                />
              </Card>
            )}
          </div>
        )
      ) : tab === 'orders' ? (
        orderRows.length === 0 ? (
          <EmptyState
            icon={<HardHat size={28} />}
            title="No work orders yet"
            description="A work order ties a contractor to a project, with the manpower and rates agreed."
          />
        ) : (
          <div className="flex flex-col gap-3">
            <ListSearch
              label="Search work orders"
              placeholder="Search by order no, contractor or project"
              value={orderSearch}
              onChange={setOrderSearch}
              matched={shownOrders.length}
              noun="work order"
            />
            {shownOrders.length === 0 ? (
              <EmptyState
                icon={<HardHat size={28} />}
                title="No work orders match"
                description="Try the order number (WO-001), the contractor or the project."
              />
            ) : (
              <Card padded={false}>
                <DataTable columns={orderColumns} rows={shownOrders} rowKey={(o) => o.id} />
              </Card>
            )}
          </div>
        )
      ) : tab === 'replacements' ? (
        <ReplacementQueue canDecide={canVerify} onDecided={bump} />
      ) : tab === 'clearance' ? (
        <ClearancePanel
          canManage={canClear}
          projects={projects.map((p) => ({ value: p.id, label: p.name }))}
        />
      ) : tab === 'plan' ? (
        <ManpowerPlanView />
      ) : tab === 'requisitions' ? (
        <RequisitionQueue canDecide={canPlan} />
      ) : tab === 'transfers' ? (
        <TransferQueue canDecide={canPlan} onDecided={bump} />
      ) : allocationRows.length === 0 ? (
        <EmptyState
          icon={<HardHat size={28} />}
          title="No allocations yet"
          description="Allocate verified workers to an active work order so that attendance can be recorded."
        />
      ) : (
        <div className="flex flex-col gap-3">
          <ListSearch
            label="Search allocations"
            placeholder="Search by worker, work order, project or site"
            value={allocationSearch}
            onChange={setAllocationSearch}
            matched={shownAllocations.length}
            noun="allocation"
          />
          {shownAllocations.length === 0 ? (
            <EmptyState
              icon={<HardHat size={28} />}
              title="No allocations match"
              description="Try the worker's name or code, the work order, the project or the site."
            />
          ) : (
            <Card padded={false}>
              <DataTable columns={allocationColumns} rows={shownAllocations} rowKey={(a) => a.id} />
            </Card>
          )}
        </div>
      )}

      <Modal
        open={tradeOpen}
        onClose={() => setTradeOpen(false)}
        title="Add trade"
        footer={
          <>
            <Button onClick={() => setTradeOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !tCode.trim() || !tName.trim()}
              onClick={() =>
                void run(
                  () => createTrade({ code: tCode.trim().toUpperCase(), name: tName.trim() }),
                  'Trade added',
                  () => {
                    setTradeOpen(false)
                    setTCode('')
                    setTName('')
                  },
                )
              }
            >
              Save trade
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label="Code" required>
            <Input
              aria-label="Trade code"
              value={tCode}
              onChange={(e) => setTCode(e.target.value)}
            />
          </FormField>
          <FormField label="Name" required>
            <Input
              aria-label="Trade name"
              value={tName}
              onChange={(e) => setTName(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={workerOpen}
        onClose={() => setWorkerOpen(false)}
        title="Add worker"
        footer={
          <>
            <Button onClick={() => setWorkerOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={
                busy ||
                !wName.trim() ||
                !wContractor ||
                !wTrade ||
                (isCustomWorkerTrade && !wCustomTrade.trim()) ||
                mobileError(wMobile) !== undefined ||
                idNumberError(wIdType, wIdNumber) !== undefined
              }
              onClick={() =>
                void run(
                  () =>
                    createWorker({
                      contractor_id: wContractor,
                      full_name: wName.trim(),
                      trade_id: isCustomWorkerTrade ? null : wTrade,
                      custom_trade_name: isCustomWorkerTrade ? wCustomTrade.trim() : null,
                      skill_level: wSkill,
                      mobile: joinMobile(wMobile),
                      id_type: wIdNumber.trim() ? wIdType : null,
                      id_number: wIdNumber.trim() || null,
                    }),
                  'Worker registered. HR will verify.',
                  () => {
                    setWorkerOpen(false)
                    setWName('')
                    setWTrade('')
                    setWCustomTrade('')
                    setWSkill('skilled')
                    setWMobile(EMPTY_MOBILE)
                    setWIdNumber('')
                  },
                )
              }
            >
              Register worker
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label="Full name" required>
            <Input
              aria-label="Worker full name"
              value={wName}
              onChange={(e) => setWName(e.target.value)}
            />
          </FormField>
          <FormField label="Contractor" required>
            <OptionField
              aria-label="Worker contractor"
              value={wContractor}
              onChange={(e) => setWContractor(e.target.value)}
              options={contractorRows.map((c) => ({ value: c.id, label: c.name }))}
            />
          </FormField>
          <FormField label="Trade" required>
            <OptionField
              aria-label="Worker trade"
              value={wTrade}
              onChange={(e) => {
                setWTrade(e.target.value)
                setWCustomTrade('')
              }}
              options={[
                ...tradeRows.map((t) => ({ value: t.id, label: t.name })),
                { value: CUSTOM_TRADE, label: 'Custom' },
              ]}
              placeholder="Select a trade"
            />
          </FormField>
          {isCustomWorkerTrade && (
            <div className="flex flex-col gap-[6px]">
              <FormField label="Custom trade" required>
                <Input
                  aria-label="Worker custom trade"
                  value={wCustomTrade}
                  onChange={(e) => setWCustomTrade(e.target.value)}
                  maxLength={100}
                />
              </FormField>
              <p className="text-caption text-foreground-muted">
                This trade will be added when the worker is verified.
              </p>
            </div>
          )}
          <FormField label="Skill level" required>
            <OptionField
              aria-label="Worker skill level"
              value={wSkill}
              onChange={(e) => setWSkill(e.target.value)}
              options={SKILL_LEVELS}
            />
          </FormField>
          <MobileField value={wMobile} onChange={setWMobile} ariaLabel="Worker mobile" />
          <div className="grid grid-cols-[160px_1fr] gap-3">
            <FormField label="ID type">
              <OptionField
                aria-label="Worker ID type"
                value={wIdType}
                onChange={(e) => {
                  setWIdType(e.target.value)
                  setWIdNumber('')
                }}
                options={ID_TYPES}
              />
            </FormField>
            <FormField label="ID number" error={idNumberError(wIdType, wIdNumber)}>
              <Input
                aria-label="Worker ID number"
                value={wIdNumber}
                autoComplete="off"
                inputMode={wIdType === 'aadhaar' ? 'numeric' : undefined}
                maxLength={wIdType === 'aadhaar' ? 12 : 30}
                placeholder={wIdType === 'aadhaar' ? '12 digit Aadhaar number' : undefined}
                onChange={(e) =>
                  setWIdNumber(
                    wIdType === 'aadhaar' ? digitsOnly(e.target.value, 12) : e.target.value,
                  )
                }
              />
            </FormField>
          </div>
        </div>
      </Modal>

      <Modal
        open={orderOpen}
        onClose={() => setOrderOpen(false)}
        title="New work order"
        footer={
          <>
            <Button onClick={() => setOrderOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !oNo.trim() || !oContractor || !oProject}
              onClick={() =>
                void run(
                  () =>
                    createWorkOrder({
                      work_order_no: oNo.trim(),
                      contractor_id: oContractor,
                      project_id: oProject,
                      authorised_manpower: Number(oManpower) || 0,
                      start_date: oStart,
                      max_overtime_hours_per_day: oOvertime || '0',
                    }),
                  'Work order created as a draft',
                  () => {
                    setOrderOpen(false)
                    setONo('')
                  },
                )
              }
            >
              Create work order
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label="Work order number" required>
            <Input
              aria-label="Work order number"
              value={oNo}
              onChange={(e) => setONo(e.target.value)}
            />
          </FormField>
          <FormField label="Contractor" required>
            <OptionField
              aria-label="Work order contractor"
              value={oContractor}
              onChange={(e) => setOContractor(e.target.value)}
              options={contractorRows.map((c) => ({ value: c.id, label: c.name }))}
            />
          </FormField>
          <FormField label="Project" required>
            <OptionField
              aria-label="Work order project"
              value={oProject}
              onChange={(e) => setOProject(e.target.value)}
              options={projects.map((p) => ({ value: p.id, label: p.name }))}
            />
          </FormField>
          <FormField label="Authorised manpower">
            <Input
              aria-label="Authorised manpower"
              inputMode="numeric"
              value={oManpower}
              onChange={(e) => setOManpower(e.target.value)}
            />
          </FormField>
          <FormField label="Start date">
            <Input
              aria-label="Work order start date"
              type="date"
              value={oStart}
              onChange={(e) => setOStart(e.target.value)}
            />
          </FormField>
          <FormField label="Maximum overtime per day (hours)">
            <Input
              aria-label="Maximum overtime hours"
              inputMode="decimal"
              value={oOvertime}
              onChange={(e) => setOOvertime(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={rateFor !== null}
        onClose={() => setRateFor(null)}
        title={`Rates · ${rateFor?.work_order_no ?? ''}`}
        footer={<Button onClick={() => setRateFor(null)}>Close</Button>}
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          {(rates.data?.items ?? []).length === 0 ? (
            <Text variant="body" tone="muted">
              No rates set. Attendance cannot be recorded for a trade until it has a rate.
            </Text>
          ) : (
            <ul className="divide-y divide-line rounded-control border border-line">
              {(rates.data?.items ?? []).map((r) => (
                <li key={r.id} className="flex justify-between gap-3 px-3 py-2">
                  <Text variant="body">
                    {tradeName.get(r.trade_id) ?? 'Trade'}
                    {r.skill_level ? ` · ${r.skill_level}` : ''}
                  </Text>
                  <div className="flex items-center gap-2">
                    <Text variant="caption" tone="muted">
                      {inr(Number(r.daily_rate))}/day · OT {inr(Number(r.overtime_rate))}/hr · from{' '}
                      {fmtDayYear(r.effective_from)}
                      {r.effective_to ? ` to ${fmtDayYear(r.effective_to)}` : ''}
                    </Text>
                    {canRates && (
                      <Button
                        size="sm"
                        onClick={() => {
                          setProblem(null)
                          setEDaily(r.daily_rate)
                          setEOvertime(r.overtime_rate)
                          setEditRate(r)
                        }}
                      >
                        Edit
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {canRates && rateFor && (
            <div className="flex flex-col gap-3 border-t border-line pt-3">
              <FormField label="Trade">
                <OptionField
                  aria-label="Rate trade"
                  value={rTrade}
                  placeholder="Choose a trade"
                  onChange={(e) => setRTrade(e.target.value)}
                  options={tradeRows.map((t) => ({ value: t.id, label: t.name }))}
                />
              </FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Daily rate">
                  <Input
                    aria-label="Daily rate"
                    inputMode="decimal"
                    value={rDaily}
                    onChange={(e) => setRDaily(e.target.value)}
                  />
                </FormField>
                <FormField label="Overtime rate (per hour)">
                  <Input
                    aria-label="Overtime rate"
                    inputMode="decimal"
                    value={rOvertime}
                    onChange={(e) => setROvertime(e.target.value)}
                  />
                </FormField>
              </div>
              <FormField label="Effective from">
                <Input
                  aria-label="Rate effective from"
                  type="date"
                  value={rFrom}
                  onChange={(e) => setRFrom(e.target.value)}
                />
              </FormField>
              <div>
                <Button
                  variant="primary"
                  disabled={busy || !rTrade || !rDaily}
                  onClick={() =>
                    void run(
                      () =>
                        addRate(rateFor.id, {
                          trade_id: rTrade,
                          daily_rate: rDaily,
                          overtime_rate: rOvertime || '0',
                          effective_from: rFrom,
                        }),
                      'Rate added',
                      () => {
                        setRDaily('')
                        setROvertime('')
                      },
                    )
                  }
                >
                  Add rate
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={allocOpen}
        onClose={() => setAllocOpen(false)}
        title="Allocate worker"
        footer={
          <>
            <Button onClick={() => setAllocOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !aWorker || !aOrder || !aSite}
              onClick={() =>
                void run(
                  () =>
                    allocateWorker({
                      worker_id: aWorker,
                      work_order_id: aOrder,
                      work_site_id: aSite || null,
                      start_date: aStart,
                      override_reason: aOverride.trim() || undefined,
                    }),
                  'Worker allocated',
                  () => setAllocOpen(false),
                )
              }
            >
              Allocate
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label="Worker" required>
            <SearchSelect
              ariaLabel="Allocate worker"
              placeholder="Search by name, code or mobile"
              emptyText="No active worker matches"
              value={aWorker}
              onChange={setAWorker}
              options={activeWorkers.map((w) => ({
                value: w.id,
                label: `${w.worker_code} · ${w.full_name}`,
                hint: [
                  w.trade_id ? tradeName.get(w.trade_id) : w.custom_trade_name,
                  contractorName.get(w.contractor_id),
                  w.mobile ? formatMobile(w.mobile) : null,
                ]
                  .filter(Boolean)
                  .join(' · '),
              }))}
            />
          </FormField>
          <FormField label="Work order" required>
            <OptionField
              aria-label="Allocate to work order"
              value={aOrder}
              onChange={(e) => {
                setAOrder(e.target.value)
                setASite('')
              }}
              options={activeOrders.map((o) => ({ value: o.id, label: o.work_order_no }))}
            />
          </FormField>
          <FormField label="Work site" required>
            <OptionField
              aria-label="Allocate to work site"
              value={aSite}
              placeholder="Choose a site"
              onChange={(e) => setASite(e.target.value)}
              options={(sites.data ?? [])
                .filter((x) => x.is_active && x.project_id === orderById.get(aOrder)?.project_id)
                .map((x) => ({ value: x.id, label: x.name }))}
            />
          </FormField>
          <FormField label="Start date">
            <Input
              aria-label="Allocation start date"
              type="date"
              value={aStart}
              onChange={(e) => setAStart(e.target.value)}
            />
          </FormField>
          {canManage && (
            <FormField label="Reason to go beyond the authorised manpower (HR only)">
              <Input
                aria-label="Allocation override reason"
                value={aOverride}
                onChange={(e) => setAOverride(e.target.value)}
              />
            </FormField>
          )}
        </div>
      </Modal>

      <Modal
        open={!!changing}
        onClose={() => setChanging(null)}
        title={`${changing ? ACTION_LABEL[changing.action] : ''} ${changing?.worker.full_name ?? ''}`}
        footer={
          <>
            <Button onClick={() => setChanging(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || changeReason.trim().length < 3}
              onClick={() =>
                void run(
                  () =>
                    workerAction(
                      changing?.worker.id ?? '',
                      changing?.action ?? 'block',
                      changeReason.trim(),
                    ),
                  'Worker updated',
                  () => setChanging(null),
                )
              }
            >
              Confirm
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <Text variant="caption" tone="muted">
            Blocking or demobilising a worker also ends their active allocations.
          </Text>
          <FormField label="Reason" required>
            <Input
              aria-label="Status change reason"
              value={changeReason}
              onChange={(e) => setChangeReason(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={!!editWorker}
        onClose={() => setEditWorker(null)}
        title={`Edit ${editWorker?.full_name ?? 'worker'}`}
        footer={
          <>
            <Button onClick={() => setEditWorker(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={
                busy ||
                !eName.trim() ||
                !eTrade ||
                (eTrade === CUSTOM_TRADE && !eCustomTrade.trim()) ||
                mobileError(eMobile) !== undefined
              }
              onClick={() =>
                void run(
                  () =>
                    updateWorker(editWorker?.id ?? '', {
                      full_name: eName.trim(),
                      ...(eTrade === CUSTOM_TRADE
                        ? { trade_id: null, custom_trade_name: eCustomTrade.trim() }
                        : { trade_id: eTrade, custom_trade_name: null }),
                      mobile: joinMobile(eMobile),
                      skill_level: eSkill.trim() || null,
                    }),
                  'Worker updated',
                  () => setEditWorker(null),
                )
              }
            >
              Save worker
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label="Full name" required>
            <Input
              aria-label="Edit worker name"
              value={eName}
              onChange={(e) => setEName(e.target.value)}
            />
          </FormField>
          <FormField label="Trade" required>
            <OptionField
              aria-label="Edit worker trade"
              value={eTrade}
              onChange={(e) => setETrade(e.target.value)}
              options={[
                ...tradeRows.map((t) => ({ value: t.id, label: t.name })),
                { value: CUSTOM_TRADE, label: 'Custom' },
              ]}
            />
          </FormField>
          {eTrade === CUSTOM_TRADE && (
            <FormField label="Custom trade" required>
              <Input
                aria-label="Edit custom trade"
                value={eCustomTrade}
                onChange={(e) => setECustomTrade(e.target.value)}
                maxLength={100}
              />
            </FormField>
          )}
          <MobileField value={eMobile} onChange={setEMobile} ariaLabel="Edit worker mobile" />
          <FormField label="Skill level">
            <Input
              aria-label="Edit worker skill level"
              value={eSkill}
              onChange={(e) => setESkill(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={!!editOrder}
        onClose={() => setEditOrder(null)}
        title={`Edit ${editOrder?.work_order_no ?? 'work order'}`}
        footer={
          <>
            <Button onClick={() => setEditOrder(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || eManpower === ''}
              onClick={() =>
                void run(
                  () =>
                    updateWorkOrder(editOrder?.id ?? '', {
                      authorised_manpower: Number(eManpower),
                      end_date: eEnd || null,
                    }),
                  'Work order updated',
                  () => setEditOrder(null),
                )
              }
            >
              Save work order
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label="Authorised manpower" required>
            <Input
              aria-label="Edit authorised manpower"
              inputMode="numeric"
              value={eManpower}
              onChange={(e) => setEManpower(e.target.value)}
            />
          </FormField>
          <FormField label="End date">
            <Input
              aria-label="Edit end date"
              type="date"
              value={eEnd}
              onChange={(e) => setEEnd(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={!!editRate}
        onClose={() => setEditRate(null)}
        title="Edit rate"
        footer={
          <>
            <Button onClick={() => setEditRate(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !eDaily}
              onClick={() =>
                void run(
                  () =>
                    updateRate(rateFor?.id ?? '', editRate?.id ?? '', {
                      daily_rate: eDaily,
                      overtime_rate: eOvertime || '0',
                    }),
                  'Rate updated',
                  () => setEditRate(null),
                )
              }
            >
              Save rate
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label="Daily rate" required>
            <Input
              aria-label="Edit daily rate"
              inputMode="decimal"
              value={eDaily}
              onChange={(e) => setEDaily(e.target.value)}
            />
          </FormField>
          <FormField label="Overtime rate (per hour)">
            <Input
              aria-label="Edit overtime rate"
              inputMode="decimal"
              value={eOvertime}
              onChange={(e) => setEOvertime(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      <WorkerDocumentsDialog
        worker={docsFor}
        canAdd={canInitiate || canVerify}
        canVerify={canVerify}
        onClose={() => setDocsFor(null)}
        onChanged={bump}
      />
    </div>
  )
}
