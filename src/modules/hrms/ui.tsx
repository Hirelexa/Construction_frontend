import { type ReactNode } from 'react'
import { EmptyState } from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import { SELECT, type Option } from './helpers'

/** An inline problem from the server, shown inside a form. */
export function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
      {children}
    </p>
  )
}

/** What the screen offers follows the role; the server checks every request again. */
export function Gate({ permission, children }: { permission: string; children: ReactNode }) {
  const allowed = useCan(permission)
  if (allowed) return <>{children}</>
  return (
    <EmptyState
      title="You do not have access to this page"
      description="Ask an administrator to give your role the HRMS permission in Roles & permissions."
    />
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
