import { SOURCE_KINDS } from '@shared/api/audiences'
import { Input, SearchField, Select } from '@shared/components'
import type { MemberSort } from './audienceFilters'

const SOURCE_OPTIONS = [
  { id: '', label: 'All channels' },
  ...SOURCE_KINDS.map((k) => ({ id: k.id, label: k.name })),
]

type Props = {
  search: string
  onSearchChange: (next: string) => void
  searchPlaceholder: string
  searchLabel: string
  sourceKind: string
  onSourceKindChange: (next: string) => void
  labelQuery: string
  onLabelQueryChange: (next: string) => void
  sort: MemberSort
  onSortChange: (next: MemberSort) => void
}

/** Shared source-category, label-level search, and sort controls for lists and lead pickers. */
export default function AudienceFilterBar({
  search,
  onSearchChange,
  searchPlaceholder,
  searchLabel,
  sourceKind,
  onSourceKindChange,
  labelQuery,
  onLabelQueryChange,
  sort,
  onSortChange,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchField
        aria-label={searchLabel}
        placeholder={searchPlaceholder}
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        className="min-w-[200px] flex-1"
      />
      <Select
        aria-label="Filter by channel type"
        value={SOURCE_OPTIONS.find((o) => o.id === sourceKind)?.label ?? 'All channels'}
        options={SOURCE_OPTIONS.map((o) => o.label)}
        onChange={(e) =>
          onSourceKindChange(
            SOURCE_OPTIONS.find((o) => o.label === e.target.value)?.id ?? '',
          )
        }
        className="w-[175px]"
      />
      <Input
        aria-label="Filter by label"
        placeholder="Label search (e.g. VIP)"
        value={labelQuery}
        maxLength={40}
        onChange={(e) => onLabelQueryChange(e.target.value)}
        className="h-[38px] w-[180px]"
      />
      <Select
        aria-label="Sort leads"
        value={sort === 'name' ? 'Name A–Z' : sort === 'budget' ? 'Highest budget' : 'Newest first'}
        options={['Newest first', 'Name A–Z', 'Highest budget']}
        onChange={(e) => {
          const val = e.target.value
          onSortChange(val === 'Name A–Z' ? 'name' : val === 'Highest budget' ? 'budget' : 'newest')
        }}
        className="w-[155px]"
      />
    </div>
  )
}
