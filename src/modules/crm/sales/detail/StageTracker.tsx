import { Check } from 'lucide-react'
import { Badge } from '@shared/components'
import { STAGE_TONE, leadStage } from '../stage'
import type { Lead, Opportunity } from '../types'

/**
 * Checklist of milestones completed by the person on the way to a flat booking.
 * Shows ticked checkboxes for completed steps across both Lead and Opportunity pages.
 */
export default function StageTracker({
  lead,
  opp,
  booked,
}: {
  lead: Lead
  opp?: Opportunity
  booked?: boolean
}) {
  const stage = leadStage(lead)

  if (stage === 'Lost' || stage === 'Junk') {
    return (
      <div className="flex items-center gap-2 text-caption text-foreground-muted">
        Stage <Badge tone={STAGE_TONE[stage]}>{stage}</Badge>
        {lead.lostReason && stage === 'Lost' ? <span>{lead.lostReason}</span> : null}
      </div>
    )
  }

  const isBooked = Boolean(booked || opp?.status === 'Booked' || lead.rating === 'Booked')
  const isNegotiating = Boolean(isBooked || opp?.stage === 'Negotiation')
  const siteVisitDone = Boolean(isBooked || lead.siteVisitCompletedCount > 0)
  const isQualified = Boolean(
    isBooked ||
      opp ||
      lead.qualificationStatus === 'Qualified' ||
      lead.status === 'Interested' ||
      lead.status === 'Converted to Opportunity',
  )
  const isContacted = Boolean(isQualified || lead.status !== 'Not Contacted')

  const steps: Array<{ label: string; done: boolean }> = [
    { label: 'Lead captured', done: true },
    { label: 'Contacted', done: isContacted },
    { label: 'Qualified / Opportunity', done: isQualified },
    { label: 'Site visit done', done: siteVisitDone },
    { label: 'Negotiation', done: isNegotiating },
    { label: 'Booked', done: isBooked },
  ]

  const firstPending = steps.findIndex((s) => !s.done)

  return (
    <ol aria-label={`Stage: ${stage}`} className="flex flex-col gap-1.5">
      {steps.map((step, i) => {
        const current = i === firstPending
        return (
          <li
            key={step.label}
            aria-current={current ? 'step' : undefined}
            className="flex items-center gap-2 text-caption"
          >
            <span
              aria-hidden="true"
              className={
                'flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border ' +
                (step.done
                  ? 'border-success bg-success text-white'
                  : current
                    ? 'border-brand bg-brand/15'
                    : 'border-line bg-canvas')
              }
            >
              {step.done ? <Check size={11} strokeWidth={2.5} /> : null}
            </span>
            <span
              className={
                step.done
                  ? 'font-medium text-foreground-ink'
                  : current
                    ? 'font-medium text-brand'
                    : 'text-foreground-muted'
              }
            >
              {step.label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
