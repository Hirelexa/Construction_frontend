import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Badge, Card, DataTable, FormField } from '@shared/components'
import { fpna } from '@shared/api/planning'
import { NamedSelect, QueryBoundary, monthLabel } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { useLabels, useUserNames } from '../lookupApi'
import { usePagedList } from '../usePagedList'
import { LoadMore, Money, Panel, StatusBadge } from '../ui'
import { label } from '../format'
import { compare } from '../revisionCompare'
import { route } from '../screens'
import { querySpansOthers } from '../unusedModel'
import { DeptLimitNote, SpansOthersNote, useDeptView } from './planParts'

/** S09 Revision history: immutable versions side by side, the approved movements, and the audit trail. */
export default function Revisions() {
  const { projectId, fiscalStart } = useFpna()
  const [search, setSearch] = useSearchParams()
  const planId = search.get('plan') ?? ''
  const plans = usePagedList(`fpna-rev-plans:${projectId}:${fiscalStart}`, (cursor) =>
    fpna.budgets.list(projectId, { fiscal_start: fiscalStart, limit: 50, cursor }),
  )
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <FormField label="Budget">
          <NamedSelect
            options={plans.items.map((p) => ({
              id: p.id,
              label: `${p.data.name} · v${p.version} · ${label(p.status)}`,
            }))}
            placeholder="Choose a budget"
            value={planId}
            onChange={(id) => setSearch(id ? { plan: id } : {}, { replace: true })}
          />
        </FormField>
        <DeptLimitNote className="mt-2" />
      </Card>
      {planId && <History planId={planId} />}
    </div>
  )
}

function History({ planId }: { planId: string }) {
  const { projectId } = useFpna()
  const labels = useLabels()
  const userName = useUserNames()
  const versions = usePagedList(`fpna-versions:${projectId}:${planId}`, (cursor) =>
    fpna.budgets.versions(projectId, planId, { limit: 50, cursor }),
  )
  const moves = usePagedList(`fpna-rev-moves:${projectId}:${planId}`, (cursor) =>
    fpna.adjustments.list(projectId, { plan_id: planId, limit: 50, cursor }),
  )
  const audit = useRc2Query(`fpna-rev-audit:${projectId}:${planId}`, () =>
    fpna.audit(projectId, {
      start: '2000-01-01',
      end: '2100-01-01',
      subject_id: planId,
      limit: 50,
    }),
  )
  const [left, setLeft] = useState('')
  const [right, setRight] = useState('')
  const byId = new Map(versions.items.map((v) => [v.id, v]))
  const a = byId.get(left)
  const b = byId.get(right)
  // A department-limited person gets 404 for the versions and movements of a budget that also holds other departments' lines.
  const { limited } = useDeptView()
  if (querySpansOthers(versions.query, limited) || querySpansOthers(moves.query, limited))
    return <SpansOthersNote what="Versions and movements" />
  return (
    <>
      <QueryBoundary
        query={versions.query}
        what="Versions"
        operations={['rc4ListVersions']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No versions"
      >
        {() => (
          <Panel
            title="Versions"
            actions={
              <Link
                className="text-brand hover:underline"
                to={`${route('monthly')}?plan=${planId}`}
              >
                Revise in the grid
              </Link>
            }
          >
            <DataTable
              embedded
              rowKey={(v) => v.id}
              rows={versions.items}
              columns={[
                { id: 'v', header: 'Version', render: (v) => `v${v.version}` },
                { id: 's', header: 'Status', render: (v) => <StatusBadge status={v.status} /> },
                { id: 'r', header: 'Reason', render: (v) => v.revision_reason ?? '—' },
                { id: 't', header: 'Annual', render: (v) => <Money value={v.total} /> },
              ]}
            />
            <LoadMore list={versions} />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <FormField label="Compare (earlier)">
                <NamedSelect
                  options={versions.items.map((v) => ({
                    id: v.id,
                    label: `v${v.version} · ${label(v.status)}`,
                  }))}
                  placeholder="Choose a version"
                  value={left}
                  onChange={setLeft}
                />
              </FormField>
              <FormField label="With (later)">
                <NamedSelect
                  options={versions.items.map((v) => ({
                    id: v.id,
                    label: `v${v.version} · ${label(v.status)}`,
                  }))}
                  placeholder="Choose a version"
                  value={right}
                  onChange={setRight}
                />
              </FormField>
            </div>
          </Panel>
        )}
      </QueryBoundary>
      {a && b && (
        <Panel title={`v${a.version} compared with v${b.version}`}>
          <p className="text-caption text-foreground-muted">
            {b.revision_reason ? `Reason on v${b.version}: ${b.revision_reason}. ` : ''}Changed
            months are marked; amounts are exact.
          </p>
          <DataTable
            embedded
            rowKey={(r) => r.key}
            rows={compare(a, b)}
            emptyMessage="The two versions have no lines."
            columns={[
              {
                id: 'l',
                header: 'Line',
                render: (r) =>
                  r.dims
                    ? `${labels(r.dims.department_id)} · ${labels(r.dims.category_id)}`
                    : r.key,
              },
              {
                id: 'a',
                header: `v${a.version} annual`,
                render: (r) => <Money value={r.before} />,
              },
              { id: 'b', header: `v${b.version} annual`, render: (r) => <Money value={r.after} /> },
              { id: 'd', header: 'Change', render: (r) => <Money value={r.delta} /> },
              {
                id: 'm',
                header: 'Changed months',
                render: (r) =>
                  r.changed.length ? r.changed.map((m) => monthLabel(m)).join(', ') : 'none',
              },
            ]}
          />
        </Panel>
      )}
      <Panel title="Approved movements on this budget">
        <QueryBoundary
          query={moves.query}
          what="Movements"
          operations={['rc4ListAdjustments']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No movements"
        >
          {() => (
            <>
              <DataTable
                embedded
                rowKey={(m) => m.id}
                rows={moves.items}
                columns={[
                  { id: 'k', header: 'Kind', render: (m) => <Badge>{label(m.data.kind)}</Badge> },
                  { id: 's', header: 'Status', render: (m) => <StatusBadge status={m.status} /> },
                  { id: 'e', header: 'Effective', render: (m) => m.effective_at ?? '—' },
                  { id: 'r', header: 'Reason', render: (m) => m.data.reason },
                ]}
              />
              <LoadMore list={moves} />
            </>
          )}
        </QueryBoundary>
      </Panel>
      <Panel title="Audit trail">
        <QueryBoundary
          query={audit}
          what="Audit trail"
          operations={['rc4ListAudit']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No audit entries"
        >
          {(d) => (
            <ol className="flex flex-col gap-2 border-l border-line pl-3">
              {d.items.map((e) => (
                <li key={e.id} className="text-body">
                  <span className="font-medium">{label(e.action)}</span>{' '}
                  <span className="text-foreground-muted">
                    by {userName(e.actor_id)} · {new Date(e.at).toLocaleString('en-IN')} · request{' '}
                    {e.request_id.slice(0, 8)}
                  </span>
                  {e.reason && <p>{e.reason}</p>}
                  {e.changes.map((c) => (
                    <p key={c.field} className="text-caption text-foreground-muted">
                      {label(c.field)}: {c.before ?? '—'} → {c.after ?? '—'}
                    </p>
                  ))}
                </li>
              ))}
            </ol>
          )}
        </QueryBoundary>
      </Panel>
    </>
  )
}
