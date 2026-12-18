import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Text,
  useToast,
  type Column,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import {
  listDeployedWorkers,
  loadTransferTargets,
  requestTransfer,
  type DeployedWorker,
} from '../../manpowerApi'
import { TransferQueue } from '../../ManpowerQueues'
import OptionField from '../../OptionField'
import { Problem } from '../../ui'
import { localDate } from './today'
import { TableShimmer } from '../../TableShimmer'

/**
 * SITE-007: move a worker deployed on one of the manager's sites to another site or work order of
 * the same contractor. HR approves; the old deployment then ends the day before the transfer date.
 */
export default function TransfersPage() {
  const toast = useToast()
  const canRequest = useCan('hrms:manpower_request')
  const [revision, setRevision] = useState(0)
  const deployed = useAsync(`hrms:site:deployed:${revision}`, () => listDeployedWorkers(), {
    enabled: canRequest,
  })

  const [moving, setMoving] = useState<DeployedWorker | null>(null)
  const [orderId, setOrderId] = useState('')
  const [siteId, setSiteId] = useState('')
  const [effective, setEffective] = useState(localDate())
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const targets = useAsync(
    `hrms:site:transfer-targets:${moving?.allocation_id ?? ''}`,
    () => loadTransferTargets(moving?.allocation_id ?? ''),
    { enabled: moving !== null },
  )
  const target = targets.data?.find((t) => t.work_order_id === orderId)

  const start = (row: DeployedWorker) => {
    setMoving(row)
    setOrderId(row.work_order_id)
    setSiteId('')
    setEffective(localDate())
    setReason('')
    setProblem(null)
  }

  const submit = async () => {
    if (!moving) return
    setBusy(true)
    setProblem(null)
    try {
      await requestTransfer({
        from_allocation_id: moving.allocation_id,
        to_work_order_id: orderId,
        to_site_id: siteId,
        effective_date: effective,
        reason: reason.trim(),
      })
      toast('Transfer request sent to HR')
      setMoving(null)
      setRevision((n) => n + 1)
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const columns: Column<DeployedWorker>[] = [
    {
      id: 'worker',
      header: 'Worker',
      render: (w) => (
        <div>
          <div>{w.worker_name}</div>
          <Text variant="caption" tone="muted">
            {w.worker_code} · {w.trade_name || '—'}
          </Text>
        </div>
      ),
    },
    {
      id: 'where',
      header: 'Deployed at',
      render: (w) => `${w.project_name} · ${w.work_site_name}`,
    },
    { id: 'order', header: 'Work order', render: (w) => w.work_order_no },
    {
      id: 'since',
      header: 'Since',
      render: (w) => fmtDayYear(w.start_date) + (w.end_date ? ` – ${fmtDayYear(w.end_date)}` : ''),
    },
    {
      id: 'action',
      header: '',
      render: (w) =>
        w.transfer_open ? (
          <Badge tone="warning">Transfer requested</Badge>
        ) : (
          <Button size="sm" onClick={() => start(w)}>
            Request transfer
          </Button>
        ),
    },
  ]

  const rows = deployed.data?.items ?? []
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Site operations"
        title="Worker transfers"
        subtitle="Move a deployed worker to another site or work order of the same contractor."
      />

      {canRequest && (
        <section className="flex flex-col gap-3">
          <Text as="h2" variant="heading">
            Deployed workers
          </Text>
          {deployed.error !== undefined && deployed.error !== null ? (
            <Problem>{errorMessage(deployed.error)}</Problem>
          ) : !deployed.data ? (
            <TableShimmer
              label="Loading deployed workers"
              columns={[
                { id: 'worker', header: 'Worker', width: 160, variant: 'double' },
                { id: 'site', header: 'Site', width: 140 },
                { id: 'order', header: 'Work order', width: 140 },
                { id: 'action', header: 'Action', width: 100 },
              ]}
              rows={4}
            />
          ) : rows.length === 0 ? (
            <EmptyState
              title="No deployed workers"
              description="Workers allocated to your sites appear here."
            />
          ) : (
            <Card padded={false}>
              <DataTable columns={columns} rows={rows} rowKey={(w) => w.allocation_id} />
            </Card>
          )}
        </section>
      )}

      <section className="flex flex-col gap-3">
        <Text as="h2" variant="heading">
          Transfer requests
        </Text>
        <TransferQueue canDecide={false} canCancel={canRequest} revision={revision} />
      </section>

      <Modal
        open={moving !== null}
        onClose={() => setMoving(null)}
        title={`Transfer ${moving?.worker_name ?? ''}`}
        subtitle={
          moving
            ? `Now at ${moving.project_name} · ${moving.work_site_name} (${moving.work_order_no})`
            : undefined
        }
        footer={
          <>
            <Button onClick={() => setMoving(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !orderId || !siteId || !effective || reason.trim().length < 3}
              onClick={() => void submit()}
            >
              Send to HR
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="To work order" required>
            <OptionField
              aria-label="Target work order"
              value={orderId}
              onChange={(e) => {
                setOrderId(e.target.value)
                setSiteId('')
              }}
              placeholder={targets.data ? 'Choose a work order' : 'Loading…'}
              options={(targets.data ?? []).map((t) => ({
                value: t.work_order_id,
                label: `${t.work_order_no} · ${t.project_name}`,
              }))}
            />
          </FormField>
          <FormField label="To site" required>
            <OptionField
              aria-label="Target site"
              value={siteId}
              onChange={(e) => setSiteId(e.target.value)}
              placeholder="Choose a site"
              options={(target?.sites ?? []).map((s) => ({ value: s.id, label: s.name }))}
            />
          </FormField>
          <FormField label="From" required>
            <Input
              aria-label="Transfer date"
              type="date"
              min={localDate()}
              value={effective}
              onChange={(e) => setEffective(e.target.value)}
            />
          </FormField>
          <div className="sm:col-span-2">
            <FormField label="Reason" required>
              <Input
                aria-label="Transfer reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
              />
            </FormField>
          </div>
        </div>
        <Text variant="caption" tone="muted" className="mt-2">
          Only active work orders of this worker's own contractor are offered. On approval the
          worker leaves the current deployment the day before the transfer date.
        </Text>
        {problem && <Problem>{problem}</Problem>}
      </Modal>
    </div>
  )
}
