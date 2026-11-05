import { useState, type ReactNode } from 'react'
import { Check, Pencil, X } from 'lucide-react'
import { Input } from './Field'

type InlineEditFieldProps = {
  label: string
  value: string
  onSave: (value: string) => void
  display?: ReactNode
  type?: string
}

/** Read-only value with a pencil; editing shows an input with save (✓) and cancel (✕). */
export default function InlineEditField({
  label,
  value,
  onSave,
  display,
  type = 'text',
}: InlineEditFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <div>
      <div className="text-label text-foreground-muted">{label}</div>
      {draft === null ? (
        <div className="flex items-center gap-2 text-body">
          <span className="min-w-0 break-words">{display ?? (value || '—')}</span>
          <button type="button" aria-label={`Edit ${label}`} onClick={() => setDraft(value)}>
            <Pencil size={13} />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1">
          <Input
            aria-label={label}
            type={type}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button
            type="button"
            aria-label={`Save ${label}`}
            onClick={() => {
              onSave(draft)
              setDraft(null)
            }}
          >
            <Check size={16} />
          </button>
          <button type="button" aria-label={`Cancel ${label}`} onClick={() => setDraft(null)}>
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  )
}
