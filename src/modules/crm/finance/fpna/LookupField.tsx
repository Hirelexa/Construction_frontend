import { PickerField } from '@shared/planning'
import { lookupOptions, type LookupKind } from './lookupApi'
import { useFpna } from './fpnaState'

export function LookupField({
  kind,
  label,
  value,
  onChange,
  required,
  disabled,
  error,
}: {
  kind: LookupKind
  label: string
  value: string
  onChange: (id: string, name?: string) => void
  required?: boolean
  disabled?: boolean
  error?: string
}) {
  const { projectId } = useFpna()
  return (
    <PickerField
      label={label}
      required={required}
      disabled={disabled}
      error={error}
      value={value}
      onChange={(id, o) => onChange(id, o?.label)}
      load={lookupOptions(projectId, kind)}
      placeholder={`Search ${label.toLowerCase()}`}
    />
  )
}

/** Names for the dimension IDs a plan carries (first 100 options of each kind). */
