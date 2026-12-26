import { Link } from 'react-router-dom'
import { Badge, Card, DataTable } from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import type { rc5 } from '@shared/api/planning'
import { reviews } from '../core/api'
import { KIND_LABEL, stamp } from '../core/format'
import { useP5Query } from '../core/query'
import { docPath, screen } from '../core/routes'
import { Boundary } from '../core/ui'

/**
 * The person's own procurement and AP reviews (rc5ListApprovals mine=true), composed into the Action Center beside the RC2/RC4
 * queues rather than added to their closed kinds. Opening a row goes to the owner screen of the subject; nothing is decided here,
 * and reading the queue marks nothing as read.
 */
export function ProcurementQueue({ projectId }: { projectId: string }) {
  const allowed = useCan('procurement_approval:view')
  const q = useP5Query(
    `ac-queue:${projectId}`,
    () => reviews.approvals(projectId, { mine: true, limit: 20 }),
    allowed,
  )
  if (!allowed) return null
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-subheading font-semibold">Procurement and payables reviews</h2>
        <Link className="text-caption text-brand hover:underline" to={`${screen('P27').path}?mine=1`}>
          Open the approvals queue
        </Link>
      </div>
      <Boundary state={q} what="Procurement reviews" isEmpty={(d) => d.items.length === 0} emptyTitle="No procurement review is waiting on you">
        {(d) => (
          <Card padded={false}>
            <DataTable
              embedded
              rowKey={(a: rc5.Rc5Approval) => a.id}
              rows={d.items}
              columns={[
                {
                  id: 's',
                  header: 'Subject',
                  render: (a: rc5.Rc5Approval) => (
                    <Link className="text-brand hover:underline" to={docPath(a.subject.kind, a.subject.id, '/crm/action-center')}>
                      {KIND_LABEL[a.subject.kind] ?? a.subject.kind} · v{a.subject_version}
                    </Link>
                  ),
                },
                { id: 'l', header: 'Level', render: (a: rc5.Rc5Approval) => a.level },
                {
                  id: 'd',
                  header: 'Due',
                  render: (a: rc5.Rc5Approval) =>
                    a.due_at ? (
                      <span className="flex items-center gap-2">
                        {stamp(a.due_at)}
                        {Date.parse(a.due_at) < Date.now() && <Badge tone="danger">Overdue</Badge>}
                      </span>
                    ) : (
                      '—'
                    ),
                },
              ]}
            />
            {d.next_cursor && <p className="px-4 py-2 text-caption text-foreground-muted">More reviews are in the approvals queue.</p>}
          </Card>
        )}
      </Boundary>
    </section>
  )
}
