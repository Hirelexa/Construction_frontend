import { useState } from 'react'
import { Download } from 'lucide-react'
import { Button, MenuItem, Popover, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { downloadCsv, downloadXlsx } from './spreadsheet'

/** One column of the file: its heading and what to write for each row. */
export type ExportColumn<T> = {
  header: string
  value: (row: T) => string | number | boolean | null | undefined
}

const text = (v: string | number | boolean | null | undefined): string =>
  v === null || v === undefined ? '' : String(v)

const today = (): string => {
  const d = new Date()
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

type Rows<T> = readonly T[] | (() => readonly T[] | Promise<readonly T[]>) | undefined

/**
 * "Export" on a list page: downloads the rows of the list as CSV or Excel. The columns and rows are
 * the page's own, so the file matches the screen (filters, masked fields and all).
 * `rows` is the list itself, or a function that returns it (or a promise of it) when the button is
 * used: a page that shows one server page at a time passes a function that fetches every page of
 * the current filters.
 */
export default function ExportButton<T>({
  filename,
  columns,
  rows,
  disabled,
  className,
}: {
  /** Base name of the file; today's date and the extension are added. */
  filename: string
  columns: readonly ExportColumn<T>[]
  rows: Rows<T>
  disabled?: boolean
  className?: string
}) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const save = async (format: 'csv' | 'xlsx') => {
    setBusy(true)
    try {
      const list = (typeof rows === 'function' ? await rows() : rows) ?? []
      if (list.length === 0) {
        toast('Nothing to export yet')
        return
      }
      const headers = columns.map((c) => c.header)
      const lines = list.map((row) => columns.map((c) => text(c.value(row))))
      const name = `${filename}-${today()}.${format}`
      if (format === 'csv') downloadCsv(name, headers, lines)
      else await downloadXlsx(name, headers, lines)
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Popover
      align="right"
      trigger={({ toggle }) => (
        <Button disabled={disabled || busy} onClick={toggle} className={className}>
          <Download size={14} className="mr-2" /> {busy ? 'Exporting…' : 'Export'}
        </Button>
      )}
    >
      {(close) => (
        <>
          <MenuItem onClick={() => (close(), void save('csv'))}>CSV (.csv)</MenuItem>
          <MenuItem onClick={() => (close(), void save('xlsx'))}>Excel (.xlsx)</MenuItem>
        </>
      )}
    </Popover>
  )
}
