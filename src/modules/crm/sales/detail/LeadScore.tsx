import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { bandTone } from '@shared/api/scoring'
import { Badge } from '@shared/components'
import { cn } from '@shared/utils/cn'
import type { Lead } from '../types'
import { ScoreReasons } from './ScoreBreakdown'
import { useLeadScore } from './useLeadScore'

/** The lead's score in the details panel, its band, and why ("Why" opens the breakdown). */
export default function LeadScore({ lead }: { lead: Lead }) {
  const [open, setOpen] = useState(false)
  const state = useLeadScore(lead, open)
  const known = lead.score !== undefined && lead.scoreBand !== undefined
  return (
    <div>
      <div className="text-label text-foreground-muted">Score</div>
      {known ? (
        <>
          <div className="flex items-center gap-2 text-body">
            <span aria-label={`Score ${lead.score}`} className="font-semibold tabular-nums">
              {lead.score}
            </span>
            <Badge tone={bandTone(lead.scoreBand!)}>{lead.scoreBand}</Badge>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
              className="inline-flex items-center gap-[2px] text-caption text-brand"
            >
              Why
              <ChevronDown
                size={12}
                aria-hidden="true"
                className={cn('transition-transform', open && 'rotate-180')}
              />
            </button>
          </div>
          {open && (
            <div className="mt-2 rounded-control border border-line bg-canvas px-3 py-2">
              <ScoreReasons state={state} />
            </div>
          )}
        </>
      ) : (
        <div className="text-body">—</div>
      )}
    </div>
  )
}
