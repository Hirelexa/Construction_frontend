import type { ReactNode } from 'react'
import { Download } from 'lucide-react'
import { Button, Card, EmptyState, MenuItem, Popover } from '@shared/components'
import { cn } from '@shared/utils/cn'
import type { ExportFormat } from './api'

export type Option = { id: string; label: string }

type OptionSelectProps = {
  label: string
  value: string
  options: readonly Option[]
  onChange: (id: string) => void
  className?: string
  disabled?: boolean
}

/** A select whose values are ids (the shared `Select` uses the label as the value). */
export function OptionSelect({
  label,
  value,
  options,
  onChange,
  className,
  disabled,
}: OptionSelectProps) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'h-[38px] w-full rounded-control border border-line-input bg-surface px-[12px] text-input text-foreground-ink outline-none focus:border-brand disabled:opacity-50',
        className,
      )}
    >
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

/** The loading line every Owners panel shows while it waits for the server. */
export function Loading({ children }: { children: ReactNode }) {
  return (
    <Card>
      <p role="status" className="text-body text-foreground-muted">
        {children}
      </p>
    </Card>
  )
}

export function LoadError({ title, message }: { title: string; message: string }) {
  return <EmptyState title={title} description={message} />
}

/** Label and value in a details grid. */
export function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-caption text-foreground-muted">{label}</dt>
      <dd className="break-words text-subheading">{value === '' || value == null ? '—' : value}</dd>
    </div>
  )
}

/** "Export" with a choice of CSV or Excel. The server builds the file from the same filters. */
export function ExportMenu({
  disabled,
  onExport,
}: {
  disabled?: boolean
  onExport: (format: ExportFormat) => void
}) {
  return (
    <Popover
      align="right"
      trigger={({ toggle }) => (
        <Button disabled={disabled} onClick={toggle}>
          <Download size={13} className="mr-2" /> Export
        </Button>
      )}
    >
      {(close) => (
        <>
          <MenuItem onClick={() => (close(), onExport('csv'))}>CSV (.csv)</MenuItem>
          <MenuItem onClick={() => (close(), onExport('xlsx'))}>Excel (.xlsx)</MenuItem>
        </>
      )}
    </Popover>
  )
}
