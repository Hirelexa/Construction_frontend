import { useEffect, useId, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '@shared/utils/cn'
import { errorMessage } from '../api/client'

export type PickOption = {
  id: string
  label: string
  hint?: string
  /** Extra facts of the record (a version, a scope) for the form that chose it. */
  meta?: Record<string, string | number>
}

type Props = {
  /** Visible name of the thing being picked ("Customer", "Unit" …); also the accessible name. */
  label: string
  value: string
  /** What to show for the chosen value before its option is known (e.g. an editing draft). */
  valueLabel?: string
  onChange: (id: string, option: PickOption | null) => void
  /** Looks up one option by ID (for a value that arrives from a link or a draft). */
  resolve?: (id: string) => Promise<PickOption | null>
  /** Called with the typed text; an empty query should list the first few options. */
  load: (query: string) => Promise<PickOption[]>
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
  /** Shown when the lookup is refused (403) or missing, so the gap is stated, not hidden. */
  unavailableHint?: string
}

/**
 * Searchable selector for a business record. The person sees names and numbers, never the database
 * ID the form submits. The list is rendered in flow (no overlay), so it is never clipped by a
 * modal or table and works with the keyboard: arrows move, Enter chooses, Escape closes.
 */
export default function EntityPicker({
  label,
  value,
  valueLabel,
  onChange,
  resolve,
  load,
  placeholder = 'Search…',
  disabled,
  invalid,
  unavailableHint,
}: Props) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [options, setOptions] = useState<PickOption[]>([])
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const [chosen, setChosen] = useState<PickOption | null>(null)
  const [active, setActive] = useState(0)
  const listId = useId()
  const latest = useRef(0)
  const loadRef = useRef(load)
  useEffect(() => {
    loadRef.current = load
  })

  useEffect(() => {
    if (!value || chosen?.id === value || valueLabel) return
    let live = true
    const found = resolve
      ? resolve(value)
      : loadRef.current('').then((rows) => rows.find((r) => r.id === value) ?? null)
    found
      .then((o) => {
        if (live && o) setChosen(o)
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [value, chosen, valueLabel, resolve])

  useEffect(() => {
    if (!open) return
    const ticket = ++latest.current
    const timer = setTimeout(() => {
      setState('loading')
      loadRef
        .current(text.trim())
        .then((rows) => {
          if (ticket !== latest.current) return
          setOptions(rows)
          setActive(0)
          setState('idle')
        })
        .catch((e: unknown) => {
          if (ticket !== latest.current) return
          setOptions([])
          setMessage(unavailableHint ?? errorMessage(e))
          setState('error')
        })
    }, 200)
    return () => clearTimeout(timer)
  }, [open, text, unavailableHint])

  const pick = (o: PickOption) => {
    setChosen(o)
    onChange(o.id, o)
    setOpen(false)
    setText('')
  }
  const clear = () => {
    setChosen(null)
    onChange('', null)
    setText('')
    setOpen(true)
  }
  const shown = value
    ? chosen && chosen.id === value
      ? chosen.label
      : (valueLabel ?? 'Selected')
    : null

  if (value && shown && !open)
    return (
      <div
        className={cn(
          'flex h-[38px] items-center justify-between gap-2 rounded-control border bg-surface px-3 text-input text-foreground-ink shadow-xs',
          invalid ? 'border-danger' : 'border-line-input',
        )}
      >
        <span className="min-w-0 truncate" title={shown}>
          {shown}
        </span>
        {!disabled && (
          <button
            type="button"
            aria-label={`Change ${label.toLowerCase()}`}
            onClick={clear}
            className="shrink-0 rounded p-1 text-foreground-muted hover:text-foreground-ink focus-visible:outline-2 focus-visible:outline-brand"
          >
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    )

  return (
    <div className="flex flex-col gap-1">
      <div
        className={cn(
          'flex h-[38px] items-center rounded-control border bg-surface shadow-xs focus-within:border-brand focus-within:ring-3 focus-within:ring-brand/15',
          invalid ? 'border-danger' : 'border-line-input',
          disabled && 'opacity-60',
        )}
      >
        <Search size={15} aria-hidden="true" className="ml-3 shrink-0 text-foreground-muted" />
        <input
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-invalid={invalid || undefined}
          disabled={disabled}
          value={text}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setText(e.target.value)
            setOpen(true)
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((i) => Math.min(i + 1, options.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((i) => Math.max(i - 1, 0))
            } else if (e.key === 'Enter' && open && options[active]) {
              e.preventDefault()
              pick(options[active])
            } else if (e.key === 'Escape') setOpen(false)
          }}
          className="h-full min-w-0 flex-1 bg-transparent px-2 text-input text-foreground-ink outline-none placeholder:text-foreground-off"
        />
      </div>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={`${label} results`}
          className="max-h-48 overflow-auto rounded-control border border-line-input bg-surface shadow-sm"
        >
          {state === 'loading' && (
            <li className="px-3 py-2 text-desc text-foreground-muted" role="status">
              Searching…
            </li>
          )}
          {state === 'error' && (
            <li className="px-3 py-2 text-desc text-danger" role="alert">
              {message}
            </li>
          )}
          {state === 'idle' && options.length === 0 && (
            <li className="px-3 py-2 text-desc text-foreground-muted">
              {text ? 'No match' : 'Nothing to choose from'}
            </li>
          )}
          {options.map((o, i) => (
            <li
              key={o.id}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(o)
              }}
              className={cn(
                'cursor-pointer px-3 py-2 text-body',
                i === active ? 'bg-brand/10 text-foreground-ink' : 'text-foreground-body',
              )}
            >
              <span className="block truncate">{o.label}</span>
              {o.hint && (
                <span className="block truncate text-caption text-foreground-muted">{o.hint}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** A labelled picker. Not a <label>: a label would forward clicks to the clear button. */
export function PickerField({
  required,
  error,
  ...picker
}: Props & { required?: boolean; error?: string }) {
  return (
    <div className="flex flex-col gap-[6px]">
      <span className="text-label font-medium text-foreground-body">
        {picker.label}
        {required && <span className="text-danger"> *</span>}
      </span>
      <EntityPicker {...picker} invalid={picker.invalid || Boolean(error)} />
      {error && (
        <span role="alert" className="text-caption text-danger">
          {error}
        </span>
      )}
    </div>
  )
}
