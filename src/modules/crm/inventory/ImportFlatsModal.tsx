import { useState } from 'react'
import { Button, FormField, Input, Modal, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { importFlats, type ImportReport } from './extension'

type Props = {
  projectId: string
  onClose: () => void
  /** Called after a real import, so the list reloads. */
  onImported: () => void
}

const ACCEPT =
  '.xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/**
 * Import flats from an Excel (.xlsx) or CSV file: either the app's own columns, or the sales
 * team's price sheet (tower, floor, flat no., sizes, facing, basic price and the per-sq-ft
 * premiums, corpus, maintenance, share, mortgaged, status). A check runs first and writes nothing;
 * the import then writes all of it or none of it.
 */
export default function ImportFlatsModal({ projectId, onClose, onImported }: Props) {
  const toast = useToast()
  const [file, setFile] = useState<File | null>(null)
  const [rate, setRate] = useState('')
  const [createMissing, setCreateMissing] = useState(true)
  const [report, setReport] = useState<ImportReport | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rateOk = rate.trim() === '' || /^\d+(\.\d{1,2})?$/.test(rate.trim())

  const run = async (dryRun: boolean) => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const result = await importFlats(projectId, file, {
        dryRun,
        baseRate: rate.trim() || undefined,
        createMissing,
      })
      setReport(result)
      if (!dryRun) {
        toast(`${result.created} flat(s) created, ${result.updated} updated`)
        onImported()
        onClose()
      }
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const checked = report !== null && report.dry_run
  return (
    <Modal
      open
      onClose={onClose}
      title="Import flats"
      subtitle="An Excel or CSV file: the app's columns or your price sheet. Check it first; nothing is written until you import."
      className="max-w-[640px]"
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button disabled={busy || !file || !rateOk} onClick={() => void run(true)}>
            {busy && !checked ? 'Checking…' : 'Check file'}
          </Button>
          <Button
            variant="primary"
            disabled={busy || !checked || !report?.ok}
            onClick={() => void run(false)}
          >
            Import
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label="File (.xlsx or .csv)">
          <input
            type="file"
            aria-label="Inventory file"
            accept={ACCEPT}
            className="text-body"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              setReport(null)
            }}
          />
        </FormField>
        <FormField
          label="Basic price per sq ft (used where the file's column is empty)"
          error={rateOk ? undefined : 'Enter an amount'}
        >
          <Input
            inputMode="decimal"
            placeholder="e.g. 8000"
            value={rate}
            onChange={(e) => {
              setRate(e.target.value)
              setReport(null)
            }}
          />
        </FormField>
        <label className="flex items-center gap-2 text-body text-foreground-ink">
          <input
            type="checkbox"
            className="h-4 w-4 accent-brand"
            checked={createMissing}
            onChange={(e) => {
              setCreateMissing(e.target.checked)
              setReport(null)
            }}
          />
          Create the towers and unit types the project does not have yet
        </label>

        {report && (
          <section aria-label="Import check" className="flex flex-col gap-2 text-body">
            <p className={report.ok ? 'text-success' : 'text-danger'}>
              {report.ok
                ? `Ready: ${report.created} to create, ${report.updated} to update, ${report.unchanged} unchanged.`
                : `${report.errors.length} row(s) need fixing before anything is imported.`}
            </p>
            {(report.notes ?? []).length > 0 && (
              <ul className="list-disc pl-5 text-caption text-foreground-muted">
                {(report.notes ?? []).map((n) => (
                  <li key={n.message}>{n.message}</li>
                ))}
              </ul>
            )}
            {report.errors.length > 0 && (
              <ul className="max-h-[160px] list-disc overflow-y-auto pl-5 text-caption text-danger">
                {report.errors.slice(0, 50).map((e) => (
                  <li key={`${e.row}:${e.message}`}>
                    Row {e.row}: {e.message}
                  </li>
                ))}
              </ul>
            )}
            {report.skipped.length > 0 && (
              <p className="text-caption text-foreground-muted">
                {report.skipped.length} flat(s) are booked or registered and are not changed.
              </p>
            )}
          </section>
        )}
        {error && (
          <p role="alert" className="text-body text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
