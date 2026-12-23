import { useRef, useState } from 'react'
import { newestForecasts } from '../newestForecasts'
import { useSearchParams } from 'react-router-dom'
import { Button, Card, DataTable, FormField, Input, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { IntentKeys, fpna, planning, type rc4 } from '@shared/api/planning'
import { NamedSelect, QueryBoundary } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { downloadBlob } from '@shared/utils/download'
import { useCan } from '@shared/auth/useCan'
import { useFpna } from '../fpnaState'
import ExportRegister from '../ExportRegister'
import { useUserNames } from '../lookupApi'
import { valueText } from '../humanize'
import { LookupField } from '../LookupField'
import { usePagedList } from '../usePagedList'
import { useNow } from '../useNow'
import { LoadMore, Panel, SourceList } from '../ui'
import { label } from '../format'

const REPORTS: rc4.Rc4Export['report'][] = [
  'budget',
  'revenue',
  'cash',
  'loan',
  'forecast',
  'reconciliation',
  'audit',
]

/**
 * S22 Audit and reports. The audit trail is filtered by date, subject and actor. An export is a file
 * the server prepares for you and lets you download until it expires; the app only ever uses the
 * authorized download by document ID, never a raw storage link, and shows a masked error if access
 * has gone.
 */
export default function Reports() {
  const { can } = useFpna()
  return (
    <div className="flex flex-col gap-4">
      {can('fpna_report:export') && <Export />}
      {can('fpna_report:export') && <ExportRegister />}
      {can('fpna_audit:view') && <Audit />}
      {!can('fpna_report:export') && !can('fpna_audit:view') && (
        <p role="alert" className="text-body">
          Your role can open neither the audit trail nor exports.
        </p>
      )}
    </div>
  )
}

function Audit() {
  const { projectId, range } = useFpna()
  const userName = useUserNames()
  const [search, setSearch] = useSearchParams()
  const subject = search.get('subject') ?? ''
  const [d, setD] = useState({ start: range.start, end: range.end, actor: '' })
  const f = { ...d, subject }
  const setF = (n: typeof f) => setD({ start: n.start, end: n.end, actor: n.actor })
  const valid = f.end >= f.start
  const list = usePagedList(
    `fpna-audit:${projectId}:${JSON.stringify(f)}`,
    (cursor) =>
      fpna.audit(projectId, {
        start: f.start,
        end: f.end,
        ...(f.subject ? { subject_id: f.subject } : {}),
        ...(f.actor ? { actor_id: f.actor } : {}),
        limit: 50,
        cursor,
      }),
    valid,
  )
  return (
    <Panel title="Audit trail">
      <div className="grid gap-3 sm:grid-cols-4">
        <FormField label="From">
          <Input
            type="date"
            value={f.start}
            onChange={(e) => setF({ ...f, start: e.target.value })}
          />
        </FormField>
        <FormField label="To">
          <Input type="date" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
        </FormField>
        <div className="flex items-end text-body">
          {subject ? (
            <span className="inline-flex items-center gap-2">
              Filtered to one record{' '}
              <Button size="sm" onClick={() => setSearch({}, { replace: true })}>
                Show all
              </Button>
            </span>
          ) : (
            <span className="text-caption text-foreground-muted">
              Open a record’s history to filter to it.
            </span>
          )}
        </div>
        <LookupField
          kind="user"
          label="Actor"
          value={f.actor}
          onChange={(id) => setF({ ...f, actor: id })}
        />
      </div>
      {!valid && (
        <p role="alert" className="mt-2 text-caption text-danger">
          The end date cannot be before the start date.
        </p>
      )}
      {valid && (
        <QueryBoundary
          query={list.query}
          what="Audit trail"
          operations={['rc4ListAudit']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No audit entries match"
        >
          {() => (
            <Card padded={false} className="mt-3">
              <DataTable
                embedded
                rowKey={(a) => a.id}
                rows={list.items}
                columns={[
                  {
                    id: 't',
                    header: 'When',
                    render: (a) => new Date(a.at).toLocaleString('en-IN'),
                  },
                  { id: 'a', header: 'Actor', render: (a) => userName(a.actor_id) },
                  { id: 'x', header: 'Action', render: (a) => label(a.action) },
                  { id: 's', header: 'Record', render: (a) => <SourceList sources={[a.source]} /> },
                  { id: 'r', header: 'Reason', render: (a) => a.reason ?? '—' },
                  {
                    id: 'c',
                    header: 'Changes',
                    render: (a) =>
                      a.changes.length
                        ? a.changes
                            .map(
                              (c) =>
                                `${label(c.field)}: ${valueText(c.before)} → ${valueText(c.after)}`,
                            )
                            .join('; ')
                        : '—',
                  },
                  { id: 'q', header: 'Request', render: (a) => a.request_id.slice(0, 8) },
                ]}
              />
              <LoadMore list={list} />
            </Card>
          )}
        </QueryBoundary>
      )}
    </Panel>
  )
}

function Export() {
  const { projectId, range, scope } = useFpna()
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const now = useNow()
  const forecasts = useRc2Query(`fpna-exp-fc:${projectId}:${scope}`, () =>
    newestForecasts(projectId, { scope }, 20),
  )
  const [f, setF] = useState({
    report: 'budget' as rc4.Rc4Export['report'],
    start: range.start,
    end: range.end,
    format: 'xlsx' as rc4.Rc4Export['format'],
    forecast: '',
  })
  const [file, setFile] = useState<rc4.Rc4File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const problems = [
    f.end < f.start && 'The end date cannot be before the start date.',
    f.report === 'forecast' && !f.forecast && 'Choose the forecast to export.',
  ].filter(Boolean) as string[]
  const expired = file ? new Date(file.expires_at).getTime() < now : false
  // Preparing a report (fpna_report:export) and downloading the file (planning:download) are separate grants.
  const canDownload = useCan('planning:download')
  const create = async () => {
    const body: rc4.Rc4Export = {
      report: f.report,
      scope,
      start: f.start,
      end: f.end,
      format: f.format,
      ...(f.report === 'forecast' ? { forecast_id: f.forecast } : {}),
    }
    setBusy(true)
    setError(null)
    try {
      setFile(await fpna.exportReport(projectId, keys.current.keyFor('export', body), body))
      toast('Report prepared')
    } catch (e) {
      setFile(null)
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const download = async () => {
    if (!file || expired) return
    try {
      downloadBlob(file.name, await planning.download(projectId, file.document_id))
    } catch {
      setError(
        'The file could not be downloaded. It may have expired or your access may have changed.',
      )
    }
  }
  return (
    <Panel title="Export a report">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <FormField label="Report">
          <NamedSelect
            options={REPORTS.map((r) => ({ id: r, label: label(r) }))}
            value={f.report}
            onChange={(v) => setF({ ...f, report: v as typeof f.report })}
          />
        </FormField>
        <FormField label="From">
          <Input
            type="date"
            value={f.start}
            onChange={(e) => setF({ ...f, start: e.target.value })}
          />
        </FormField>
        <FormField label="To">
          <Input type="date" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
        </FormField>
        <FormField label="Format">
          <NamedSelect
            options={[
              { id: 'xlsx', label: 'Excel' },
              { id: 'csv', label: 'CSV' },
            ]}
            value={f.format}
            onChange={(v) => setF({ ...f, format: v as typeof f.format })}
          />
        </FormField>
        {f.report === 'forecast' && (
          <FormField label="Forecast">
            <NamedSelect
              options={(forecasts.data?.items ?? []).map((x) => ({
                id: x.id,
                label: `${x.data.start} · ${x.data.months} months`,
              }))}
              placeholder="Choose"
              value={f.forecast}
              onChange={(v) => setF({ ...f, forecast: v })}
            />
          </FormField>
        )}
      </div>
      {problems[0] && <p className="mt-2 text-caption text-foreground-muted">{problems[0]}</p>}
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button variant="primary" disabled={busy || problems.length > 0} onClick={create}>
          {busy ? 'Preparing…' : 'Prepare report'}
        </Button>
        {file && (
          <Button onClick={download} disabled={expired || !canDownload}>
            {expired ? 'Expired' : `Download ${file.name}`}
          </Button>
        )}
        {file && (
          <span className="text-caption text-foreground-muted">
            {expired
              ? 'This file has expired; prepare it again.'
              : `Available until ${new Date(file.expires_at).toLocaleString('en-IN')}`}
          </span>
        )}
      </div>
      {!canDownload && (
        <p role="status" className="mt-2 text-caption text-foreground-muted">
          Your role may prepare a report but not download the file: downloading needs the separate
          file download grant. Ask an administrator to add it.
        </p>
      )}
      <p className="mt-2 text-caption text-foreground-muted">
        Only data you are authorized to see is included, and text that looks like a formula is
        exported as plain text.
      </p>
    </Panel>
  )
}
