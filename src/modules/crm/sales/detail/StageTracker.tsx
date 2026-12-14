import { Check } from 'lucide-react'
import { Badge } from '@shared/components'
import { PIPELINE, STAGE_TONE, leadStage } from '../stage'
import type { Lead } from '../types'

/**
 * Where the lead is on the way to a flat booking. The stage follows the lead's status, its site
 * visits and its rating, so it moves on by itself until the booking is made. A lead that was lost
 * or marked junk shows that instead of the steps it did not reach.
 */
export default function StageTracker({ lead }: { lead: Lead }) {
  const rawStage = leadStage(lead)
  const stage =
    rawStage === 'Site Visit' && lead.siteVisitCompletedCount > 0 ? 'Negotiation' : rawStage
  const at = PIPELINE.indexOf(stage as (typeof PIPELINE)[number])

  if (at < 0) {
    return (
      <div className="flex items-center gap-2 text-caption text-foreground-muted">
        Stage <Badge tone={STAGE_TONE[stage]}>{stage}</Badge>
        {lead.lostReason && stage === 'Lost' ? <span>{lead.lostReason}</span> : null}
      </div>
    )
  }

  return (
    <ol aria-label={`Stage: ${stage}`} className="flex flex-col gap-1">
      {PIPELINE.map((step, i) => {
        const done = i < at
        const current = i === at
        return (
          <li
            key={step}
            aria-current={current ? 'step' : undefined}
            className="flex items-center gap-2 text-caption"
          >
            <span
              aria-hidden="true"
              className={
                'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ' +
                (done || (current && step === 'Booked')
                  ? 'border-success bg-success text-white'
                  : current
                    ? 'border-brand bg-brand'
                    : 'border-line')
              }
            >
              {done || (current && step === 'Booked') ? <Check size={10} /> : null}
            </span>
            <span
              className={
                current
                  ? 'font-medium text-foreground-ink'
                  : done
                    ? 'text-foreground-body'
                    : 'text-foreground-muted'
              }
            >
              {step}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
