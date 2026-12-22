import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Download } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  DataTable,
  FileDrop,
  FormField,
  Input,
  PageHeader,
  Segmented,
  Select,
  StatTile,
  Tabs,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { downloadBlob } from '@shared/utils/download'
import {
  IntentKeys,
  isPending,
  monthToRc2,
  planning,
  type ExportInput,
  type ImportPreview,
  type ImportResult,
} from '@shared/api/planning'
import {
  NamedSelect,
  PickerField,
  ProjectBoundary,
  bookingOptions,
  displayMoney,
  marketingPlanOptions,
  salesPlanOptions,
  usePlanningCan,
  useSpcfProject,
} from '@shared/planning'
import { listLeadSources } from '@shared/api/leadSources'
import { downloadXlsx, readRows } from '../../spreadsheet'
import { TEMPLATE_ROWS, parseMarketingRows } from '../../../marketing/projections/marketingWorkbook'
import {
  SALES_IMPORT_FIELDS,
  checkSalesRows,
  describeColumns,
  findHeaderRow,
  suggestBindings,
  type ImportField,
} from './importMapping'

const TABS = [
  { id: 'import', label: 'Import' },
  { id: 'export', label: 'Export' },
]
const KINDS = [
  { id: 'sales', label: 'Sales plan' },
  { id: 'marketing', label: 'Marketing assumptions & budget' },
  { id: 'receivables', label: 'Collection projections' },
]
const thisMonth = () => new Date().toISOString().slice(0, 7)

/** Excel in, Excel/PDF out, for the planning screens. Imports only ever create drafts. */
export default function PlanningTransferPage() {
  const project = useSpcfProject()
  const [search, setSearch] = useSearchParams()
  const tab = search.get('tab') ?? 'import'
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Import and export"
        subtitle="Bring a workbook in as a draft you can review, or take a plan, forecast or statement out as Excel or PDF."
      />
      <Tabs
        items={TABS}
        active={tab}
        label="Import or export"
        onChange={(id) => setSearch({ tab: id }, { replace: true })}
      />
      <ProjectBoundary project={project}>
        {(id) =>
          tab === 'export' ? <ExportPanel projectId={id} /> : <ImportPanel projectId={id} />
        }
      </ProjectBoundary>
    </div>
  )
}

function ImportPanel({ projectId }: { projectId: string }) {
  const [kind, setKind] = useState('sales')
  return (
    <div className="flex flex-col gap-4">
      <Segmented
        label="What to import"
        className="no-scroll max-w-full overflow-x-auto"
        options={KINDS}
        value={kind}
        onChange={setKind}
      />
      {kind === 'sales' && <SalesImport projectId={projectId} />}
      {kind === 'marketing' && <MarketingImport projectId={projectId} />}
      {kind === 'receivables' && (
        <Card>
          <h2 className="text-subheading">Collection projections</h2>
          <p className="mt-1 max-w-[640px] text-body text-foreground-body">
            The server does not accept collection workbooks yet. Projected collections come from the
            sales plan and payment rules, and appear in the rolling forecast and collection matrix.
            Backend dependency: <code>previewImport</code> with kind <code>receivables</code>.
          </p>
        </Card>
      )}
    </div>
  )
}

