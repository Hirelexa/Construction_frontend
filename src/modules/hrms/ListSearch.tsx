import { SearchField, Text } from '@shared/components'

const plural = (noun: string) => (noun.endsWith('s') ? `${noun}es` : `${noun}s`)

/** A search box for a list, with how many rows match while a search is on. */
export default function ListSearch({
  label,
  placeholder,
  value,
  onChange,
  matched,
  noun = 'result',
}: {
  label: string
  placeholder: string
  value: string
  onChange: (next: string) => void
  /** How many rows match, or undefined while the answer is loading. */
  matched?: number
  noun?: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SearchField
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClear={() => onChange('')}
        className="sm:w-[360px]!"
      />
      {value.trim() && (
        <Text variant="caption" tone="muted">
          {matched === undefined
            ? 'Searching…'
            : `${matched} ${matched === 1 ? noun : plural(noun)} found`}
        </Text>
      )}
    </div>
  )
}
