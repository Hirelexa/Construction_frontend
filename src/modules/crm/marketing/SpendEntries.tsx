import { useState } from 'react'
import { Paperclip } from 'lucide-react'
import { cn } from '@shared/utils/cn'
import { fmtDay, inr } from '@shared/utils/format'
import type { SpendItem } from './api'
import SpendFilesDialog from './SpendFilesDialog'

const ORIGIN_LABEL = { manual: 'Manual', invoice: 'Invoice', synced: 'Synced' } as const

type Props = {
  /** Needed to open an entry's invoices and receipts. Without it the count is only shown. */
  projectId?: string
  rows: SpendItem[]
  loading: boolean
  /** Whether the person may void an entry (the Record spend permission). */
  canVoid: boolean
  onVoid: (entry: SpendItem) => void
  /** Show the channel's name on each entry. Off on a channel's own page, where it is the same. */
  showSource?: boolean
}

/** The spend entries of the log, newest first: who spent what, when, and whether it was voided. */
export default function SpendEntries({
  projectId,
  rows,
  loading,
  canVoid,
  onVoid,
  showSource = true,
}: Props) {
  const [viewing, setViewing] = useState<SpendItem | null>(null)
  return (
    <>
      <ul className={cn('mt-3 flex flex-col gap-3', loading && 'opacity-60')} aria-busy={loading}>
        {rows.map((s) => (
          <li key={s.id} className={cn('flex items-start gap-3', s.voided && 'opacity-60')}>
            <span
              className={cn(
                'mt-[6px] h-[8px] w-[8px] shrink-0 rounded-full',
                s.voided ? 'bg-line-input' : 'bg-peach',
              )}
            />
            <div className="min-w-0 flex-1">
              <div className="text-subheading">
                {showSource ? s.source : (s.campaign ?? 'No campaign')}
              </div>
              <div className="truncate text-caption text-foreground-muted">
                {showSource
                  ? `${fmtDay(s.date)} · ${s.campaign ?? 'No campaign'}`
                  : `${fmtDay(s.date)} · ${s.by}`}
              </div>
              {!showSource && s.note && (
                <div className="truncate text-caption text-foreground-muted">{s.note}</div>
              )}
              {s.voided && (
                <div className="text-caption text-foreground-muted">Voided: {s.voidReason}</div>
              )}
            </div>
            <div className="text-right">
              <div className={cn('text-subheading font-semibold', s.voided && 'line-through')}>
                {inr(s.amount)}
              </div>
              <div className="mt-0.5 flex items-center justify-end gap-1.5 text-caption text-foreground-muted">
                {s.files > 0 ? (
                  projectId ? (
                    <button
                      type="button"
                      aria-label={`View ${s.files} attached ${s.files === 1 ? 'file' : 'files'}`}
                      title="View the invoice or receipt"
                      className="inline-flex items-center gap-1 rounded bg-pale px-1.5 py-0.5 text-[11px] font-medium text-brand"
                      onClick={() => setViewing(s)}
                    >
                      <Paperclip size={11} aria-hidden="true" />
                      Receipt ({s.files})
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded bg-pale px-1.5 py-0.5 text-[11px] font-medium text-brand">
                      <Paperclip size={11} aria-label={`${s.files} files`} />
                      Receipt ({s.files})
                    </span>
                  )
                ) : (
                  <span className="text-[11px] text-foreground-muted">No receipt</span>
                )}
                <span>·</span>
                <span>{s.voided ? 'Voided' : ORIGIN_LABEL[s.origin]}</span>
              </div>
              {canVoid && !s.voided && (
                <button type="button" className="text-caption text-brand" onClick={() => onVoid(s)}>
                  Void
                </button>
              )}
            </div>
          </li>
        ))}
        {rows.length === 0 && !loading && (
          <li className="text-body text-foreground-muted">No spend in this range.</li>
        )}
      </ul>
      {viewing && projectId && (
        <SpendFilesDialog projectId={projectId} entry={viewing} onClose={() => setViewing(null)} />
      )}
    </>
  )
}