function SalesImport({ projectId }: { projectId: string }) {
  const can = usePlanningCan(projectId)
  const toast = useToast()
  const navigate = useNavigate()
  const keys = useRef(new IntentKeys())
  const [file, setFile] = useState<File | null>(null)
  const [rows, setRows] = useState<string[][] | null>(null)
  const [readError, setReadError] = useState<string | null>(null)
  const [bind, setBind] = useState<Partial<Record<ImportField, string>>>({})
  const [firstMonth, setFirstMonth] = useState(thisMonth())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)

  const headerRow = rows ? findHeaderRow(rows) : -1
  const cols = useMemo(
    () => (rows && headerRow >= 0 ? describeColumns(rows, headerRow) : []),
    [rows, headerRow],
  )
  const local = useMemo(
    () => (rows && headerRow >= 0 ? checkSalesRows(rows, headerRow, cols, bind) : null),
    [rows, headerRow, cols, bind],
  )
  const missing = SALES_IMPORT_FIELDS.filter((f) => f.required && !bind[f.id])

  const choose = async (f: File) => {
    setFile(f)
    setPreview(null)
    setResult(null)
    setError(null)
    setReadError(null)
    try {
      if (!/\.(xlsx|csv)$/i.test(f.name)) throw new Error('Choose an .xlsx file.')
      const r = await readRows(f)
      const at = findHeaderRow(r)
      if (at < 0) throw new Error('No header row was found in the first sheet.')
      setRows(r)
      setBind(suggestBindings(describeColumns(r, at)))
    } catch (e) {
      setRows(null)
      setReadError(errorMessage(e))
    }
  }

  const runPreview = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    setPreview(null)
    try {
      const doc = await planning.upload(
        projectId,
        keys.current.keyFor('upload', { n: file.name, s: file.size, m: file.lastModified }),
        'import_xlsx',
        file,
      )
      const body = {
        document_id: doc.document_id,
        kind: 'sales' as const,
        first_month: monthToRc2(firstMonth),
        columns: SALES_IMPORT_FIELDS.filter((f) => bind[f.id]).map((f) => ({
          column: bind[f.id]!,
          field: f.id,
        })),
      }
      setPreview(
        await planning.previewImport(projectId, keys.current.keyFor('preview', body), body),
      )
    } catch (e) {
      setError(isPending(e) ? 'The server has not confirmed imports yet.' : errorMessage(e))
    } finally {
      setBusy(false)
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
          <h2 className="text-subheading">1 · Choose the workbook</h2>
          <Button
            size="sm"
            onClick={() =>
              void downloadXlsx(
                'sales-plan-template.xlsx',
                ['Month', 'Tower', 'Size', 'Avg Price', 'Units sold'],
                [
                  ['November', 'A', '2450', '7900', '1'],
                  ['', 'B', '2285', '7950', '1'],
                ],
              )
            }
          >
            <Download size={14} aria-hidden="true" /> Template
          </Button>
        </div>
        <div className="mt-3">
          <FileDrop
            multiple={false}
            accept=".xlsx"
            label="Drop the sales workbook here or click to choose"
            hint="First sheet only. Formulas are read as values and never run. Summary rows are skipped."
            onFiles={(fs) => fs[0] && void choose(fs[0])}
          />
          {file && <p className="mt-2 text-body">{file.name}</p>}
          {readError && (
            <p role="alert" className="mt-2 text-body text-danger">
              {readError}
            </p>
          )}
        </div>
      </Card>

      {rows && cols.length > 0 && (
        <Card>
          <h2 className="text-subheading">2 · Map the columns</h2>
          <p className="mt-1 text-desc text-foreground-muted">
            Header found on row {headerRow + 1}. A column with no heading is shown by its letter.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SALES_IMPORT_FIELDS.map((f) => (
              <FormField key={f.id} label={f.label} required={f.required}>
                <NamedSelect
                  label={f.label}
                  placeholder={f.required ? 'Choose a column' : 'Not in the file'}
                  value={bind[f.id] ?? ''}
                  options={cols.map((c) => ({
                    id: c.binding,
                    label: c.heading
                      ? `${c.heading} (${c.letter})`
                      : `Column ${c.letter} (no heading)`,
                  }))}
                  onChange={(v) => {
                    setPreview(null)
                    setBind((b) => ({ ...b, [f.id]: v || undefined }))
                  }}
                />
              </FormField>
            ))}
            <FormField label="Month the first row belongs to" required>
              <Input
                type="month"
                value={firstMonth}
                onChange={(e) => setFirstMonth(e.target.value)}
              />
            </FormField>
          </div>
          {local && (
            <div className="mt-4 flex flex-col gap-2" aria-label="Checks on this computer">
              <p className="text-body">
                {local.rowsRead} sale row{local.rowsRead === 1 ? '' : 's'} read ·{' '}
                {local.issues.length} problem{local.issues.length === 1 ? '' : 's'} ·{' '}
                {local.duplicates.length} duplicate{local.duplicates.length === 1 ? '' : 's'}
              </p>
              {local.duplicates.map((d) => (
                <p key={d.row} role="alert" className="text-body text-warning">
                  Row {d.row} repeats row {d.first} ({d.key}).
                </p>
              ))}
              {local.issues.slice(0, 20).map((i) => (
                <p key={`${i.row}-${i.field}`} role="alert" className="text-body text-danger">
                  Row {i.row}: {i.message}
                </p>
              ))}
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              disabled={
                busy || missing.length > 0 || !can('planning:import') || !can('planning:upload')
              }
              title={
                can('planning:import')
                  ? missing.length
                    ? `Map: ${missing.map((m) => m.label).join(', ')}`
                    : undefined
                  : 'Your role cannot import'
              }
              onClick={runPreview}
            >
              {busy && !preview ? 'Checking…' : 'Preview import'}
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
          <h2 className="text-subheading">3 · Review the preview</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <StatTile label="Accepted rows" value={String(preview.accepted_rows)} />
            <StatTile label="Rejected rows" value={String(preview.rejected_rows)} />
            <StatTile
              label="Units"
              value={preview.totals ? String(preview.totals.units ?? '—') : '—'}
            />
            <StatTile
              label="Plan value"
              value={preview.totals ? displayMoney(preview.totals.sales_value, undefined) : '—'}
            />
          </div>
          {preview.errors.length > 0 && (
            <div className="mt-3">
              <h3 className="text-label font-medium">Rows with problems</h3>
              <DataTable
                embedded
                rowKey={(e) => `${e.row}-${e.issue.code}-${e.issue.field ?? ''}`}
                rows={preview.errors}
                columns={[
                  { id: 'row', header: 'Row', render: (e) => e.row },
                  { id: 'field', header: 'Field', render: (e) => e.issue.field ?? '—' },
                  {
                    id: 'sev',
                    header: 'Severity',
                    render: (e) => (
                      <Badge tone={e.issue.severity === 'blocking' ? 'danger' : 'warning'}>
                        {e.issue.severity}
                      </Badge>
                    ),
                  },
                  { id: 'msg', header: 'Problem', render: (e) => e.issue.message },
                ]}
              />
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              disabled={busy || preview.accepted_rows === 0}
              onClick={confirm}
            >
              {busy ? 'Creating…' : 'Create draft plan'}
            </Button>
            <span className="text-caption text-foreground-muted">
              Creates a draft only. It does not approve or publish targets.
            </span>
          </div>
        </Card>
      )}

      {result && (
        <Card>
          <h2 className="text-subheading">Draft created</h2>
          <p className="mt-1 text-body">
            {result.draft_ids.length} draft plan{result.draft_ids.length === 1 ? '' : 's'} created.
            {result.issues.length > 0 && ` ${result.issues.length} note(s) to review.`}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {result.draft_ids.map((id, i) => (
              <Button
                key={id}
                variant="primary"
                onClick={() => navigate(`/crm/sales/planning/${id}`)}
              >
                Open draft {result.draft_ids.length > 1 ? i + 1 : ''}
              </Button>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}

function MarketingImport({ projectId }: { projectId: string }) {
  const navigate = useNavigate()
  const [readError, setReadError] = useState<string | null>(null)
  const [parsed, setParsed] = useState<ReturnType<typeof parseMarketingRows> | null>(null)
  const [fileName, setFileName] = useState('')
  const [planId, setPlanId] = useState('')
  const choose = async (f: File) => {
    setFileName(f.name)
    setReadError(null)
    try {
      const [rows, sources] = await Promise.all([readRows(f), listLeadSources()])
      setParsed(
        parseMarketingRows(
          rows,
          sources.filter((s) => s.isActive),
        ),
      )
    } catch (e) {
      setParsed(null)
      setReadError(errorMessage(e))
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-subheading">Marketing assumptions and channel budget</h2>
          <Button
            size="sm"
            onClick={() =>
              void downloadXlsx(
                'marketing-assumptions-template.xlsx',
                TEMPLATE_ROWS[0],
                TEMPLATE_ROWS.slice(1),
              )
            }
          >
            <Download size={14} aria-hidden="true" /> Template
          </Button>
        </div>
        <p className="mt-1 max-w-[680px] text-desc text-foreground-muted">
          The server does not import marketing workbooks yet, so this reads the file here and fills
          the projection editor. You review and save it as a normal draft. Backend dependency:{' '}
          <code>previewImport</code> with kind <code>marketing</code>.
        </p>
        <div className="mt-3">
          <FileDrop
            multiple={false}
            accept=".xlsx"
            label="Drop the marketing workbook here or click to choose"
            onFiles={(fs) => fs[0] && void choose(fs[0])}
          />
          {fileName && <p className="mt-2 text-body">{fileName}</p>}
          {readError && (
            <p role="alert" className="mt-2 text-danger">
              {readError}
            </p>
          )}
        </div>
      </Card>
      {parsed && (
        <Card>
          <h2 className="text-subheading">Review</h2>
          <p className="mt-1 text-body">
            {parsed.rowsRead} row{parsed.rowsRead === 1 ? '' : 's'} read · {parsed.issues.length}{' '}
            problem{parsed.issues.length === 1 ? '' : 's'} · {parsed.duplicates.length} duplicate
            channel{parsed.duplicates.length === 1 ? '' : 's'}
          </p>
          {parsed.issues.map((i) => (
            <p key={`${i.row}-${i.message}`} role="alert" className="text-body text-danger">
              Row {i.row}: {i.message}
            </p>
          ))}
          {parsed.duplicates.map((d) => (
            <p key={d.row} role="alert" className="text-body text-warning">
              Row {d.row}: {d.name} is listed twice; the first is used.
            </p>
          ))}
          <div className="mt-3 max-w-[420px]">
            <PickerField
              label="Sales plan this supports"
              required
              value={planId}
              onChange={setPlanId}
              load={salesPlanOptions(projectId)}
            />
          </div>
          <div className="mt-4">
            <Button
              variant="primary"
              disabled={parsed.issues.length > 0 || !planId}
              onClick={() =>
                navigate('/crm/marketing/projections', {
                  state: { imported: { ...parsed.patch, sales_plan_id: planId } },
                })
              }
            >
              Load into the projection editor
            </Button>
          </div>
        </Card>
      )}
    </div>
  )
}

const EXPORT_KINDS: {
  id: ExportInput['kind']
  label: string
  source: 'sales_plan' | 'marketing_plan' | 'forecast' | 'booking' | 'none'
  permission: string
  formats: ExportInput['format'][]
}[] = [
  {
    id: 'sales',
    label: 'Sales plan',
    source: 'sales_plan',
    permission: 'sales_planning:view',
    formats: ['xlsx', 'pdf'],
  },
  {
    id: 'variance',
    label: 'Plan variance',
    source: 'sales_plan',
    permission: 'sales_planning:view',
    formats: ['xlsx', 'pdf'],
  },
  {
    id: 'marketing',
    label: 'Marketing projection',
    source: 'marketing_plan',
    permission: 'marketing_planning:view',
    formats: ['xlsx', 'pdf'],
  },
  {
    id: 'cashflow',
    label: 'Cash flow forecast',
    source: 'forecast',
    permission: 'forecast:view',
    formats: ['xlsx', 'pdf'],
  },
  {
    id: 'collections',
    label: 'Collection projection',
    source: 'forecast',
    permission: 'collections:view',
    formats: ['xlsx', 'pdf'],
  },
  {
    id: 'statement',
    label: 'Customer statement',
    source: 'booking',
    permission: 'finance:view',
    formats: ['xlsx', 'pdf'],
  },
  {
    id: 'ageing',
    label: 'Receivables ageing',
    source: 'none',
    permission: 'collections:view',
    formats: ['xlsx', 'pdf'],
  },
]

function ExportPanel({ projectId }: { projectId: string }) {
  const can = usePlanningCan(projectId)
  const toast = useToast()
  const [search] = useSearchParams()
  const keys = useRef(new IntentKeys())
  const [kind, setKind] = useState<ExportInput['kind']>(
    (EXPORT_KINDS.find((k) => k.id === search.get('kind'))?.id ?? 'sales') as ExportInput['kind'],
  )
  const def = EXPORT_KINDS.find((k) => k.id === kind)!
  const [source, setSource] = useState(search.get('source') ?? '')
  const [format, setFormat] = useState<ExportInput['format']>('xlsx')
  const [from, setFrom] = useState(search.get('from') ?? `${thisMonth()}-01`)
  const [to, setTo] = useState(search.get('to') ?? `${new Date().getFullYear() + 1}-01-01`)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const needsSource = def.source !== 'none'
  const problems = [
    needsSource && !source && 'Choose what to export.',
    to <= from && 'The end date must be after the start date.',
  ].filter(Boolean) as string[]
  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      const body: ExportInput = {
        kind,
        source_id: source || projectId,
        format,
        date_from: from,
        date_to: to,
      }
      const doc = await planning.createExport(projectId, keys.current.keyFor('export', body), body)
      const blob = await planning.download(projectId, doc.document_id)
      downloadBlob(doc.file_name, blob)
      keys.current.settle('export')
      toast('Export ready')
    } catch (e) {
      setError(isPending(e) ? 'The server has not confirmed exports yet.' : errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card>
      <h2 className="text-subheading">Export</h2>
      <p className="mt-1 text-desc text-foreground-muted">
        Exports show only what your role may see. A blank figure means unknown, not zero.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <FormField label="What to export">
          <Select
            options={EXPORT_KINDS.filter((k) => can(k.permission)).map((k) => k.label)}
            value={def.label}
            onChange={(e) => {
              const k = EXPORT_KINDS.find((x) => x.label === e.target.value)
              if (k) {
                setKind(k.id)
                setSource('')
              }
            }}
          />
        </FormField>
        <FormField label="Format">
          <Select
            options={def.formats}
            value={format}
            onChange={(e) => setFormat(e.target.value as ExportInput['format'])}
          />
        </FormField>
        {def.source === 'sales_plan' && (
          <PickerField
            label="Sales plan"
            required
            value={source}
            onChange={setSource}
            load={salesPlanOptions(projectId)}
          />
        )}
        {def.source === 'booking' && (
          <PickerField
            label="Booking"
            required
            value={source}
            onChange={setSource}
            load={bookingOptions(projectId)}
          />
        )}
        {def.source === 'marketing_plan' && (
          <PickerField
            label="Marketing projection"
            required
            value={source}
            onChange={setSource}
            load={marketingPlanOptions(projectId)}
          />
        )}
        {def.source === 'forecast' && (
          <div className="flex flex-col gap-[6px]">
            <span className="text-label font-medium text-foreground-body">Forecast</span>
            <p className="text-body">
              {source ? (
                'The forecast you opened'
              ) : (
                <>
                  Open the{' '}
                  <Link className="text-brand hover:underline" to="/crm/finance/forecast">
                    rolling forecast
                  </Link>{' '}
                  and choose Export, so the exact calculation is exported.
                </>
              )}
            </p>
          </div>
        )}
        <FormField label="From">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </FormField>
        <FormField label="To (exclusive)">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </FormField>
      </div>
      {problems.length > 0 && (
        <ul className="mt-3 list-disc pl-5 text-caption text-foreground-muted">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-3 text-body text-danger">
          {error}
        </p>
      )}
      <div className="mt-4">
        <Button
          variant="primary"
          disabled={busy || problems.length > 0 || !can('planning:export')}
          title={can('planning:export') ? undefined : 'Your role cannot export'}
          onClick={run}
        >
          {busy ? 'Preparing…' : `Export ${format.toUpperCase()}`}
        </Button>
      </div>
    </Card>
  )
}
