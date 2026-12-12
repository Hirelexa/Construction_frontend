import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Plus, ShieldCheck } from 'lucide-react'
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
  Select,
  Tabs,
  Text,
  Textarea,
  useToast,
  type BadgeTone,
} from '@shared/components'
import type { ProjectDetail } from '@shared/projects/projectsApi'
import { fmtDayTime, fmtDayYear } from '@shared/utils/format'
import {
  createIncident,
  createPermit,
  createToolboxTalk,
  listIncidents,
  listPermits,
  listToolboxTalks,
  updateIncident,
  updatePermit,
  type IncidentSeverity,
  type IncidentStatus,
  type IncidentType,
  type PermitStatus,
  type PermitType,
  type SafetyIncident,
  type SafetyPermit,
  type ToolboxTalk,
} from './hrmsApi'
import OptionField from './OptionField'
import SafetyChecklistsPanel from './SafetyChecklistsPanel'

type SafetyTab = 'permits' | 'talks' | 'incidents' | 'checklists'

const PERMIT_TYPES: readonly PermitType[] = [
  'hot_work',
  'height',
  'excavation',
  'electrical',
  'confined_space',
  'general',
]
const SEVERITIES: readonly IncidentSeverity[] = ['low', 'medium', 'high', 'critical']
const RECORD_TYPES: readonly IncidentType[] = ['inspection', 'incident', 'near_miss']

const PERMIT_TONE: Record<PermitStatus, BadgeTone> = {
  draft: 'info',
  active: 'success',
  closed: 'neutral',
  revoked: 'danger',
}

const SEVERITY_TONE: Record<IncidentSeverity, BadgeTone> = {
  low: 'neutral',
  medium: 'info',
  high: 'warning',
  critical: 'danger',
}

const INCIDENT_TONE: Record<IncidentStatus, BadgeTone> = {
  open: 'danger',
  investigating: 'warning',
  resolved: 'success',
}

const todayIso = () => new Date().toISOString().slice(0, 10)

