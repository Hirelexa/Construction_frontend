import { Link, useParams } from 'react-router-dom'
import { Badge, Card, DataTable, EmptyState, PageHeader, StatTile } from '@shared/components'
import { receivables } from '@shared/api/planning'
import {
  isBackendId,
  ProjectBoundary,
  QueryBoundary,
  displayMoney,
  useRc2Query,
  useSpcfProject,
} from '@shared/planning'

/** Booking-scoped financial statement: agreement, schedule, demands, receipts, credit and next due. */
export default function StatementPage() {
  const { bookingId = '' } = useParams()
  const project = useSpcfProject()
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Customer statement"
        subtitle={
          <Link className="text-brand hover:underline" to={`/crm/sales/bookings/${bookingId}`}>
            Back to the booking
          </Link>
        }
      />
      {isBackendId(bookingId) ? (
        <ProjectBoundary project={project}>
          {(id) => <Body projectId={id} bookingId={bookingId} />}
        </ProjectBoundary>
      ) : (
        <EmptyState
          title="This booking is not on the server"
          description="Only bookings saved to the server have a customer statement. Open the booking from the live Bookings list."
        />
      )}
    </div>
  )
}

function Body({ projectId, bookingId }: { projectId: string; bookingId: string }) {
  const q = useRc2Query(`statement:${projectId}:${bookingId}`, () =>
    receivables.position(projectId, bookingId),
  )
  return (
    <QueryBoundary query={q} what="Statement" operations={['financialPosition']}>
      {(p) => (
        <>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatTile label="Contract value" value={displayMoney(p.contractual, p.currency)} />
            <StatTile label="Demanded" value={displayMoney(p.demanded, p.currency)} />
            <StatTile label="Allocated" value={displayMoney(p.allocated, p.currency)} />
            <StatTile label="Unapplied credit" value={displayMoney(p.unapplied, p.currency)} />
            <StatTile label="Overdue" value={displayMoney(p.overdue, p.currency)} />
            <StatTile label="Next due" value={p.next_due ?? 'None'} />
          </div>
          {p.issues.map((i, n) => (
            <p
              key={n}
              role="status"
              className="rounded-control bg-warning-soft px-3 py-2 text-caption"
            >
              {i.message}
            </p>
          ))}
          <Card padded={false}>
            <DataTable
              rowKey={(r) => r.id}
              rows={p.schedule}
              emptyMessage="No accepted schedule yet."
              columns={[
                { id: 'stage', header: 'Stage', render: (r) => r.stage },
                {
                  id: 'amount',
                  header: 'Amount',
                  render: (r) => displayMoney(r.amount, p.currency),
                },
                { id: 'due', header: 'Due', render: (r) => r.due_on ?? 'Not yet scheduled' },
                { id: 'paid', header: 'Paid', render: (r) => displayMoney(r.paid, p.currency) },
                {
                  id: 'inv',
                  header: 'Invoice',
                  render: (r) =>
                    r.invoice_id ? <Badge tone="info">Raised</Badge> : <Badge>Future</Badge>,
                },
              ]}
            />
          </Card>
        </>
      )}
    </QueryBoundary>
  )
}
