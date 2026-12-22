import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  DataTable,
  FileDrop,
  FormField,
  Input,
  StatTile,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import {
  IntentKeys,
  isPending,
  monthToRc2,
  planning,
  type ImportPreview,
  type ImportResult,
} from '@shared/api/planning'
import { usePlanningCan } from '@shared/planning'
import { downloadXlsx, readRows } from '../../spreadsheet'
import { untilScanned } from './scanRetry'

type Kind = 'marketing' | 'receivables'
type Spec = {
  title: string
  intro: string
  fields: { id: string; required: boolean }[]
  /** Template rows; the first row is the heading row passed to the writer. */
  template: string[][]
  file: string
  needsMonth: boolean
  next: { to: string; label: string }
}

/** The workbook layouts the server reads (heading text, case-insensitive; or a column letter). */
const SPECS: Record<Kind, Spec> = {
  marketing: {
    title: 'Marketing assumptions and channel budget',
    intro:
      'Assumption rows (assumption, value) then a channel block (channel, share, cpl, paid). Creates one draft marketing projection for the sales plan covering the month below; nothing is spent.',
    fields: [
      { id: 'assumption', required: true },
      { id: 'value', required: true },
      { id: 'channel', required: true },
      { id: 'share', required: true },
      { id: 'cpl', required: true },
      { id: 'paid', required: false },
    ],
    template: [
      ['assumption', 'value', '', ''],
      ['target', '9'],
      ['cycle_days', '30'],
      ['qualification', '1/5'],
      ['visit', '1/2'],
      ['attendance', '1/2'],
      ['negotiation', '1/2'],
      ['closing', '1/5'],
      ['cancellation', '0'],
      [],
      ['channel', 'share', 'cpl', 'paid'],
      ['Google Ads', '60.00', '1200.00', 'yes'],
      ['Instagram', '40.00', '800.00', 'yes'],
    ],
    file: 'marketing-assumptions-template.xlsx',
    needsMonth: true,
    next: { to: '/crm/marketing/projections', label: 'Open marketing projections' },
  },
  receivables: {
    title: 'Collection follow-ups',
    intro:
      'One row per overdue demand: invoice_number and next_on are required. Each accepted row opens a collection follow-up. No payment is created and nothing is sent to the customer.',
    fields: [
      { id: 'invoice_number', required: true },
      { id: 'next_on', required: true },
      { id: 'promise_on', required: false },
      { id: 'owner_email', required: false },
      { id: 'reason', required: false },
      { id: 'amount_due', required: false },
    ],
    template: [
      ['invoice_number', 'next_on', 'promise_on', 'owner_email', 'reason', 'amount_due'],
      ['INV-0001', '2027-01-15', '', '', 'Call the customer', '500000.00'],
    ],
    file: 'collection-followups-template.xlsx',
    needsMonth: false,
    next: { to: '/crm/finance/payments?tab=followups', label: 'Open collection follow-ups' },
  },
}
const thisMonth = () => new Date().toISOString().slice(0, 7)

/** Detect each expected heading anywhere in the sheet; returns the text as written in the file. */
function detectHeadings(
  rows: readonly string[][],
  fields: readonly { id: string }[],
): Record<string, string> {
  const found: Record<string, string> = {}
  for (const f of fields)
    for (const r of rows) {
      const hit = r.find((c) => c.trim().toLowerCase() === f.id)
      if (hit) {
        found[f.id] = hit.trim()
        break
      }
    }
  return found
}

