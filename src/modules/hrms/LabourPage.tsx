import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, HardHat, Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Tabs,
  Text,
  useToast,
} from '@shared/components'
import type { ProjectDetail } from '@shared/projects/projectsApi'
import { fmtDayYear, inr } from '@shared/utils/format'
import {
  createContractor,
  createDeployment,
  createMusterRoll,
  listContractors,
  listDeployments,
  listMusterRolls,
  updateContractor,
  updateDeployment,
  type Contractor,
  type Deployment,
  type MusterRoll,
} from './hrmsApi'
import OptionField from './OptionField'

type LabourTab = 'contractors' | 'deployments' | 'muster'

const todayIso = () => new Date().toISOString().slice(0, 10)

export default function LabourPage({
  projects,
  projectId,
  onProjectChange,
}: {
  projects: readonly ProjectDetail[]
  projectId: string
  onProjectChange: (nextId: string) => void
}) {
  const canView = useCan('hrms:view')
  const canManage = useCan('hrms:labour')
  const toast = useToast()

  const [tab, setTab] = useState<LabourTab>('contractors')
  const [contractors, setContractors] = useState<Contractor[]>([])
  const [deployments, setDeployments] = useState<Deployment[]>([])
  const [musterRolls, setMusterRolls] = useState<MusterRoll[]>([])
  const [rev, setRev] = useState(0)
  const loadKey = `${projectId}:${rev}`
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [contractorModal, setContractorModal] = useState(false)
  const [cName, setCName] = useState('')
  const [cTrade, setCTrade] = useState('Masonry')
  const [cContact, setCContact] = useState('')
  const [cPhone, setCPhone] = useState('')
  const [cReg, setCReg] = useState('')

  const [deploymentModal, setDeploymentModal] = useState(false)
  const [dProject, setDProject] = useState('')
  const [dContractor, setDContractor] = useState('')
  const [dTrade, setDTrade] = useState('')
  const [dRate, setDRate] = useState('850.00')
  const [dOtRate, setDOtRate] = useState('120.00')
  const [dStart, setDStart] = useState(todayIso)

  const [musterModal, setMusterModal] = useState(false)
  const [mDeployment, setMusterDeployment] = useState('')
  const [mDate, setMDate] = useState(todayIso)
  const [mHeadcount, setMHeadcount] = useState('10')
  const [mOvertime, setMOvertime] = useState('0')
  const [mNotes, setMNotes] = useState('')

  useEffect(() => {
    if (!canView) return
    let cancelled = false
    const filterProject = projectId || undefined
    Promise.all([listContractors(), listDeployments(filterProject), listMusterRolls(filterProject)])
      .then(([cRes, dRes, mRes]) => {
        if (cancelled) return
        setContractors(cRes.items)
        setDeployments(dRes.items)
        setMusterRolls(mRes.items)
        setError(null)
        setSettledKey(loadKey)
      })
      .catch((err) => {
        if (cancelled) return
        setError(errorMessage(err))
        setSettledKey(loadKey)
      })
    return () => {
      cancelled = true
    }
  }, [canView, projectId, loadKey])

  const loading = canView && settledKey !== loadKey
  const reload = () => setRev((n) => n + 1)

  if (!canView) {
    return (
      <EmptyState
        icon={<HardHat size={28} />}
        title="You do not have access to contract labour"
        description="Ask an administrator for the View HRMS permission."
      />
    )
  }

  const projectNames = new Map(projects.map((p) => [p.id, p.name]))
  const contractorById = new Map(contractors.map((c) => [c.id, c]))
  const deploymentById = new Map(deployments.map((d) => [d.id, d]))
  const activeContractors = contractors.filter((c) => c.status === 'active')
  const activeDeployments = deployments.filter((d) => d.status === 'active')

  const openDeploymentModal = () => {
    const firstContractor = activeContractors[0]
    setDProject(projectId || projects[0]?.id || '')
    setDContractor(firstContractor?.id ?? '')
    setDTrade(firstContractor?.trade ?? 'General')
    setDeploymentModal(true)
  }

  const openMusterModal = () => {
    setMusterDeployment(activeDeployments[0]?.id ?? '')
    setMusterModal(true)
  }

  const submitContractor = async () => {
    setBusy(true)
    try {
      await createContractor({
        name: cName,
        trade: cTrade,
        contact_person: cContact || null,
        phone: cPhone || null,
        registration_no: cReg || null,
      })
      toast('Contractor added')
      setContractorModal(false)
      setCName('')
      setCContact('')
      setCPhone('')
      setCReg('')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const submitDeployment = async () => {
    setBusy(true)
    try {
      await createDeployment({
        project_id: dProject,
        contractor_id: dContractor,
        trade: dTrade,
        daily_wage_rate: dRate,
        overtime_hourly_rate: dOtRate || '0',
        start_date: dStart,
      })
      toast('Site deployment created')
      setDeploymentModal(false)
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const submitMuster = async () => {
    setBusy(true)
    try {
      await createMusterRoll({
        deployment_id: mDeployment,
        work_date: mDate,
        headcount: Number(mHeadcount),
        overtime_hours: mOvertime || '0',
        notes: mNotes || null,
      })
      toast('Daily muster roll recorded')
      setMusterModal(false)
      setMNotes('')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const toggleContractorStatus = async (c: Contractor) => {
    const next = c.status === 'active' ? 'inactive' : 'active'
    try {
      await updateContractor(c.id, { status: next })
      toast(`Contractor marked ${next}`)
      reload()
    } catch (err) {
      toast(errorMessage(err))
    }
  }

  const completeDeployment = async (d: Deployment) => {
    try {
      await updateDeployment(d.id, { status: 'completed', end_date: todayIso() })
      toast('Deployment completed')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="HRMS · Contract labour"
        title="Contract labour"
        hideTitle
        subtitle="Manage labour contractors, project rate-card deployments, and daily muster rolls."
        actions={
          <>
            <Link to="/hrms">
              <Button>
                <ArrowLeft size={15} className="mr-1.5" />
                HRMS overview
              </Button>
            </Link>
            <Link to="/hrms/workforce">
              <Button>
                <HardHat size={15} className="mr-1.5" />
                Manage workers
              </Button>
            </Link>
            {canManage && (
              <>
                <Button onClick={() => setContractorModal(true)}>
                  <Plus size={15} className="mr-1.5" />
                  Add contractor
                </Button>
                <Button
                  disabled={activeContractors.length === 0 || projects.length === 0}
                  onClick={openDeploymentModal}
                >
                  <Plus size={15} className="mr-1.5" />
                  New deployment
                </Button>
                <Button
                  variant="primary"
                  disabled={activeDeployments.length === 0}
                  onClick={openMusterModal}
                >
                  <Plus size={15} className="mr-1.5" />
                  Record muster roll
                </Button>
              </>
            )}
          </>
        }
        kpis={[
          { label: 'Contractors', value: String(contractors.length), note: 'Registered firms' },
          {
            label: 'Active deployments',
            value: String(activeDeployments.length),
            note: 'Assigned to sites',
          },
          { label: 'Muster entries', value: String(musterRolls.length), note: 'Daily roll logs' },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          items={[
            { id: 'contractors', label: 'Contractors', count: contractors.length },
            { id: 'deployments', label: 'Site deployments', count: deployments.length },
            { id: 'muster', label: 'Daily muster rolls', count: musterRolls.length },
          ]}
          active={tab}
          onChange={(id) => setTab(id as LabourTab)}
        />
        <div className="w-[220px]">
          <OptionField
            aria-label="Filter by site"
            value={projectId}
            placeholder="All sites"
            onChange={(e) => onProjectChange(e.target.value)}
            options={projects.map((p) => ({ value: p.id, label: p.name }))}
          />
        </div>
      </div>

      {error && (
        <Card role="alert" className="border-danger/40 bg-danger-soft/40">
          <Text variant="body" tone="danger">
            {error}
          </Text>
        </Card>
      )}

      {loading ? (
        <Card>
          <Text variant="body" tone="muted">
            Loading contract labour…
          </Text>
        </Card>
      ) : tab === 'contractors' ? (
        contractors.length === 0 ? (
          <EmptyState
            icon={<HardHat size={28} />}
            title="No labour contractors yet"
            description="Add a contractor firm to begin assigning site crews and daily muster rolls."
          />
        ) : (
          <div className="grid grid-cols-1 gap-grid md:grid-cols-2 xl:grid-cols-3">
            {contractors.map((c) => (
              <Card key={c.id} className="flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Text variant="cardTitle">{c.name}</Text>
                    <Text variant="caption" tone="muted">
                      {c.trade}
                      {c.registration_no ? ` · Reg ${c.registration_no}` : ''}
                    </Text>
                  </div>
                  <Badge tone={c.status === 'active' ? 'success' : 'neutral'}>{c.status}</Badge>
                </div>
                {(c.contact_person || c.phone) && (
                  <Text variant="body" tone="muted">
                    {[c.contact_person, c.phone].filter(Boolean).join(' · ')}
                  </Text>
                )}
                {canManage && (
                  <div>
                    <Button size="sm" onClick={() => void toggleContractorStatus(c)}>
                      {c.status === 'active' ? 'Deactivate' : 'Activate'}
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )
      ) : tab === 'deployments' ? (
        deployments.length === 0 ? (
          <EmptyState
            icon={<HardHat size={28} />}
            title="No site deployments yet"
            description="Assign an active contractor to a project site with daily and overtime wage rates."
          />
        ) : (
          <Card padded={false}>
            <ul className="divide-y divide-line">
              {deployments.map((d) => {
                const contractor = contractorById.get(d.contractor_id)
                const siteName = projectNames.get(d.project_id) ?? 'Site'
                return (
                  <li
                    key={d.id}
                    className="flex flex-col justify-between gap-3 p-card sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Text variant="cardTitle">{contractor?.name ?? 'Contractor'}</Text>
                        <Badge tone="info">{d.trade}</Badge>
                        <Badge tone={d.status === 'active' ? 'success' : 'neutral'}>
                          {d.status}
                        </Badge>
                      </div>
                      <Text variant="caption" tone="muted">
                        {siteName} · {inr(Number(d.daily_wage_rate))}/day · OT{' '}
                        {inr(Number(d.overtime_hourly_rate))}/hr · From {fmtDayYear(d.start_date)}
                      </Text>
                    </div>
                    {canManage && d.status === 'active' && (
                      <Button size="sm" onClick={() => void completeDeployment(d)}>
                        Mark completed
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          </Card>
        )
      ) : musterRolls.length === 0 ? (
        <EmptyState
          icon={<HardHat size={28} />}
          title="No muster rolls recorded"
          description="Record daily worker headcounts on an active site deployment to calculate wages."
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {musterRolls.map((m) => {
              const dep = deploymentById.get(m.deployment_id)
              const contractor = dep ? contractorById.get(dep.contractor_id) : undefined
              const siteName = projectNames.get(m.project_id) ?? 'Site'
              return (
                <li
                  key={m.id}
                  className="flex flex-col justify-between gap-2 p-card sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Text variant="cardTitle">{contractor?.name ?? dep?.trade ?? 'Crew'}</Text>
                      <Badge tone="neutral">{fmtDayYear(m.work_date)}</Badge>
                      <Badge tone="info">{m.headcount} workers</Badge>
                    </div>
                    <Text variant="caption" tone="muted">
                      {siteName} · {dep?.trade ?? ''} · OT {Number(m.overtime_hours)} hrs
                      {m.notes ? ` · ${m.notes}` : ''}
                    </Text>
                  </div>
                  <Text variant="cardTitle">{inr(Number(m.total_wage))}</Text>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <Modal
        open={contractorModal}
        onClose={() => setContractorModal(false)}
        title="Add labour contractor"
        footer={
          <>
            <Button onClick={() => setContractorModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !cName.trim() || !cTrade.trim()}
              onClick={() => void submitContractor()}
            >
              Save contractor
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Contractor firm name" required>
            <Input
              aria-label="Contractor firm name"
              value={cName}
              onChange={(e) => setCName(e.target.value)}
            />
          </FormField>
          <FormField label="Primary trade" required>
            <Input
              aria-label="Primary trade"
              value={cTrade}
              onChange={(e) => setCTrade(e.target.value)}
            />
          </FormField>
          <FormField label="Contact person">
            <Input
              aria-label="Contact person"
              value={cContact}
              onChange={(e) => setCContact(e.target.value)}
            />
          </FormField>
          <FormField label="Phone">
            <Input aria-label="Phone" value={cPhone} onChange={(e) => setCPhone(e.target.value)} />
          </FormField>
          <FormField label="Registration / PF no.">
            <Input
              aria-label="Registration number"
              value={cReg}
              onChange={(e) => setCReg(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={deploymentModal}
        onClose={() => setDeploymentModal(false)}
        title="New site deployment"
        footer={
          <>
            <Button onClick={() => setDeploymentModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !dProject || !dContractor || !dTrade.trim()}
              onClick={() => void submitDeployment()}
            >
              Create deployment
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Project site" required>
            <OptionField
              aria-label="Deployment project"
              value={dProject}
              onChange={(e) => setDProject(e.target.value)}
              options={projects.map((p) => ({ value: p.id, label: p.name }))}
            />
          </FormField>
          <FormField label="Contractor" required>
            <OptionField
              aria-label="Deployment contractor"
              value={dContractor}
              onChange={(e) => setDContractor(e.target.value)}
              options={activeContractors.map((c) => ({ value: c.id, label: c.name }))}
            />
          </FormField>
          <FormField label="Trade" required>
            <Input
              aria-label="Deployment trade"
              value={dTrade}
              onChange={(e) => setDTrade(e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Daily wage rate" required>
              <Input
                aria-label="Daily wage rate"
                type="number"
                value={dRate}
                onChange={(e) => setDRate(e.target.value)}
              />
            </FormField>
            <FormField label="OT hourly rate">
              <Input
                aria-label="Overtime hourly rate"
                type="number"
                value={dOtRate}
                onChange={(e) => setDOtRate(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Start date" required>
            <Input
              aria-label="Start date"
              type="date"
              value={dStart}
              onChange={(e) => setDStart(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={musterModal}
        onClose={() => setMusterModal(false)}
        title="Record daily muster roll"
        footer={
          <>
            <Button onClick={() => setMusterModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !mDeployment || Number(mHeadcount) < 1}
              onClick={() => void submitMuster()}
            >
              Record muster
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Deployment" required>
            <OptionField
              aria-label="Muster deployment"
              value={mDeployment}
              onChange={(e) => setMusterDeployment(e.target.value)}
              options={activeDeployments.map((d) => ({
                value: d.id,
                label: `${contractorById.get(d.contractor_id)?.name ?? 'Contractor'} · ${d.trade}`,
              }))}
            />
          </FormField>
          <FormField label="Work date" required>
            <Input
              aria-label="Work date"
              type="date"
              value={mDate}
              onChange={(e) => setMDate(e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Headcount" required>
              <Input
                aria-label="Headcount"
                type="number"
                min={1}
                value={mHeadcount}
                onChange={(e) => setMHeadcount(e.target.value)}
              />
            </FormField>
            <FormField label="Overtime hours">
              <Input
                aria-label="Overtime hours"
                type="number"
                min={0}
                step="0.5"
                value={mOvertime}
                onChange={(e) => setMOvertime(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Notes">
            <Input
              aria-label="Muster notes"
              value={mNotes}
              onChange={(e) => setMNotes(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>
    </div>
  )
}
