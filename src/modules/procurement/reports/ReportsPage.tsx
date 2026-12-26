import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { rc5 } from '@shared/api/planning'
import { Button, Card, DataTable, EmptyState, FormField, Input, Tabs, type Column } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import {
  Boundary,
  docPath,
  ExportButton,
  KIND_LABEL,
  LoadMore,
  OptionSelect,
  reviews,
  stamp,
  today,
  useAccess,
  useHere,
  useListFilters,
  useOptionLabel,
  useP5Pages,
  Workspace,
} from '../core'
import { DocPicker } from './DocPicker'

type ReportKind = rc5.Rc5Report['kind']
type Format = rc5.Rc5Report['format']
type Audit = rc5.Rc5Audit

const REPORTS: { id: ReportKind; label: string }[] = [
  { id: 'orders', label: 'Purchase orders' },
  { id: 'receipts', label: 'Receipts' },
  { id: 'stock', label: 'Stock' },
  { id: 'invoices', label: 'Supplier invoices' },
  { id: 'ageing', label: 'AP ageing' },
  { id: 'statement', label: 'Supplier statement' },
  { id: 'retention', label: 'Retention' },
  { id: 'withholding', label: 'Withholding' },
  { id: 'payments', label: 'Payments' },
  { id: 'exceptions', label: 'Exceptions' },
  { id: 'audit', label: 'Audit history' },
  { id: 'commitments', label: 'Commitments and forecast bridge' },
  { id: 'supplier_performance', label: 'Supplier performance' },
  { id: 'order_pdf', label: 'Purchase order document (PDF)' },
  { id: 'rfq_pdf', label: 'RFQ document (PDF)' },
]
/** The printable documents and the family each one is generated from. */
const PDF_SUBJECT: Partial<Record<ReportKind, 'order' | 'rfq'>> = { order_pdf: 'order', rfq_pdf: 'rfq' }
const FORMAT_WORD: Record<Format, string> = { csv: 'CSV', xlsx: 'Excel (XLSX)', pdf: 'PDF' }

/**
 * P30 Reports and audit. Reports: one export request (rc5RequestExport) followed by its task (rc5GetExport) through the core
 * export controls, which poll within bounds and download only the task's document through the authenticated file client.
 * Audit: rc5ListAudit with the server's masked changes, never unmasked. `?tab=audit` with `?start=`, `?end=`,
 * `?subject=<id>` and `?actor=<id>` opens the audit already filtered.
 */
export function ReportsPage() {
  const { can } = useAccess()
  const f = useListFilters()
  const canExport = can('procurement_report:export')
  const canAudit = can('procurement_audit:view')
  const tabs = [
    ...(canExport ? [{ id: 'reports', label: 'Reports' }] : []),
    ...(canAudit ? [{ id: 'audit', label: 'Audit history' }] : []),
  ]
  const wanted = f.get('tab') || 'reports'
  const tab = tabs.some((t) => t.id === wanted) ? wanted : (tabs[0]?.id ?? '')
  return (
    <Workspace id="P30">
      {tabs.length === 0 ? (
        <EmptyState title="Nothing to show" description="Your role includes neither report exports nor audit history." />
      ) : (
        <>
          {tabs.length > 1 && (
            <Tabs label="Reports and audit" variant="line" items={tabs} active={tab} onChange={(t) => f.set('tab', t === 'reports' ? '' : t)} />
          )}
          {tab === 'reports' ? <ReportForm /> : <AuditLog />}
        </>
      )}
    </Workspace>
  )
}

function ReportForm() {
  const { projectId, ctx } = useAccess()
  const end0 = today(ctx?.timezone)
  const [kind, setKind] = useState<ReportKind>('orders')
  const [start, setStart] = useState(`${end0.slice(0, 4)}-01-01`)
  const [end, setEnd] = useState(end0)
  const [vendor, setVendor] = useState('')
  const [subject, setSubject] = useState<rc5.Rc5Ref | null>(null)
  const [format, setFormat] = useState<Format>('csv')
  const pdfOf = PDF_SUBJECT[kind]
  const formats: Format[] = pdfOf ? ['pdf'] : ['csv', 'xlsx']
  const fmt = formats.includes(format) ? format : formats[0]
  const badRange = start > end
  const needsSubject = Boolean(pdfOf) && !subject
  const report: rc5.Rc5Report = {
    kind,
    start,
    end,
    format: fmt,
    ...(vendor ? { vendor_id: vendor } : {}),
    ...(pdfOf && subject ? { subject } : {}),
  }
  return (
    <Card>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <FormField label="Report" required>
          <NamedSelect
            options={REPORTS}
            value={kind}
            onChange={(k) => {
              setKind(k as ReportKind)
              setSubject(null)
            }}
          />
        </FormField>
        <FormField label="From" required error={badRange ? 'The start must not be after the end.' : undefined}>
          <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </FormField>
        <FormField label="To" required>
          <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
        </FormField>
        <FormField label="Supplier">
          <OptionSelect kind="vendor" value={vendor} onChange={setVendor} placeholder="Every supplier" />
        </FormField>
        <FormField label="Format" required>
          <NamedSelect options={formats.map((x) => ({ id: x, label: FORMAT_WORD[x] }))} value={fmt} onChange={(v) => setFormat(v as Format)} />
        </FormField>
      </div>
      {pdfOf && (
        <div className="mt-3">
          <DocPicker
            key={pdfOf}
            label={pdfOf === 'order' ? 'Purchase order' : 'Request for quotation'}
            kinds={[pdfOf]}
            required
            value={subject}
            onChange={setSubject}
            error={needsSubject ? 'Choose the document to print.' : undefined}
          />
        </div>
      )}
      <div role="note" className="mt-4 flex flex-col gap-1 rounded-control bg-info-soft px-3 py-2 text-caption">
        <p>
          The file is prepared for your access as it is now, and its scope (departments) is recorded with it. Access is checked
          again when it is generated and when you download it.
        </p>
        <p>
          Saved procurement and AP reports restricted to some departments cannot be downloaded unless a separately approved
          policy covers that report; without one the download is refused even after it is prepared. Older files whose scope was
          not recorded stay restricted.
        </p>
        {ctx?.department_scope === 'limited' && (
          <p>Your departments: {ctx.departments.map((d) => d.label).join(', ') || 'none listed'}.</p>
        )}
        {ctx?.department_scope === 'none' && <p>You are not assigned to a department here, so financial reports will hold no figures.</p>}
      </div>
      <div className="mt-3">
        <ExportButton
          report={report}
          label={`Prepare ${REPORTS.find((r) => r.id === kind)?.label.toLowerCase() ?? 'report'}`}
          scopeKey={`${projectId}:report:${JSON.stringify(report)}`}
          disabled={badRange || needsSubject}
        />
      </div>
    </Card>
  )
}

