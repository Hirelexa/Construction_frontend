import { useState, type ReactNode } from 'react'
import { Checkbox, EmptyState, Input } from '@shared/components'
import { useCanAny } from '@shared/auth/useCan'
import { SELECT, useTeamOnly, type Option } from './helpers'

/** An inline problem from the server, shown inside a form. */
export function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
      {children}
    </p>
  )
}

/** What the screen offers follows the role; the server checks every request again. */
export function Gate({
  permission,
  children,
}: {
  /** One permission, or a list of which any one opens the page. */
  permission: string | readonly string[]
  children: ReactNode
}) {
  const allowed = useCanAny(...(typeof permission === 'string' ? [permission] : permission))
  if (allowed) return <>{children}</>
  return (
    <EmptyState
      title="You do not have access to this page"
      description="Your HRMS role does not include this page. Ask an org admin if you need it."
    />
  )
}

/** The "Your team" note for team leads; nothing for everyone else. */
export function TeamScopeNote() {
  if (!useTeamOnly()) return null
  return (
    <p className="rounded-control bg-info-soft px-3 py-2 text-caption text-info">
      Your team: you see only the people who report to you.
    </p>
  )
}

const SEARCH_FROM = 7

/**
 * Any number of records (ids) from a list, such as the projects a person works on. It is a group
 * of checkboxes, so it is not wrapped in a FormField (whose label would claim the first box).
 */
export function MultiIdSelect({
  label,
  value,
  onChange,
  options,
  empty,
  disabled,
}: {
  label: string
  value: readonly string[]
  onChange: (ids: string[]) => void
  options: readonly Option[]
  /** Said when there is nothing to choose from. */
  empty: string
  disabled?: boolean
}) {
  const [q, setQ] = useState('')
  const shown = options.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase()))
  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])

  return (
    <div role="group" aria-label={label} className="flex flex-col gap-[6px]">
      <span className="text-label font-medium text-foreground-body">{label}</span>
      {options.length > SEARCH_FROM && (
        <Input
          placeholder="Search"
          aria-label={`Search ${label.toLowerCase()}`}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      )}
      <div className="thin-scroll flex max-h-[176px] flex-col overflow-y-auto rounded-control border border-line bg-canvas px-3 py-1">
        {options.length === 0 && (
          <span className="py-2 text-caption text-foreground-muted">{empty}</span>
        )}
        {options.length > 0 && shown.length === 0 && (
          <span className="py-2 text-caption text-foreground-muted">No results</span>
        )}
        {shown.map((o) => (
          <Checkbox
            key={o.id}
            label={o.label}
            checked={value.includes(o.id)}
            disabled={disabled}
            onChange={() => toggle(o.id)}
            className="py-[6px]"
          />
        ))}
      </div>
      <span className="text-caption text-foreground-muted">
        {value.length === 0 ? 'None selected' : `${value.length} selected`}
      </span>
    </div>
  )
}

/** A choice among records (ids), with an empty choice. */
export function IdSelect({
  label,
  value,
  onChange,
  options,
  empty,
  disabled,
}: {
  label: string
  value: string
  onChange: (id: string) => void
  options: readonly Option[]
  empty?: string
  disabled?: boolean
}) {
  return (
    <select
      aria-label={label}
      className={SELECT}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  )
}