/** Server-side import of a marketing or collection workbook: preview, then confirm into drafts. */
export default function KindImport({ projectId, kind }: { projectId: string; kind: Kind }) {
  const spec = SPECS[kind]
  const can = usePlanningCan(projectId)
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [file, setFile] = useState<File | null>(null)
  const [found, setFound] = useState<Record<string, string> | null>(null)
  const [readError, setReadError] = useState<string | null>(null)
  const [month, setMonth] = useState(thisMonth())
  const [busy, setBusy] = useState(false)
  const [waiting, setWaiting] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const missing = spec.fields.filter((f) => f.required && !found?.[f.id])

  const choose = async (f: File) => {
    setFile(f)
    setPreview(null)
    setResult(null)
    setError(null)
    setReadError(null)
    try {
      if (!/\.xlsx$/i.test(f.name)) throw new Error('Choose an .xlsx file.')
      setFound(detectHeadings(await readRows(f), spec.fields))
    } catch (e) {
      setFound(null)
      setReadError(errorMessage(e))
    }
  }
  const runPreview = async () => {
    if (!file || !found) return
    setBusy(true)
    setError(null)
    try {
      const doc = await planning.upload(
        projectId,
        keys.current.keyFor('upload', { n: file.name, s: file.size, m: file.lastModified }),
        'import_xlsx',
        file,
      )
      const body = {
        document_id: doc.document_id,
        kind,
        first_month: monthToRc2(month),
        columns: spec.fields
          .filter((f) => found[f.id])
          .map((f) => ({ column: found[f.id], field: f.id })),
      }
      setPreview(
        await untilScanned(
          () => planning.previewImport(projectId, keys.current.keyFor('preview', body), body),
          (n) => setWaiting(n),
        ),
      )
    } catch (e) {
      setPreview(null)
      setError(isPending(e) ? 'The server has not confirmed imports yet.' : errorMessage(e))
    } finally {
      setBusy(false)
      setWaiting(0)
    }
  }
  const confirm = async () => {
    if (!preview) return
    setBusy(true)
    setError(null)
    try {
      const body = { preview_id: preview.preview_id, source_digest: preview.source_digest }
      setResult(await planning.confirmImport(projectId, keys.current.keyFor('confirm', body), body))
      toast('Draft created')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-subheading">{spec.title}</h2>
          <Button
            size="sm"
            onClick={() => void downloadXlsx(spec.file, spec.template[0], spec.template.slice(1))}
          >
            <Download size={14} aria-hidden="true" /> Template
          </Button>
        </div>
        <p className="mt-1 max-w-[680px] text-desc text-foreground-muted">{spec.intro}</p>
        <div className="mt-3">
          <FileDrop
            multiple={false}
            accept=".xlsx"
            label="Drop the workbook here or click to choose"
            onFiles={(fs) => fs[0] && void choose(fs[0])}
          />
          {file && <p className="mt-2 text-body">{file.name}</p>}
          {readError && (
            <p role="alert" className="mt-2 text-danger">
              {readError}
            </p>
          )}
        </div>
      </Card>
      {found && (
        <Card>
          <h3 className="text-label font-medium">Headings found</h3>
          <ul className="mt-1 flex flex-wrap gap-2">
            {spec.fields.map((f) => (
              <li key={f.id}>
                <Badge tone={found[f.id] ? 'success' : f.required ? 'danger' : 'neutral'}>
                  {f.id}
                  {found[f.id] ? '' : f.required ? ' — missing' : ' — not in file'}
                </Badge>
              </li>
            ))}
          </ul>
          {spec.needsMonth && (
            <div className="mt-3 max-w-[260px]">
              <FormField label="Month the plan covers" required>
                <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
              </FormField>
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              disabled={
                busy || missing.length > 0 || !can('planning:import') || !can('planning:upload')
              }
              title={can('planning:import') ? undefined : 'Your role cannot import'}
              onClick={runPreview}
            >
              {busy && !preview
                ? waiting
                  ? 'Waiting for the virus scan…'
                  : 'Checking…'
                : 'Preview import'}
            </Button>
            <span className="text-caption text-foreground-muted">
              Nothing is created until you confirm the preview.
            </span>
          </div>
        </Card>
      )}
      {error && (
        <p role="alert" className="text-body text-danger">
          {error}
        </p>
      )}
      {preview && !result && (
        <Card>
          <h3 className="text-subheading">Preview</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <StatTile label="Accepted rows" value={String(preview.accepted_rows)} />
            <StatTile label="Rejected rows" value={String(preview.rejected_rows)} />
          </div>
          {preview.errors.length > 0 && (
            <div className="mt-3">
              <DataTable
                embedded
                rowKey={(e) => `${e.row}-${e.issue.code}-${e.issue.field ?? ''}`}
                rows={preview.errors}
                columns={[
                  { id: 'row', header: 'Row', render: (e) => e.row },
                  { id: 'code', header: 'Code', render: (e) => e.issue.code },
                  { id: 'msg', header: 'Problem', render: (e) => e.issue.message },
                ]}
              />
            </div>
          )}
          <div className="mt-4">
            <Button
              variant="primary"
              disabled={busy || preview.accepted_rows === 0}
              onClick={confirm}
            >
              {busy ? 'Creating…' : 'Create drafts'}
            </Button>
          </div>
        </Card>
      )}
      {result && (
        <Card>
          <h3 className="text-subheading">Done</h3>
          <p className="mt-1 text-body">
            {result.draft_ids.length} draft record{result.draft_ids.length === 1 ? '' : 's'}{' '}
            created.
          </p>
          <Link className="mt-2 inline-block text-brand hover:underline" to={spec.next.to}>
            {spec.next.label}
          </Link>
        </Card>
      )}
    </div>
  )
}
