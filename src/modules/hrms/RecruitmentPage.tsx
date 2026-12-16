import { useState } from 'react'
import { Copy, Download, ExternalLink, Globe, Pencil, Plus, Share2, UserPlus } from 'lucide-react'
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
  downloadCandidateFile,
  EMPLOYMENT_LABEL,
  JOB_BOARD_LABEL,
  loadCandidates,
  loadPositions,
  moveCandidate,
  publishPosition,
  STAGE_LABEL,
  type Candidate,
  type CandidateStage,
  type JobBoard,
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

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "1 of 2 hired · 1 seat left · 2 candidates in progress" */
function positionProgress(p: Position) {
  const left = Math.max(p.openings - p.hired, 0)
  return [
    `${p.hired} of ${p.openings} hired`,
    left > 0 ? `${plural(left, 'seat', 'seats')} left` : 'all seats filled',
    `${plural(p.in_pipeline, 'candidate', 'candidates')} in progress`,
  ].join(' · ')
}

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

  // The cards always describe the roles open for hiring, whichever tab filters the list below.
  // On the Open tab this shares the list's request (same key).
  const openPositions = useAsync(`hrms:positions:open:${revision}`, () => loadPositions('open'))
  const open = openPositions.data ?? []
  const seatsLeft = open.reduce((sum, p) => sum + Math.max(p.openings - p.hired, 0), 0)
  const inProgress = open.reduce((sum, p) => sum + p.in_pipeline, 0)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Workforce & site operations"
        title="Recruitment"
        hideTitle
        subtitle="Positions by department and the candidates moving through hiring."
        kpis={[
          { label: 'Open roles', value: String(open.length), info: 'Jobs accepting candidates' },
          {
            label: 'People to hire',
            value: String(seatsLeft),
            info: 'Seats still empty in those roles',
          },
          {
            label: 'Candidates in progress',
            value: String(inProgress),
            info: 'Applied, screening, interview or offer',
          },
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
                    {positionProgress(p)}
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
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState<string>()
  const candidates = useAsync(`hrms:candidates:${position.id}:${stage}:${q}:${revision}`, () =>
    loadCandidates(position.id, stage, q),
  )
  const data = candidates.data
  const applyUrl = position.share_token
    ? `${window.location.origin}/apply/${position.share_token}`
    : ''
  const selectedBoards = (position.job_boards ?? []) as JobBoard[]

  const copyApplyLink = async () => {
    if (!applyUrl) return
    await navigator.clipboard?.writeText(applyUrl)
    toast('Shareable apply link copied')
  }

  const copyJobPost = async () => {
    const sites =
      position.projects.length > 0 ? position.projects.map((p) => p.name).join(', ') : 'Any site'
    const text = [
      `${position.title} (${EMPLOYMENT_LABEL[position.employment_type]})`,
      `Department: ${position.department_name}`,
      `Sites: ${sites}`,
      `Openings: ${position.openings}`,
      position.description ? `\n${position.description}` : '',
      applyUrl ? `\nApply here: ${applyUrl}` : '',
    ]
      .filter(Boolean)
      .join('\n')
    await navigator.clipboard?.writeText(text)
    toast('Formatted job post copied for Indeed / Naukri')
  }

  const queueBoard = async (board: JobBoard) => {
    setPublishing(true)
    setError(undefined)
    try {
      await publishPosition(position.id, [board])
      toast(`${JOB_BOARD_LABEL[board]} queued (configure API key on backend to auto-post)`)
      onMoved()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setPublishing(false)
    }
  }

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
          <div className="flex flex-wrap gap-2">
            {applyUrl && position.status === 'open' && (
              <Button size="sm" onClick={() => void copyApplyLink()}>
                <Share2 size={14} className="mr-1" />
                Copy apply link
              </Button>
            )}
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

      {position.status !== 'closed' && (
        <div className="flex flex-col gap-3 rounded-control border border-line bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-caption">
              <span className="font-medium text-foreground-ink">Public apply link:</span>
              {applyUrl ? (
                <a
                  href={`/apply/${position.share_token}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-brand hover:underline"
                >
                  /apply/{position.share_token}
                  <ExternalLink size={12} />
                </a>
              ) : (
                <span className="text-foreground-muted">Save position to generate link</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-caption">
              <Globe size={13} className="text-foreground-muted" />
              <span className="text-foreground-muted">Job boards:</span>
              {(Object.keys(JOB_BOARD_LABEL) as JobBoard[]).map((board) => {
                const queued = selectedBoards.includes(board)
                return (
                  <button
                    key={board}
                    type="button"
                    disabled={!canRecruit || publishing}
                    onClick={() => void queueBoard(board)}
                    title={
                      queued
                        ? `${JOB_BOARD_LABEL[board]} queued (pending backend API key)`
                        : `Queue for ${JOB_BOARD_LABEL[board]}`
                    }
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors',
                      queued
                        ? 'border-amber-300 bg-amber-50 text-amber-800'
                        : 'border-line bg-surface text-foreground-muted hover:border-brand-light hover:text-foreground-ink',
                    )}
                  >
                    {JOB_BOARD_LABEL[board]}
                    {queued ? ' · API pending' : ' +'}
                  </button>
                )
              })}
            </div>
          </div>
          <Button size="sm" onClick={() => void copyJobPost()}>
            <Copy size={13} className="mr-1" />
            Copy job post
          </Button>
        </div>
      )}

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
                {c.notes && (
                  <span className="mt-1 block text-caption text-foreground-body">{c.notes}</span>
                )}
                {(c.resume_filename ||
                  Object.keys(c.answers ?? {}).length > 0 ||
                  (c.attachment_files?.length ?? 0) > 0) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {c.resume_filename && (
                      <Button
                        size="sm"
                        onClick={() =>
                          void downloadCandidateFile(
                            `/candidates/${c.id}/resume`,
                            c.resume_filename ?? 'resume',
                          )
                        }
                      >
                        <Download size={12} className="mr-1" />
                        Resume ({c.resume_filename})
                      </Button>
                    )}
                    {(c.attachment_files ?? []).map((att) => (
                      <Button
                        key={att.question_id}
                        size="sm"
                        onClick={() =>
                          void downloadCandidateFile(
                            `/candidates/${c.id}/attachments/${encodeURIComponent(att.question_id)}`,
                            att.filename,
                          )
                        }
                      >
                        <Download size={12} className="mr-1" />
                        {att.filename}
                      </Button>
                    ))}
                    {Object.entries(c.answers ?? {}).map(([qid, ans]) => {
                      const qLabel =
                        position.application_questions?.find((q) => q.id === qid)?.label ?? qid
                      const isFile = (c.attachment_files ?? []).some((a) => a.question_id === qid)
                      if (isFile || !ans) return null
                      return (
                        <span
                          key={qid}
                          className="rounded-control border border-line bg-canvas px-2 py-0.5 text-[11px] text-foreground-body"
                        >
                          <strong>{qLabel}:</strong> {ans}
                        </span>
                      )
                    })}
                  </div>
                )}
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
