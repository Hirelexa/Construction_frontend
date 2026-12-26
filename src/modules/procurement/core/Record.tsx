import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Card, DataTable } from '@shared/components'
import { reviews, type DocKind, type RecordOf } from './api'
import { useAccess } from './context'
import { stamp, today } from './format'
import { useOptionLabel } from './OptionSelect'
import { useP5Query } from './query'
import { docPath } from './routes'
import { AmountsGrid, Boundary, IssueList, StatusBadge } from './ui'

/**
 * The header every record detail shares: reference, status, version, review, preparer, last change, the replaced version
 * (`previous_id`) and the server's open issues and amounts. `children` holds the family's own body.
 */
export function RecordHeader<K extends DocKind>({
  kind,
  record,
  children,
  actions,
}: {
  kind: K
  record: RecordOf<K>
  children?: ReactNode
  actions?: ReactNode
}) {
  const user = useOptionLabel('user')
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={record.status} />
            <span className="text-caption text-foreground-muted">Version {record.version}</span>
            {record.approval_id && <span className="text-caption text-foreground-muted">Review {record.approval_id.slice(0, 8)}</span>}
          </div>
          <p className="text-caption text-foreground-muted">
            Prepared by {user(record.created_by)} · last changed {stamp(record.updated_at)}
          </p>
          {record.previous_id && (
            <p className="text-caption">
              Replaces{' '}
              <Link className="text-brand hover:underline" to={docPath(kind, record.previous_id)}>
                the earlier version
              </Link>
            </p>
          )}
        </div>
        {actions}
      </div>
      <div className="mt-4 flex flex-col gap-4">
        <IssueList issues={record.issues} />
        {record.amounts && <AmountsGrid amounts={record.amounts} />}
        {children}
      </div>
    </Card>
  )
}

/**
 * Audit history of one subject (rc5ListAudit), for those holding procurement_audit:view: action, actor, time, reason, request ID
 * and the server's masked changes. Sensitive values are masked by the server and never unmasked here.
 */
export function AuditTrail({ subjectId, start, end }: { subjectId: string; start?: string; end?: string }) {
  const { projectId, can, ctx } = useAccess()
  const user = useOptionLabel('user')
  const to = end ?? today(ctx?.timezone)
  const from = start ?? `${Number(to.slice(0, 4)) - 2}${to.slice(4)}`
  const q = useP5Query(
    `audit:${projectId}:${subjectId}:${from}:${to}`,
    () => reviews.audit(projectId, { start: from, end: to, subject_id: subjectId, limit: 100 }),
    can('procurement_audit:view'),
  )
  if (!can('procurement_audit:view')) return null
  return (
    <Card>
      <h2 className="mb-2 text-subheading font-semibold">History</h2>
      <Boundary state={q} what="History" isEmpty={(d) => d.items.length === 0} emptyTitle="No recorded changes in this period">
        {(d) => (
          <DataTable
            embedded
            rowKey={(a) => a.id}
            rows={d.items}
            columns={[
              { id: 't', header: 'When', render: (a) => stamp(a.at) },
              { id: 'a', header: 'Action', render: (a) => a.action.replace(/_/g, ' ') },
              { id: 'u', header: 'By', render: (a) => user(a.actor_id) },
              { id: 'v', header: 'Version', render: (a) => `v${a.subject.version}` },
              { id: 'r', header: 'Reason', render: (a) => a.reason },
              {
                id: 'c',
                header: 'Changes',
                render: (a) =>
                  a.changes.length
                    ? a.changes.map((c) => `${c.field}: ${c.before ?? '—'} → ${c.after ?? '—'}`).join('; ')
                    : '—',
              },
              { id: 'q', header: 'Request', render: (a) => a.request_id },
            ]}
          />
        )}
      </Boundary>
    </Card>
  )
}
