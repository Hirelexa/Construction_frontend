import { ChevronDown } from 'lucide-react'
import { MultiSelect, Popover } from '@shared/components'
import { useDb } from '../store'

type UserPickerProps = {
  value?: string
  onChange: (userId: string) => void
  placeholder?: string
}

/** Searchable single-user dropdown; shows "Select owner" until hovered/clicked in tables. */
export default function UserPicker({
  value,
  onChange,
  placeholder = 'Select owner',
}: UserPickerProps) {
  const db = useDb()
  const current = db.users.find((u) => u.id === value)
  return (
    <Popover
      className="w-[240px]"
      trigger={({ toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-label={placeholder}
          className="inline-flex items-center gap-1 text-body"
        >
          {current ? current.name : <span className="text-foreground-muted">{placeholder}</span>}
          <ChevronDown size={14} />
        </button>
      )}
    >
      {(close) => (
        <MultiSelect
          single
          searchPlaceholder="Search users"
          options={db.users.map((u) => u.name)}
          value={current ? [current.name] : []}
          onChange={(v) => {
            const u = db.users.find((x) => x.name === v[0])
            if (u) {
              onChange(u.id)
              close()
            }
          }}
        />
      )}
    </Popover>
  )
}