export default function SafetyPage({
  projects,
  projectId,
  onProjectChange,
}: {
  projects: readonly ProjectDetail[]
  projectId: string
  onProjectChange: (nextId: string) => void
}) {
  const canSiteSafety = useCan('hrms:safety_site')
  const canView = useCan('hrms:view') || canSiteSafety
  const canManage = useCan('hrms:safety') || canSiteSafety
  const canClear = useCan('hrms:clearance_manage')
  const toast = useToast()

  const [tab, setTab] = useState<SafetyTab>('permits')
  const [permits, setPermits] = useState<SafetyPermit[]>([])
  const [talks, setTalks] = useState<ToolboxTalk[]>([])
  const [incidents, setIncidents] = useState<SafetyIncident[]>([])
  const [rev, setRev] = useState(0)
  const loadKey = `${projectId}:${rev}`
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [permitModal, setPermitModal] = useState(false)
  const [pProject, setPProject] = useState('')
  const [pTitle, setPTitle] = useState('')
  const [pType, setPType] = useState<PermitType>('hot_work')
  const [pLocation, setPLocation] = useState('')
  const [pFrom, setPFrom] = useState(`${todayIso()}T08:00`)
  const [pTo, setPTo] = useState(`${todayIso()}T18:00`)
  const [pIssuer, setPIssuer] = useState('')
  const [pRemarks, setPRemarks] = useState('')

  const [talkModal, setTalkModal] = useState(false)
  const [tProject, setTProject] = useState('')
  const [tDate, setTDate] = useState(todayIso)
  const [tTopic, setTTopic] = useState('')
  const [tConductor, setTConductor] = useState('')
  const [tAttendees, setTAttendees] = useState('15')
  const [tSummary, setTSummary] = useState('')

  const [incidentModal, setIncidentModal] = useState(false)
  const [iProject, setIProject] = useState('')
  const [iType, setIType] = useState<IncidentType>('inspection')
  const [iSeverity, setISeverity] = useState<IncidentSeverity>('medium')
  const [iTitle, setITitle] = useState('')
  const [iLocation, setILocation] = useState('')
  const [iDate, setIDate] = useState(todayIso)
  const [iAction, setIAction] = useState('')

  useEffect(() => {
    if (!canView) return
    let cancelled = false
    const filterProject = projectId || undefined
    Promise.all([
      listPermits(filterProject),
      listToolboxTalks(filterProject),
      listIncidents(filterProject),
    ])
      .then(([pRes, tRes, iRes]) => {
        if (cancelled) return
        setPermits(pRes.items)
        setTalks(tRes.items)
        setIncidents(iRes.items)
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
        icon={<ShieldCheck size={28} />}
        title="You do not have access to safety compliance"
        description="Ask an administrator for the View HRMS permission."
      />
    )
  }

  const projectNames = new Map(projects.map((p) => [p.id, p.name]))
  const defaultProjectId = projectId || projects[0]?.id || ''
  const activePermits = permits.filter((p) => p.status === 'active')
  const openFindings = incidents.filter((i) => i.status !== 'resolved')

  const submitPermit = async () => {
    setBusy(true)
    try {
      await createPermit({
        project_id: pProject,
        title: pTitle,
        permit_type: pType,
        location: pLocation,
        valid_from: new Date(pFrom).toISOString(),
        valid_to: new Date(pTo).toISOString(),
        status: 'active',
        issuer_name: pIssuer || null,
        remarks: pRemarks || null,
      })
      toast('Work permit issued')
      setPermitModal(false)
      setPTitle('')
      setPLocation('')
      setPRemarks('')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const submitTalk = async () => {
    setBusy(true)
    try {
      await createToolboxTalk({
        project_id: tProject,
        talk_date: tDate,
        topic: tTopic,
        conductor_name: tConductor,
        attendee_count: Number(tAttendees),
        summary: tSummary || null,
      })
      toast('Toolbox talk logged')
      setTalkModal(false)
      setTTopic('')
      setTSummary('')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const submitIncident = async () => {
    setBusy(true)
    try {
      await createIncident({
        project_id: iProject,
        record_type: iType,
        severity: iSeverity,
        title: iTitle,
        location: iLocation,
        reported_date: iDate,
        corrective_action: iAction || null,
      })
      toast('Safety record logged')
      setIncidentModal(false)
      setITitle('')
      setILocation('')
      setIAction('')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const setPermitStatus = async (id: string, status: PermitStatus) => {
    try {
      await updatePermit(id, { status })
      toast(`Permit marked ${status}`)
      reload()
    } catch (err) {
      toast(errorMessage(err))
    }
  }

  const setIncidentStatus = async (id: string, status: IncidentStatus) => {
    try {
      await updateIncident(id, { status })
      toast(`Record marked ${status}`)
      reload()
    } catch (err) {
      toast(errorMessage(err))
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="HRMS · Safety & compliance"
        title="Safety & compliance"
        hideTitle
        subtitle="Manage site work permits, daily toolbox briefings, inspections, and incident resolution."
        actions={
          <>
            <Link to="/hrms">
              <Button>
                <ArrowLeft size={15} className="mr-1.5" />
                HRMS overview
              </Button>
            </Link>
            {canManage && (
              <>
                <Button
                  disabled={projects.length === 0}
                  onClick={() => {
                    setTProject(defaultProjectId)
                    setTalkModal(true)
                  }}
                >
                  <Plus size={15} className="mr-1.5" />
                  Log toolbox talk
                </Button>
                <Button
                  disabled={projects.length === 0}
                  onClick={() => {
                    setIProject(defaultProjectId)
                    setIncidentModal(true)
                  }}
                >
                  <Plus size={15} className="mr-1.5" />
                  Report finding
                </Button>
                <Button
                  variant="primary"
                  disabled={projects.length === 0}
                  onClick={() => {
                    setPProject(defaultProjectId)
                    setPermitModal(true)
                  }}
                >
                  <Plus size={15} className="mr-1.5" />
                  Issue permit
                </Button>
              </>
            )}
          </>
        }
        kpis={[
          { label: 'Active permits', value: String(activePermits.length), note: 'Live site PTWs' },
          { label: 'Toolbox talks', value: String(talks.length), note: 'Briefings logged' },
          {
            label: 'Open findings',
            value: String(openFindings.length),
            note: 'Awaiting closure',
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          items={[
            { id: 'permits', label: 'Work permits', count: permits.length },
            { id: 'talks', label: 'Toolbox talks', count: talks.length },
            { id: 'incidents', label: 'Inspections & incidents', count: incidents.length },
            { id: 'checklists', label: 'Zone checklists' },
          ]}
          active={tab}
          onChange={(id) => setTab(id as SafetyTab)}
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

      {tab === 'checklists' ? (
        <SafetyChecklistsPanel
          canSubmit={canManage || canClear}
          siteManager={false}
          projectId={projectId}
        />
      ) : loading ? (
        <Card>
          <Text variant="body" tone="muted">
            Loading safety compliance…
          </Text>
        </Card>
      ) : tab === 'permits' ? (
        permits.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck size={28} />}
            title="No work permits yet"
            description="Issue a Permit-to-Work before hot work, excavation, electrical, or height activities begin."
          />
        ) : (
          <Card padded={false}>
            <ul className="divide-y divide-line">
              {permits.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-col justify-between gap-3 p-card sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Text variant="cardTitle">{p.title}</Text>
                      <Badge tone="neutral">{p.permit_type.replace('_', ' ')}</Badge>
                      <Badge tone={PERMIT_TONE[p.status]}>{p.status}</Badge>
                    </div>
                    <Text variant="caption" tone="muted">
                      {projectNames.get(p.project_id) ?? 'Site'} · {p.location} ·{' '}
                      {fmtDayTime(p.valid_from)} → {fmtDayTime(p.valid_to)}
                    </Text>
                  </div>
                  {canManage && (p.status === 'draft' || p.status === 'active') && (
                    <div className="flex shrink-0 gap-2">
                      {p.status === 'draft' && (
                        <Button size="sm" onClick={() => void setPermitStatus(p.id, 'active')}>
                          Activate
                        </Button>
                      )}
                      {p.status === 'active' && (
                        <>
                          <Button size="sm" onClick={() => void setPermitStatus(p.id, 'closed')}>
                            Close permit
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => void setPermitStatus(p.id, 'revoked')}
                          >
                            Revoke
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )
      ) : tab === 'talks' ? (
        talks.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck size={28} />}
            title="No toolbox talks logged"
            description="Record daily pre-shift safety briefings with attendee headcount."
          />
        ) : (
          <Card padded={false}>
            <ul className="divide-y divide-line">
              {talks.map((t) => (
                <li key={t.id} className="space-y-1 p-card">
                  <div className="flex flex-wrap items-center gap-2">
                    <Text variant="cardTitle">{t.topic}</Text>
                    <Badge tone="info">{t.attendee_count} attendees</Badge>
                    <Badge tone="neutral">{fmtDayYear(t.talk_date)}</Badge>
                  </div>
                  <Text variant="caption" tone="muted">
                    {projectNames.get(t.project_id) ?? 'Site'} · Conducted by {t.conductor_name}
                    {t.summary ? ` · ${t.summary}` : ''}
                  </Text>
                </li>
              ))}
            </ul>
          </Card>
        )
      ) : incidents.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck size={28} />}
          title="No safety findings or incidents"
          description="Log checklist inspections, near misses, and site incidents here."
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {incidents.map((inc) => (
              <li
                key={inc.id}
                className="flex flex-col justify-between gap-3 p-card sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Text variant="cardTitle">{inc.title}</Text>
                    <Badge tone={SEVERITY_TONE[inc.severity]}>{inc.severity}</Badge>
                    <Badge tone={INCIDENT_TONE[inc.status]}>{inc.status}</Badge>
                  </div>
                  <Text variant="caption" tone="muted">
                    {projectNames.get(inc.project_id) ?? 'Site'} ·{' '}
                    {inc.record_type.replace('_', ' ')} · {inc.location} ·{' '}
                    {fmtDayYear(inc.reported_date)}
                  </Text>
                  {inc.corrective_action && (
                    <Text variant="body" tone="muted">
                      Action: {inc.corrective_action}
                    </Text>
                  )}
                </div>
                {canManage && inc.status !== 'resolved' && (
                  <div className="flex shrink-0 gap-2">
                    {inc.status === 'open' && (
                      <Button
                        size="sm"
                        onClick={() => void setIncidentStatus(inc.id, 'investigating')}
                      >
                        Investigate
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => void setIncidentStatus(inc.id, 'resolved')}
                    >
                      Resolve
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal
        open={permitModal}
        onClose={() => setPermitModal(false)}
        title="Issue work permit"
        footer={
          <>
            <Button onClick={() => setPermitModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !pProject || !pTitle.trim() || !pLocation.trim()}
              onClick={() => void submitPermit()}
            >
              Issue permit
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Project site" required>
            <OptionField
              aria-label="Permit project"
              value={pProject}
              onChange={(e) => setPProject(e.target.value)}
              options={projects.map((p) => ({ value: p.id, label: p.name }))}
            />
          </FormField>
          <FormField label="Permit title" required>
            <Input
              aria-label="Permit title"
              value={pTitle}
              onChange={(e) => setPTitle(e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Permit type" required>
              <Select
                aria-label="Permit type"
                value={pType}
                onChange={(e) => setPType(e.target.value as PermitType)}
                options={PERMIT_TYPES}
              />
            </FormField>
            <FormField label="Location" required>
              <Input
                aria-label="Permit location"
                value={pLocation}
                onChange={(e) => setPLocation(e.target.value)}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Valid from" required>
              <Input
                aria-label="Valid from"
                type="datetime-local"
                value={pFrom}
                onChange={(e) => setPFrom(e.target.value)}
              />
            </FormField>
            <FormField label="Valid to" required>
              <Input
                aria-label="Valid to"
                type="datetime-local"
                value={pTo}
                onChange={(e) => setPTo(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Issuer name">
            <Input
              aria-label="Issuer name"
              value={pIssuer}
              onChange={(e) => setPIssuer(e.target.value)}
            />
          </FormField>
          <FormField label="Safety precautions / remarks">
            <Textarea
              aria-label="Permit remarks"
              value={pRemarks}
              onChange={(e) => setPRemarks(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={talkModal}
        onClose={() => setTalkModal(false)}
        title="Log toolbox talk"
        footer={
          <>
            <Button onClick={() => setTalkModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !tProject || !tTopic.trim() || !tConductor.trim()}
              onClick={() => void submitTalk()}
            >
              Save briefing
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Project site" required>
            <OptionField
              aria-label="Toolbox project"
              value={tProject}
              onChange={(e) => setTProject(e.target.value)}
              options={projects.map((p) => ({ value: p.id, label: p.name }))}
            />
          </FormField>
          <FormField label="Topic" required>
            <Input
              aria-label="Toolbox topic"
              value={tTopic}
              onChange={(e) => setTTopic(e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Date" required>
              <Input
                aria-label="Toolbox date"
                type="date"
                value={tDate}
                onChange={(e) => setTDate(e.target.value)}
              />
            </FormField>
            <FormField label="Conductor" required>
              <Input
                aria-label="Conductor"
                value={tConductor}
                onChange={(e) => setTConductor(e.target.value)}
              />
            </FormField>
            <FormField label="Attendees" required>
              <Input
                aria-label="Attendees"
                type="number"
                min={1}
                value={tAttendees}
                onChange={(e) => setTAttendees(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Summary">
            <Textarea
              aria-label="Toolbox summary"
              value={tSummary}
              onChange={(e) => setTSummary(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={incidentModal}
        onClose={() => setIncidentModal(false)}
        title="Report safety finding"
        footer={
          <>
            <Button onClick={() => setIncidentModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !iProject || !iTitle.trim() || !iLocation.trim()}
              onClick={() => void submitIncident()}
            >
              Submit finding
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Project site" required>
            <OptionField
              aria-label="Finding project"
              value={iProject}
              onChange={(e) => setIProject(e.target.value)}
              options={projects.map((p) => ({ value: p.id, label: p.name }))}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Record type" required>
              <Select
                aria-label="Record type"
                value={iType}
                onChange={(e) => setIType(e.target.value as IncidentType)}
                options={RECORD_TYPES}
              />
            </FormField>
            <FormField label="Severity" required>
              <Select
                aria-label="Severity"
                value={iSeverity}
                onChange={(e) => setISeverity(e.target.value as IncidentSeverity)}
                options={SEVERITIES}
              />
            </FormField>
          </div>
          <FormField label="Title" required>
            <Input
              aria-label="Finding title"
              value={iTitle}
              onChange={(e) => setITitle(e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Location" required>
              <Input
                aria-label="Finding location"
                value={iLocation}
                onChange={(e) => setILocation(e.target.value)}
              />
            </FormField>
            <FormField label="Reported date" required>
              <Input
                aria-label="Reported date"
                type="date"
                value={iDate}
                onChange={(e) => setIDate(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Immediate corrective action">
            <Textarea
              aria-label="Corrective action"
              value={iAction}
              onChange={(e) => setIAction(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>
    </div>
  )
}
