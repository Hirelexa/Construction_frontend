import { useState } from 'react'
import { Badge, Button, Card, DataTable } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { billing, type BillingBatchPage, type BillingBatchSummary } from '@shared/api/planning'
import {
  NamedSelect,
  QueryBoundary,
  displayCount,
  displayMoney,
  useDirectory,
  useRc2Query,
} from '@shared/planning'
import { STATUS_LABEL, statusTone } from './billing'

const PAGE = 20
const STATUSES = Object.entries(STATUS_LABEL).map(([id, label]) => ({ id, label }))

/** Every batch of the project, newest first, so a second person can find the one to approve. */
export default function BillingBatchList({
  projectId,
  revision,
  openId,
  onOpen,
}: {
  projectId: string
  /** Changes when a batch was created or acted on, to ask for the list again. */
  revision: number
  openId: string
  onOpen: (id: string) => void
}) {
  const [status, setStatus] = useState('')
  return (
    <section aria-label="Billing batches" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-subheading">Billing batches</h2>
        <NamedSelect
          label="Batch status"
          className="w-[220px]"
          placeholder="All statuses"
          options={STATUSES}
          value={status}
          onChange={setStatus}
        />
      </div>
      <Batches
        key={status}
        projectId={projectId}
        status={status}
        revision={revision}
        openId={openId}
        onOpen={onOpen}
      />
    </section>
  )
}

function Batches({
  projectId,
  status,
  revision,
  openId,
  onOpen,
}: {
  projectId: string
  status: string
  revision: number
  openId: string
  onOpen: (id: string) => void
}) {
  const dir = useDirectory(projectId)
  // Other people add to this list, so every visit asks the server.
  const [visit] = useState(() => crypto.randomUUID())
  const first = useRc2Query(`billing-batches:${projectId}:${status}:${revision}:${visit}`, () =>
    billing.list(projectId, { status, limit: PAGE }),
  )
  /** Later pages, kept only while they follow the first page they were loaded after. */
  const [more, setMore] = useState<{ after: BillingBatchPage; page: BillingBatchPage } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadMore = async (after: BillingBatchPage, shown: BillingBatchPage) => {
    setBusy(true)
    setError(null)
    try {
      const next = await billing.list(projectId, {
        status,
        cursor: shown.next_cursor,
        limit: PAGE,
      })
      setMore({
        after,
        page: { items: [...shown.items, ...next.items], next_cursor: next.next_cursor },
      })
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <QueryBoundary
      query={first}
      what="Billing batches"
      operations={['listBillingBatches']}
      isEmpty={(d) => d.items.length === 0}
      emptyTitle={status ? 'No batches with this status' : 'No billing batches yet'}
      emptyHint={
        status ? 'Choose another status.' : 'Preview billing from a certificate to create one.'
      }
    >
      {(d) => {
        const shown = more?.after === d ? more.page : d
        return (
          <>
            <Card padded={false}>
              <DataTable
                rowKey={(b: BillingBatchSummary) => b.id}
                rows={shown.items}
                columns={[
                  {
                    id: 'cert',
                    header: 'Certificate',
                    render: (b) => (
                      <button
                        type="button"
                        className="text-left text-brand hover:underline"
                        aria-current={b.id === openId || undefined}
                        onClick={() => onOpen(b.id)}
                      >
                        {b.certificate_label}
                      </button>
                    ),
                  },
                  {
                    id: 'st',
                    header: 'Status',
                    render: (b) => (
                      <Badge tone={statusTone(b.status)}>{STATUS_LABEL[b.status]}</Badge>
                    ),
                  },
                  {
                    id: 'total',
                    header: 'New billing',
                    render: (b) => displayMoney(b.total, b.currency),
                  },
                  { id: 'n', header: 'Bookings', render: (b) => displayCount(b.booking_count) },
                  {
                    id: 'by',
                    header: 'Created by',
                    render: (b) => (b.created_by ? dir.userName(b.created_by) : '—'),
                  },
                  {
                    id: 'at',
                    header: 'Created',
                    render: (b) => new Date(b.created_at).toLocaleString('en-IN'),
                  },
                  { id: 'ref', header: 'Batch', render: (b) => b.id.slice(0, 8) },
                ]}
              />
            </Card>
            {error && (
              <p role="alert" className="text-body text-danger">
                {error}
              </p>
            )}
            {shown.next_cursor && (
              <Button
                className="self-center"
                disabled={busy}
                onClick={() => void loadMore(d, shown)}
              >
                {busy ? 'Loading…' : 'Load more'}
              </Button>
            )}
          </>
        )
      }}
    </QueryBoundary>
  )
}
