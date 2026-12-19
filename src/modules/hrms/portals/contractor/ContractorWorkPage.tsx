import { useState, type FormEvent } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { errorMessage } from '@shared/api/client'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  ProgressBar,
  Text,
  Textarea,
  useToast,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { loadContractorWorkers } from './api'
import {
  REPLACEMENT_REASONS,
  loadDeployments,
  loadWorkOrders,
  requestReplacement,
  type DeploymentView,
  type ReplacementReason,
} from './workspaceApi'
import { ErrorState, Loading } from './ui'

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Work orders the contractor holds and the workers deployed on them, with a way to ask for a replacement. */
export default function ContractorWorkPage() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const [target, setTarget] = useState<DeploymentView | null>(null)
  const orders = useAsync(`hrms:contractor:work-orders:${revision}`, loadWorkOrders)
  const deployments = useAsync(`hrms:contractor:deployments:${revision}`, () =>
    loadDeployments(true),
  )
  if (orders.error !== undefined) return <ErrorState error={orders.error} />
  if (deployments.error !== undefined) return <ErrorState error={deployments.error} />
  if (!orders.data || !deployments.data) return <Loading what="work orders" />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Contractor workforce"
        title="Work orders and deployments"
        subtitle="Where your crews are working and how much of each work order is filled."
      />
      {orders.data.length === 0 ? (
        <EmptyState title="No work orders yet" />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {orders.data.map((order) => (
            <Card key={order.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <Text as="h2" variant="subheading">
                    {order.work_order_no}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {order.project_name}
                    {order.package ? ` · ${order.package}` : ''}
                  </Text>
                </div>
                <Badge tone={order.status === 'active' ? 'success' : 'neutral'}>
                  {order.status}
                </Badge>
              </div>
              {order.scope && <p className="mt-2 text-body text-foreground-body">{order.scope}</p>}
              <p className="mt-3 text-caption text-foreground-muted">
                {fmtDayYear(order.start_date)}
                {order.end_date ? ` to ${fmtDayYear(order.end_date)}` : ' onwards'}
              </p>
              <div className="mt-2">
                <div className="flex justify-between text-caption text-foreground-muted">
                  <span>Workers deployed</span>
                  <span>
                    {order.allocated} of {order.authorised_manpower || '—'} authorised
                  </span>
                </div>
                {order.authorised_manpower > 0 && (
                  <ProgressBar
                    value={Math.min(100, (order.allocated / order.authorised_manpower) * 100)}
                  />
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card padded={false}>
        <div className="px-4 py-3">
          <Text as="h2" variant="subheading">
            Deployed workers
          </Text>
        </div>
        {deployments.data.length === 0 ? (
          <p className="px-4 pb-4 text-foreground-muted">No worker is deployed today.</p>
        ) : (
          <ul className="divide-y divide-line">
            {deployments.data.map((row) => (
              <li
                key={row.allocation_id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div>
                  <div>
                    {row.worker_name} · {row.worker_code}
                  </div>
                  <Text variant="caption" tone="muted">
                    {row.trade_name ?? 'No trade'} · {row.work_order_no} · {row.project_name}
                    {row.work_site_name ? ` · ${row.work_site_name}` : ''} · since{' '}
                    {fmtDayYear(row.start_date)}
                  </Text>
                </div>
                {row.replacement_open ? (
                  <Badge tone="warning">Replacement requested</Badge>
                ) : (
                  <Button size="sm" onClick={() => setTarget(row)}>
                    Request replacement
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {target && (
        <ReplacementModal
          deployment={target}
          onClose={() => setTarget(null)}
          onDone={() => {
            setTarget(null)
            setRevision((n) => n + 1)
            toast('Replacement request sent to HR.')
          }}
        />
      )}
    </div>
  )
}

function ReplacementModal({
  deployment,
  onClose,
  onDone,
}: {
  deployment: DeploymentView
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const [reasonCode, setReasonCode] = useState<ReplacementReason>('absconded')
  const [reason, setReason] = useState('')
  const [substituteId, setSubstituteId] = useState('')
  const [neededFrom, setNeededFrom] = useState(today())
  const [busy, setBusy] = useState(false)
  const workers = useAsync(`hrms:contractor:workers:replace:${deployment.contractor_id}`, () =>
    loadContractorWorkers(deployment.contractor_id),
  )
  const deployed = useAsync('hrms:contractor:deployments:all-current', () => loadDeployments(true))
  const busyIds = new Set((deployed.data ?? []).map((d) => d.worker_id))
  // Only verified workers who are not already deployed can take the place.
  const candidates = (workers.data?.items ?? []).filter(
    (w) => w.status === 'active' && w.id !== deployment.worker_id && !busyIds.has(w.id),
  )

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    try {
      await requestReplacement({
        allocation_id: deployment.allocation_id,
        reason_code: reasonCode,
        reason,
        substitute_worker_id: substituteId || null,
        needed_from: neededFrom,
      })
      onDone()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title="Request a replacement"
      subtitle={`${deployment.worker_name} on ${deployment.work_order_no}`}
      onClose={onClose}
      closeOnBackdrop={!busy}
    >
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <FormField label="Why is the worker being replaced?" required>
          <select
            className="input"
            value={reasonCode}
            onChange={(e) => setReasonCode(e.target.value as ReplacementReason)}
          >
            {REPLACEMENT_REASONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Details" required>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            minLength={3}
            maxLength={500}
          />
        </FormField>
        <FormField label="Replacement worker">
          <select
            className="input"
            value={substituteId}
            onChange={(e) => setSubstituteId(e.target.value)}
          >
            <option value="">I will name one later</option>
            {candidates.map((w) => (
              <option key={w.id} value={w.id}>
                {w.full_name} · {w.worker_code}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Needed from" required>
          <Input
            type="date"
            value={neededFrom}
            min={today()}
            onChange={(e) => setNeededFrom(e.target.value)}
            required
          />
        </FormField>
        <p className="text-caption text-foreground-muted">
          HR approves the request. {deployment.worker_name} stays deployed until then, and leaves
          the day before the replacement starts.
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy || reason.trim().length < 3}>
            {busy ? 'Sending…' : 'Send to HR'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
