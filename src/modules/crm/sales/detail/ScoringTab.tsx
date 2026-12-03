import { Link } from 'react-router-dom'
import { bandTone } from '@shared/api/scoring'
import { useCan } from '@shared/auth/useCan'
import { Badge, Card } from '@shared/components'
import type { Lead } from '../types'
import { ScoreReasons } from './ScoreBreakdown'
import { useLeadScore } from './useLeadScore'

/** The lead's score, why it is what it is, and how scores are worked out. */
export default function ScoringTab({ lead }: { lead: Lead }) {
  const state = useLeadScore(lead)
  const canSeeScoring = useCan('marketing:view')
  // The server's answer is the freshest; the list row's score shows until it arrives.
  const score = state.data?.score ?? lead.score
  const band = state.data?.band ?? lead.scoreBand

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-heading">Lead score</h3>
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
    </div>
  )
}
