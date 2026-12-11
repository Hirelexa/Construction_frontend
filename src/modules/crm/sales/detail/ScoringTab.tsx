import { useState } from 'react'
import { Link } from 'react-router-dom'
import { bandTone } from '@shared/api/scoring'
import { errorMessage } from '@shared/api/client'
import { authedFetch } from '@shared/auth/authedFetch'
import { useCan } from '@shared/auth/useCan'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Button, Card, FormField, Input, Modal, useToast } from '@shared/components'
import { useLiveProjectId } from '../liveLeads'
import type { Lead } from '../types'
import { ScoreReasons } from './ScoreBreakdown'
import { useLeadScore } from './useLeadScore'

type TempState = {
  score: number
  band: string
  history: {
    id: string
    previous_score: number
    new_score: number
    previous_band: string
    new_band: string
    trigger_source: string
    reason: string
    created_at: string
  }[]
}

/** The lead's score, why it is what it is, and how scores are worked out. */
export default function ScoringTab({ lead }: { lead: Lead }) {
  const toast = useToast()
  const projectId = useLiveProjectId()
  const state = useLeadScore(lead)
  const canSeeScoring = useCan('marketing:view')
  const canEdit = useCan('sales:edit')
  const [rev, setRev] = useState(0)
  const [overrideOpen, setOverrideOpen] = useState(false)
  const [overrideScore, setOverrideScore] = useState('')
  const [overrideReason, setOverrideReason] = useState('')
  const [saving, setSaving] = useState(false)

  const temp = useAsync<TempState>(
    `lead-temp:${projectId ?? 'none'}:${lead.id}:${rev}`,
    () =>
      projectId
        ? authedFetch<TempState>(`/projects/${projectId}/leads/${lead.id}/temperature`)
        : Promise.resolve({ score: 0, band: 'Cold', history: [] }),
  )

  // The server's answer is the freshest; the list row's score shows until it arrives.
  const score = state.data?.score ?? lead.score
  const band = state.data?.band ?? lead.scoreBand

  const submitOverride = async () => {
    if (!projectId || !overrideReason.trim()) return
    setSaving(true)
    try {
      await authedFetch(`/projects/${projectId}/leads/${lead.id}/temperature`, {
        method: 'PATCH',
        body: { score: Number(overrideScore || 0), reason: overrideReason.trim() },
      })
      toast('Lead temperature updated')
      setOverrideOpen(false)
      setOverrideReason('')
      setRev((r) => r + 1)
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-heading">Lead score &amp; AI Temperature</h3>
        {canEdit && projectId && (
          <Button
            size="sm"
            onClick={() => {
              setOverrideScore(String(temp.data?.score ?? score ?? 50))
              setOverrideOpen(true)
            }}
          >
            Override temperature
          </Button>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-[minmax(200px,1fr)_2fr]">
        <Card className="flex flex-col gap-2">
          <span className="text-label text-foreground-muted">Score</span>
          {score !== undefined && band ? (
            <div className="flex items-baseline gap-2">
              <span
                aria-label={`Score ${score} of 100`}
                className="text-[32px] leading-none font-semibold tabular-nums text-foreground-ink"
              >
                {score}
              </span>
              <span className="text-caption text-foreground-muted">/ 100</span>
              <Badge tone={bandTone(band)}>{band}</Badge>
            </div>
          ) : (
            <p className="text-body text-foreground-muted">This lead has no score yet.</p>
          )}
        </Card>
        <Card className="flex flex-col gap-2">
          <h4 className="text-subheading">Why</h4>
          {score !== undefined ? (
            <ScoreReasons state={state} />
          ) : (
            <p className="text-caption text-foreground-muted">No breakdown for this lead.</p>
          )}
        </Card>
      </div>
      <Card className="flex flex-col gap-2">
        <h4 className="text-subheading">How the score works</h4>
        <p className="text-body text-foreground-body">
          A lead gets points for what holds for it: its rating, being qualified, its budget, how
          soon it means to buy, a known property type, a site visit done, its status, recent
          activity and email replies. A long silence takes points off. The total stays between 0 and
          100, and Lost and junk leads always score 0.
        </p>
        <p className="text-body text-foreground-body">
          High, Medium and Low start where the project&apos;s scoring sets them. The score follows
          the lead: change it and the score changes too.
          {canSeeScoring && (
            <>
              {' '}
              <Link to="/crm/campaign/scoring" className="text-brand">
                See the points
              </Link>
            </>
          )}
        </p>
      </Card>
      {(temp.data?.history?.length ?? 0) > 0 && (
        <Card className="flex flex-col gap-2">
          <h4 className="text-subheading">Temperature change history</h4>
          <div className="divide-y divide-line text-caption">
            {temp.data!.history.map((h) => (
              <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {h.previous_band} ({h.previous_score}) &rarr;{' '}
                  <strong>
                    {h.new_band} ({h.new_score})
                  </strong>{' '}
                  · {h.reason}
                </span>
                <span className="text-foreground-muted">{h.trigger_source}</span>
              </div>
            ))}
          </div>
        </Card>
      )}
      <Modal
        open={overrideOpen}
        onClose={() => setOverrideOpen(false)}
        title="Override lead temperature"
        footer={
          <>
            <Button onClick={() => setOverrideOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={saving || !overrideReason.trim()}
              onClick={() => void submitOverride()}
            >
              {saving ? 'Saving…' : 'Save override'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Score (0–100)" required>
            <Input
              type="number"
              min={0}
              max={100}
              value={overrideScore}
              onChange={(e) => setOverrideScore(e.target.value)}
            />
          </FormField>
          <FormField label="Reason for override" required>
            <Input
              placeholder="e.g. Confirmed budget and site revisit this weekend"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>
    </div>
  )
}
