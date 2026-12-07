import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Award, Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan, useCanAny } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Text,
  Textarea,
  useToast,
  type BadgeTone,
} from '@shared/components'
import type { ProjectDetail } from '@shared/projects/projectsApi'
import {
  createAppraisal,
  listAppraisals,
  updateAppraisal,
  type Appraisal,
  type AppraisalStatus,
} from './hrmsApi'
import OptionField from './OptionField'
import { TeamScopeNote } from './ui'

const APPRAISAL_TONE: Record<AppraisalStatus, BadgeTone> = {
  self_review: 'neutral',
  manager_review: 'warning',
  completed: 'success',
}

/**
 * Appraisals. hrms:view reads every one and hrms:team only their reports' (the server narrows
 * them); writing them needs hrms:performance.
 */
export default function PerformancePage({
  projects,
  projectId,
}: {
  projects: readonly ProjectDetail[]
  projectId: string
}) {
  const canView = useCanAny('hrms:view', 'hrms:team')
  const canWrite = useCan('hrms:performance')
  const toast = useToast()

  const [appraisals, setAppraisals] = useState<Appraisal[]>([])
  const [rev, setRev] = useState(0)
  const [settledRev, setSettledRev] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [modal, setModal] = useState(false)
  const [aProject, setAProject] = useState('')
  const [aCycle, setACycle] = useState('Q4 2026 Review')
  const [aCode, setACode] = useState('')
  const [aEmp, setAEmp] = useState('')
  const [aReviewer, setAReviewer] = useState('')
  const [aGoals, setAGoals] = useState('')
  const [aSelf, setASelf] = useState('4')

  useEffect(() => {
    if (!canView) return
    let cancelled = false
    listAppraisals()
      .then((res) => {
        if (cancelled) return
        setAppraisals(res.items)
        setError(null)
        setSettledRev(rev)
      })
      .catch((err) => {
        if (cancelled) return
        setError(errorMessage(err))
        setSettledRev(rev)
      })
    return () => {
      cancelled = true
    }
  }, [canView, rev])

  const loading = canView && settledRev !== rev
  const reload = () => setRev((n) => n + 1)

  if (!canView) {
    return (
      <EmptyState
        icon={<Award size={28} />}
        title="You do not have access to performance"
        description="Ask an org admin for an HRMS role that includes appraisals."
      />
    )
  }

  const projectNames = new Map(projects.map((p) => [p.id, p.name]))
  const openCount = appraisals.filter((a) => a.status !== 'completed').length

  const submit = async () => {
    setBusy(true)
    try {
      await createAppraisal({
        project_id: aProject || null,
        cycle_name: aCycle,
        employee_code: aCode,
        employee_name: aEmp,
        reviewer_name: aReviewer,
        goals_summary: aGoals || null,
        self_rating: aSelf ? Number(aSelf) : null,
      })
      toast('Appraisal cycle created')
      setModal(false)
      setACode('')
      setAEmp('')
      setAGoals('')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const complete = async (id: string) => {
    try {
      await updateAppraisal(id, { manager_rating: 5, status: 'completed' })
      toast('Appraisal completed')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="HRMS · Performance"
        title="Performance"
        subtitle="Run quarterly or milestone appraisal cycles with self and manager ratings."
        actions={
          <>
            <Link to="/hrms">
              <Button>
                <ArrowLeft size={15} className="mr-1.5" />
                HRMS overview
              </Button>
            </Link>
            {canWrite && (
              <Button
                variant="primary"
                onClick={() => {
                  setAProject(projectId || projects[0]?.id || '')
                  setModal(true)
                }}
              >
                <Plus size={15} className="mr-1.5" />
                New appraisal
              </Button>
            )}
          </>
        }
        kpis={[
          { label: 'Appraisals', value: String(appraisals.length), note: 'All cycles' },
          { label: 'Open appraisals', value: String(openCount), note: 'Reviews in progress' },
        ]}
      />

      <TeamScopeNote />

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
            Loading appraisals…
          </Text>
        </Card>
      ) : appraisals.length === 0 ? (
        <EmptyState
          icon={<Award size={28} />}
          title="No performance appraisals yet"
          description="Start a quarterly or milestone appraisal cycle for site engineers and supervisors."
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {appraisals.map((a) => (
              <li
                key={a.id}
                className="flex flex-col justify-between gap-3 p-card sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Text variant="cardTitle">{a.employee_name}</Text>
                    <Badge tone="neutral">{a.employee_code}</Badge>
                    <Badge tone="info">{a.cycle_name}</Badge>
                    <Badge tone={APPRAISAL_TONE[a.status]}>{a.status.replace('_', ' ')}</Badge>
                  </div>
                  <Text variant="caption" tone="muted">
                    Reviewer: {a.reviewer_name}
                    {a.project_id ? ` · ${projectNames.get(a.project_id) ?? 'Site'}` : ''} · Self:{' '}
                    {a.self_rating ?? '—'}/5 · Manager: {a.manager_rating ?? '—'}/5
                  </Text>
                </div>
                {canWrite && a.status !== 'completed' && (
                  <Button size="sm" onClick={() => void complete(a.id)}>
                    Complete review
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title="New appraisal cycle"
        footer={
          <>
            <Button onClick={() => setModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={
                busy || !aCycle.trim() || !aCode.trim() || !aEmp.trim() || !aReviewer.trim()
              }
              onClick={() => void submit()}
            >
              Create appraisal
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Review cycle" required>
              <Input
                aria-label="Review cycle"
                value={aCycle}
                onChange={(e) => setACycle(e.target.value)}
              />
            </FormField>
            <FormField label="Project site (optional)">
              <OptionField
                aria-label="Appraisal project"
                value={aProject}
                placeholder="Organization-wide"
                onChange={(e) => setAProject(e.target.value)}
                options={projects.map((p) => ({ value: p.id, label: p.name }))}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Employee code" required>
              <Input
                aria-label="Appraisal employee code"
                value={aCode}
                onChange={(e) => setACode(e.target.value)}
              />
            </FormField>
            <FormField label="Employee name" required>
              <Input
                aria-label="Appraisal employee name"
                value={aEmp}
                onChange={(e) => setAEmp(e.target.value)}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Reviewer name" required>
              <Input
                aria-label="Reviewer name"
                value={aReviewer}
                onChange={(e) => setAReviewer(e.target.value)}
              />
            </FormField>
            <FormField label="Self rating (1-5)">
              <Input
                aria-label="Self rating"
                type="number"
                min={1}
                max={5}
                value={aSelf}
                onChange={(e) => setASelf(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Goals summary">
            <Textarea
              aria-label="Goals summary"
              value={aGoals}
              onChange={(e) => setAGoals(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>
    </div>
  )
}
