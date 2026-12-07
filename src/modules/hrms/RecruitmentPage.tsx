import { useState } from 'react'
import { Pencil, Plus, UserPlus } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SearchField,
  Segmented,
  Text,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { cn } from '@shared/utils/cn'
import { fmtDayYear } from '@shared/utils/format'
import {
  EMPLOYMENT_LABEL,
  loadCandidates,
  loadPositions,
  moveCandidate,
  STAGE_LABEL,
  type Candidate,
  type CandidateStage,
  type Position,
  type PositionStatus,
} from './api'
import { CandidateDrawer, HireDialog, PositionDrawer, RejectDialog } from './RecruitmentDialogs'
import { Gate, IdSelect, Problem } from './ui'
import { STAGE_TONE, useRevision } from './helpers'

export default function RecruitmentPage() {
  return (
    <Gate permission="hrms:view">
      <Recruitment />
    </Gate>
  )
}

const POSITION_TONE = { open: 'success', on_hold: 'warning', closed: 'neutral' } as const
const POSITION_LABEL = { open: 'Open', on_hold: 'On hold', closed: 'Closed' } as const
const STAGES: CandidateStage[] = ['applied', 'screening', 'interview', 'offer', 'hired', 'rejected']
const MOVES: Exclude<CandidateStage, 'hired' | 'rejected'>[] = [
  'applied',
  'screening',
  'interview',
  'offer',
]

function Recruitment() {
  const canRecruit = useCan('hrms:recruit')
  const [revision, bump] = useRevision()
  const [status, setStatus] = useState<PositionStatus | ''>('open')
  const [selectedId, setSelectedId] = useState('')
  const [stage, setStage] = useState<CandidateStage | ''>('')
  const [q, setQ] = useState('')
  const [positionDrawer, setPositionDrawer] = useState<Position | 'new' | null>(null)
  const [candidateDrawer, setCandidateDrawer] = useState<Candidate | 'new' | null>(null)
  const [hiring, setHiring] = useState<Candidate | null>(null)
  const [rejecting, setRejecting] = useState<Candidate | null>(null)

  const positions = useAsync(`hrms:positions:${status}:${revision}`, () => loadPositions(status))
  const list = positions.data ?? []
  const current = list.find((p) => p.id === selectedId) ?? list[0]

  const open = list.filter((p) => p.status === 'open')
  const vacancies = open.reduce((sum, p) => sum + Math.max(p.openings - p.hired, 0), 0)
  const inPipeline = list.reduce((sum, p) => sum + p.in_pipeline, 0)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Workforce & site operations"
        title="Recruitment"
        hideTitle
        subtitle="Positions by department and the candidates moving through hiring."
        kpis={[
          { label: 'Open positions', value: String(open.length) },
          { label: 'Vacancies', value: String(vacancies), note: 'Openings not yet filled' },
          { label: 'In the pipeline', value: String(inPipeline) },
        ]}
        actions={
          canRecruit && (
            <Button variant="primary" onClick={() => setPositionDrawer('new')}>
              <Plus size={15} className="mr-1.5" />
              Open a position
            </Button>
          )
        }
      />

      <Segmented
        label="Positions shown"
        options={[
          { id: 'open', label: 'Open' },
          { id: 'on_hold', label: 'On hold' },
          { id: 'closed', label: 'Closed' },
          { id: '', label: 'All' },
        ]}
        value={status}
        onChange={(next) => {
          setStatus(next)
          setSelectedId('')
        }}
      />
      {positions.error !== undefined && <Problem>{errorMessage(positions.error)}</Problem>}

      {!positions.loading && list.length === 0 && positions.error === undefined ? (
        <EmptyState
          icon={<UserPlus size={28} />}
          title="No positions here"
          description="Open a position to start collecting candidates."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
          <ul aria-label="Positions" className="flex flex-col gap-2">
            {list.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  aria-label={`Position ${p.title}`}
                  aria-current={p.id === current?.id}
                  onClick={() => {
                    setSelectedId(p.id)
                    setStage('')
                  }}
                  className={cn(
                    'w-full cursor-pointer rounded-card border bg-surface p-3 text-left transition-colors hover:border-brand-light',
                    p.id === current?.id ? 'border-brand ring-1 ring-brand/20' : 'border-line',
                  )}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="text-subheading">{p.title}</span>
                    <Badge tone={POSITION_TONE[p.status]}>{POSITION_LABEL[p.status]}</Badge>
                  </span>
                  <span className="mt-1 block text-caption text-foreground-muted">
                    {p.department_name} · {EMPLOYMENT_LABEL[p.employment_type]}
                  </span>
                  <span className="mt-2 block text-caption text-foreground-body">
                    {p.hired} of {p.openings} filled · {p.in_pipeline} in the pipeline
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {current && (
            <PositionPanel
              key={current.id}
              position={current}
              revision={revision}
              stage={stage}
              onStage={setStage}
              q={q}
              onQ={setQ}
              canRecruit={canRecruit}
              onEditPosition={() => setPositionDrawer(current)}
              onAdd={() => setCandidateDrawer('new')}
              onEdit={setCandidateDrawer}
              onHire={setHiring}
              onReject={setRejecting}
              onMoved={bump}
            />
          )}
        </div>
      )}

      {positionDrawer && (
        <PositionDrawer
          key={positionDrawer === 'new' ? 'new' : positionDrawer.id}
          position={positionDrawer === 'new' ? null : positionDrawer}
          onClose={() => setPositionDrawer(null)}
          onDone={bump}
        />
      )}
      {candidateDrawer && current && (
        <CandidateDrawer
          key={candidateDrawer === 'new' ? 'new' : candidateDrawer.id}
          positionId={current.id}
          candidate={candidateDrawer === 'new' ? null : candidateDrawer}
          onClose={() => setCandidateDrawer(null)}
          onDone={bump}
        />
      )}
      {hiring && current && (
        <HireDialog
          candidate={hiring}
          title={current.title}
          onClose={() => setHiring(null)}
          onDone={bump}
        />
      )}
      {rejecting && (
        <RejectDialog candidate={rejecting} onClose={() => setRejecting(null)} onDone={bump} />
      )}
    </div>
  )
}

