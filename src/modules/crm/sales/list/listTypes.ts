import type { ReactNode } from 'react'
import type { FilterState } from '../types'

export type FilterDef<T> = {
  id: string
  label: string
  type: 'enum' | 'text' | 'date' | 'number'
  options?: readonly string[]
  /** value(s) of the row for this filter; undefined = row has no value */
  get: (row: T) => string | readonly string[] | undefined
}

export type TabDef<T> = {
  id: string
  label: string
  /** system tabs can be hidden via Manage filters, except locked ones */
  locked?: boolean
  predicate: (row: T) => boolean
  /** filters applied when the tab is the default view (e.g. Opportunities "Open") */
}

export type ColumnDef<T> = {
  id: string
  header: string
  width?: number
  defaultVisible?: boolean
  /** plain text for export */
  text: (row: T) => string
  render: (row: T) => ReactNode
}

export type BulkControl =
  | { kind: 'none' }
  | { kind: 'user' }
  | { kind: 'text'; label: string }
  | { kind: 'enum'; label: string; options: readonly string[]; multi?: boolean }

export type BulkAction = {
  id: string
  label: string
  danger?: boolean
  /** Text of the confirm button of a danger action; defaults to Delete. */
  confirmLabel?: string
  control: BulkControl
  /** apply to the selected ids; returns the toast message (once the server answered, if it asks one) */
  apply: (ids: string[], value: string[]) => string | Promise<string>
}

export type ListState = {
  tab: string
  page: number
  rows: number
  filters: FilterState
}

export type RowId = string