function AuditLog() {
  const { projectId, ctx } = useAccess()
  const f = useListFilters()
  const here = useHere()
  const user = useOptionLabel('user')
  const end = f.get('end') || today(ctx?.timezone)
  const start = f.get('start') || `${end.slice(0, 7)}-01`
  const subjectId = f.get('subject')
  const actor = f.get('actor')
  const [picked, setPicked] = useState<rc5.Rc5Ref | null>(null)
  const badRange = start > end
  const pages = useP5Pages(
    `auditlog:${projectId}:${start}:${end}:${subjectId}:${actor}`,
    (cursor) =>
      reviews.audit(projectId, { start, end, subject_id: subjectId || undefined, actor_id: actor || undefined, cursor, limit: 50 }),
    !badRange,
  )
  const changes = (a: Audit) =>
    a.changes.length ? a.changes.map((c) => `${c.field}: ${c.before ?? '—'} → ${c.after ?? '—'}`).join('; ') : '—'
  const subjectLink = (a: Audit) => (
    <Link className="text-brand hover:underline" to={docPath(a.subject.kind, a.subject.id, here)}>
      {KIND_LABEL[a.subject.kind]} v{a.subject.version}
    </Link>
  )
  const cols: Column<Audit>[] = [
    { id: 't', header: 'When', render: (a) => stamp(a.at) },
    { id: 's', header: 'Subject', render: subjectLink },
    { id: 'a', header: 'Action', render: (a) => a.action.replace(/_/g, ' ') },
    { id: 'u', header: 'By', render: (a) => user(a.actor_id) },
    { id: 'r', header: 'Reason', render: (a) => a.reason },
    { id: 'c', header: 'Changes (masked)', render: changes },
    { id: 'q', header: 'Request ID', render: (a) => <span className="break-all font-mono text-caption">{a.request_id}</span> },
  ]
  return (
    <Card padded={false}>
      <div className="grid gap-3 border-b border-line px-4 py-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label="From" required error={badRange ? 'The start must not be after the end.' : undefined}>
          <Input type="date" value={start} onChange={(e) => f.set('start', e.target.value)} />
        </FormField>
        <FormField label="To" required>
          <Input type="date" value={end} onChange={(e) => f.set('end', e.target.value)} />
        </FormField>
        <FormField label="Actor">
          <OptionSelect kind="user" value={actor} onChange={(v) => f.set('actor', v)} placeholder="Anyone" />
        </FormField>
        <div className="sm:col-span-2 lg:col-span-4">
          {subjectId ? (
            <div className="flex flex-wrap items-center gap-2 text-caption">
              <span>Showing the history of one document{picked && picked.id === subjectId ? ` (${KIND_LABEL[picked.kind]})` : ''}.</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setPicked(null)
                  f.set('subject', '')
                }}
              >
                Every document
              </Button>
            </div>
          ) : (
            <DocPicker
              label="Subject"
              value={picked}
              onChange={(r) => {
                setPicked(r)
                f.set('subject', r?.id ?? '')
              }}
            />
          )}
        </div>
      </div>
      <p role="note" className="border-b border-line px-4 py-2 text-caption text-foreground-muted">
        Sensitive values are masked by the server and are shown exactly as recorded.
      </p>
      {badRange ? null : (
        <Boundary
          state={pages.query}
          what="Audit history"
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No recorded changes"
          emptyHint="Nothing was recorded for these filters in this period."
        >
          {() => (
            <>
              <div className="hidden md:block">
                <DataTable embedded rowKey={(a) => a.id} rows={pages.items} columns={cols} />
              </div>
              <ul className="flex flex-col divide-y divide-line md:hidden">
                {pages.items.map((a) => (
                  <li key={a.id} className="flex flex-col gap-1 px-4 py-3 text-caption">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-foreground-ink">{a.action.replace(/_/g, ' ')}</span>
                      <span>{stamp(a.at)}</span>
                    </div>
                    <p>
                      {subjectLink(a)} · by {user(a.actor_id)}
                    </p>
                    <p>Reason: {a.reason}</p>
                    <p className="break-words text-foreground-body">{changes(a)}</p>
                    <p className="break-all font-mono text-foreground-muted">Request {a.request_id}</p>
                  </li>
                ))}
              </ul>
              <LoadMore pages={pages} />
            </>
          )}
        </Boundary>
      )}
    </Card>
  )
}