function PositionPanel({
  position,
  revision,
  stage,
  onStage,
  q,
  onQ,
  canRecruit,
  onEditPosition,
  onAdd,
  onEdit,
  onHire,
  onReject,
  onMoved,
}: {
  position: Position
  revision: number
  stage: CandidateStage | ''
  onStage: (stage: CandidateStage | '') => void
  q: string
  onQ: (q: string) => void
  canRecruit: boolean
  onEditPosition: () => void
  onAdd: () => void
  onEdit: (candidate: Candidate) => void
  onHire: (candidate: Candidate) => void
  onReject: (candidate: Candidate) => void
  onMoved: () => void
}) {
  const toast = useToast()
  const [moving, setMoving] = useState(false)
  const [error, setError] = useState<string>()
  const candidates = useAsync(`hrms:candidates:${position.id}:${stage}:${q}:${revision}`, () =>
    loadCandidates(position.id, stage, q),
  )
  const data = candidates.data

  const move = async (candidate: Candidate, to: Exclude<CandidateStage, 'hired'>) => {
    setMoving(true)
    setError(undefined)
    try {
      await moveCandidate(candidate.id, to)
      toast(`${candidate.full_name} moved to ${STAGE_LABEL[to].toLowerCase()}`)
      onMoved()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setMoving(false)
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Text as="h2" variant="heading">
            {position.title}
          </Text>
          <Text variant="caption" tone="muted">
            {position.department_name}
            {position.projects.length > 0
              ? ` · ${position.projects.map((p) => p.name).join(', ')}`
              : ''}{' '}
            · opened {fmtDayYear(position.opened_on)}
            {position.closed_on ? ` · closed ${fmtDayYear(position.closed_on)}` : ''}
          </Text>
          {position.description && (
            <Text variant="body" tone="body" className="mt-2">
              {position.description}
            </Text>
          )}
        </div>
        {canRecruit && (
          <div className="flex gap-2">
            <Button size="sm" onClick={onEditPosition} aria-label={`Edit ${position.title}`}>
              <Pencil size={14} className="mr-1" />
              Edit
            </Button>
            {position.status !== 'closed' && (
              <Button size="sm" variant="primary" onClick={onAdd}>
                <Plus size={14} className="mr-1" />
                Add candidate
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Stage"
          options={[
            {
              id: '' as const,
              label: `All (${data ? Object.values(data.by_stage).reduce((a, b) => a + b, 0) : 0})`,
            },
            ...STAGES.map((s) => ({
              id: s,
              label: `${STAGE_LABEL[s]} (${data?.by_stage[s] ?? 0})`,
            })),
          ]}
          value={stage}
          onChange={onStage}
        />
        <SearchField
          aria-label="Search candidates"
          placeholder="Search candidates"
          className="w-full sm:w-[240px]"
          value={q}
          onChange={(e) => onQ(e.target.value)}
          onClear={() => onQ('')}
        />
      </div>

      {(error || candidates.error !== undefined) && (
        <Problem>{error ?? errorMessage(candidates.error)}</Problem>
      )}
      {data && data.items.length === 0 ? (
        <EmptyState
          title="No candidates here"
          description={canRecruit ? 'Add a candidate to this position.' : undefined}
        />
      ) : (
        <ul aria-label="Candidates" className="flex flex-col divide-y divide-line">
          {(data?.items ?? []).map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-[200px] flex-1">
                <span className="block text-subheading">{c.full_name}</span>
                <span className="block text-caption text-foreground-muted">
                  {[c.phone, c.email, c.source].filter(Boolean).join(' · ') || 'No contact yet'}
                </span>
                {c.rejected_reason && (
                  <span className="block text-caption text-danger">{c.rejected_reason}</span>
                )}
              </div>
              <Badge tone={STAGE_TONE[c.stage]}>{STAGE_LABEL[c.stage]}</Badge>
              {canRecruit && c.stage !== 'hired' && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-[130px]">
                    <IdSelect
                      label={`Move ${c.full_name}`}
                      value={c.stage === 'rejected' ? '' : c.stage}
                      onChange={(to) => to && void move(c, to as (typeof MOVES)[number])}
                      options={MOVES.map((m) => ({ id: m, label: STAGE_LABEL[m] }))}
                      empty="Move to…"
                      disabled={moving}
                    />
                  </div>
                  {c.stage === 'offer' && (
                    <Button size="sm" variant="primary" onClick={() => onHire(c)}>
                      Hire
                    </Button>
                  )}
                  {c.stage !== 'rejected' && (
                    <Button size="sm" variant="danger" onClick={() => onReject(c)}>
                      Reject
                    </Button>
                  )}
                  <Button size="sm" aria-label={`Edit ${c.full_name}`} onClick={() => onEdit(c)}>
                    <Pencil size={14} />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
