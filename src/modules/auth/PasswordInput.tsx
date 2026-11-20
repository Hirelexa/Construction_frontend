import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { FormField, Input } from '@shared/components'

/** A labelled password field with a show/hide toggle. */
export default function PasswordInput({
  label,
  value,
  onChange,
  error,
  autoComplete = 'new-password',
  hint,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  autoComplete?: string
  hint?: string
}) {
  const [shown, setShown] = useState(false)
  return (
    <div className="flex flex-col gap-1">
      <FormField label={label} error={error}>
        <span className="relative block">
          <Input
            type={shown ? 'text' : 'password'}
            autoComplete={autoComplete}
            className="pr-[42px]"
            value={value}
            aria-invalid={error ? true : undefined}
            onChange={(e) => onChange(e.target.value)}
          />
          <button
            type="button"
            aria-label={shown ? 'Hide password' : 'Show password'}
            aria-pressed={shown}
            onClick={() => setShown((v) => !v)}
            className="absolute top-0 right-0 flex h-[38px] w-[40px] items-center justify-center rounded-control text-foreground-muted hover:text-foreground-ink"
          >
            {shown ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </span>
      </FormField>
      {hint && <span className="text-caption text-foreground-muted">{hint}</span>}
    </div>
  )
}
