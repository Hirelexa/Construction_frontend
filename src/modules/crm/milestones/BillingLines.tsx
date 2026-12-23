import { Link } from 'react-router-dom'
import { Badge, Card, DataTable, StatTile } from '@shared/components'
import type { BillingBatch, BillingPreview } from '@shared/api/planning'
import { displayMoney, useDirectory } from '@shared/planning'

/** The figures of a preview or of a batch: totals, one row for each agreement, what was left out. */
export default function BillingLines({
  projectId,
  figures: { lines, exclusions, total, currency },
}: {
  projectId: string
  figures: Pick<BillingBatch | BillingPreview, 'lines' | 'exclusions' | 'total' | 'currency'>
}) {
  const dir = useDirectory(projectId)
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatTile label="New billing" value={displayMoney(total, currency)} />
        <StatTile label="Included" value={String(lines.filter((l) => !l.exception).length)} />
        <StatTile
          label="Excluded"
          value={String(exclusions.length + lines.filter((l) => l.exception).length)}
        />
      </div>
      <Card padded={false}>
        <DataTable
          rowKey={(l) => l.obligation_id}
          rows={lines}
          emptyMessage="Nothing eligible to bill."
          columns={[
            { id: 'b', header: 'Booking', render: (l) => dir.bookingName(l.booking_id) },
            {
              id: 'e',
              header: 'Eligible (cumulative)',
              render: (l) => displayMoney(l.eligible, currency),
            },
            {
              id: 'p',
              header: 'Already billed',
              render: (l) => displayMoney(l.prior_net_billed, currency),
            },
            {
              id: 'c',
              header: 'Credits / advances',
              render: (l) => displayMoney(l.credits, currency),
            },
            {
              id: 'd',
              header: 'New amount',
              render: (l) => <strong>{displayMoney(l.delta, currency)}</strong>,
            },
            {
              id: 'r',
              header: 'Result',
              render: (l) =>
                l.exception ? (
                  <Badge tone="danger">{l.exception.message}</Badge>
                ) : l.invoice_id ? (
                  <Link
                    className="text-brand hover:underline"
                    to={`/crm/finance/invoices?invoice=${l.invoice_id}`}
                  >
                    Invoice
                  </Link>
                ) : l.letter_id ? (
                  <Badge tone="info">Letter</Badge>
                ) : (
                  '—'
                ),
            },
          ]}
        />
      </Card>
      {exclusions.map((x, i) => (
        <p key={i} role="status" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
          Excluded: {x.message}
        </p>
      ))}
    </>
  )
}
