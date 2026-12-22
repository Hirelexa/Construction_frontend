import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Badge,
  Button,
  Card,
  DataTable,
  FormField,
  Modal,
  Select,
  StatTile,
  Textarea,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import {
  actionPermission,
  IntentKeys,
  billing,
  isPending,
  isStaleVersion,
  type BillingBatch,
  type BillingInput,
  type BillingPreview,
  type BillingLine,
} from '@shared/api/planning'
import {
  PendingNotice,
  PickerField,
  displayMoney,
  useDirectory,
  usePlanningCan,
  certificateOptions,
  towerOptions,
  unitOptions,
} from '@shared/planning'

const NEEDS_REASON = new Set(['return', 'reject'])

/**
 * Billing from a certified milestone. Preview first (included and excluded rows, what was already
 * billed, the new amount); creating a batch pins the preview's digest, and issuing needs the batch
 * to be approved and the digest to still match. Never uses the legacy "complete stage" shortcut,
 * which can invoice as a side effect.
 */
export default function BillingTab({ projectId }: { projectId: string }) {
  const toast = useToast()
  const can = usePlanningCan(projectId)
  const dir = useDirectory(projectId)
  const keys = useRef(new IntentKeys())
  const [f, setF] = useState({
    certificate_id: '',
    certificate_version: '1',
    kind: 'project',
    tower_id: '',
    unit_id: '',
  })
  const [preview, setPreview] = useState<BillingPreview | null>(null)
  const [batch, setBatch] = useState<BillingBatch | null>(null)
  const [state, setState] = useState<{
    busy: boolean
    error: string | null
    pending: boolean
    stale: boolean
  }>({ busy: false, error: null, pending: false, stale: false })
  const [acting, setActing] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const set = (k: keyof typeof f, v: string) => {
    setF((c) => ({ ...c, [k]: v }))
    setPreview(null)
  }

  const input: BillingInput | null =
    f.certificate_id &&
    /^[1-9]\d*$/.test(f.certificate_version) &&
    (f.kind !== 'tower' || f.tower_id) &&
    (f.kind !== 'unit' || f.unit_id)
      ? {
          certificate_id: f.certificate_id,
          certificate_version: Number(f.certificate_version),
          scope: {
            kind: f.kind as 'project',
            ...(f.kind === 'tower' ? { tower_id: f.tower_id } : {}),
            ...(f.kind === 'unit' ? { unit_id: f.unit_id } : {}),
          },
        }
      : null

  const guard = async (fn: () => Promise<void>) => {
    setState({ busy: true, error: null, pending: false, stale: false })
    try {
      await fn()
      setState((s) => ({ ...s, busy: false }))
    } catch (e) {
      setState({
        busy: false,
        error: isPending(e) || isStaleVersion(e) ? null : errorMessage(e),
        pending: isPending(e),
        stale: isStaleVersion(e),
      })
    }
  }
  const runPreview = () =>
    input &&
    guard(async () => {
      setPreview(await billing.preview(projectId, keys.current.keyFor('preview', input), input))
      setBatch(null)
    })
  const create = () =>
    preview &&
    guard(async () => {
      const body = { preview_id: preview.preview_id, source_digest: preview.source_digest }
      setBatch(await billing.create(projectId, keys.current.keyFor('batch', body), body))
      toast('Billing batch created')
    })
  const act = (action: 'submit' | 'return' | 'approve' | 'issue' | 'reject', why = '') =>
    batch &&
    guard(async () => {
      const body = {
        action,
        expected_version: batch.version,
        source_digest: batch.source_digest,
        ...(why ? { reason: why.trim() } : {}),
        ...(['approve', 'return', 'reject'].includes(action) && batch.approval_request_id
          ? { approval_request_id: batch.approval_request_id }
          : {}),
      }
      setBatch(
        await billing.act(
          projectId,
          keys.current.keyFor(`${batch.id}:${action}`, body),
          batch.id,
          body,
        ),
      )
      keys.current.settle(`${batch.id}:${action}`)
      setActing(null)
      setReason('')
      toast('Done')
    })

  const lines: BillingLine[] = batch?.lines ?? preview?.lines ?? []
  const exclusions = batch?.exclusions ?? preview?.exclusions ?? []
  const currency = batch?.currency ?? preview?.currency ?? 'INR'
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <h2 className="text-subheading">Bill from a certificate</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <PickerField
            label="Certificate"
            required
            value={f.certificate_id}
            onChange={(id, o) => {
              setF((c) => ({
                ...c,
                certificate_id: id,
                certificate_version: String(o?.meta?.version ?? '1'),
                kind: String(o?.meta?.kind ?? c.kind),
                tower_id: String(o?.meta?.tower_id ?? ''),
                unit_id: String(o?.meta?.unit_id ?? ''),
              }))
              setPreview(null)
            }}
            load={certificateOptions(projectId)}
            placeholder="Search by reference"
          />
          <FormField label="Scope">
            <Select
              options={['project', 'tower', 'unit']}
              value={f.kind}
              onChange={(e) => set('kind', e.target.value)}
            />
          </FormField>
          {f.kind === 'tower' && (
            <PickerField
              label="Tower"
              required
              value={f.tower_id}
              onChange={(id) => set('tower_id', id)}
              load={towerOptions(projectId)}
            />
          )}
          {f.kind === 'unit' && (
            <PickerField
              label="Unit"
              required
              value={f.unit_id}
              onChange={(id) => set('unit_id', id)}
              load={unitOptions(projectId)}
              placeholder="Search by unit number"
            />
          )}
        </div>
        <div className="mt-3">
          <Button variant="primary" disabled={!input || state.busy} onClick={runPreview}>
            Preview billing
          </Button>
        </div>
      </Card>
      {state.pending && (
        <PendingNotice
          what="Billing"
          operations={['previewBilling', 'createBillingBatch', 'actBilling']}
        />
      )}
      {state.error && (
        <p role="alert" className="text-body text-danger">
          {state.error}
        </p>
      )}
      {state.stale && (
        <p role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-body">
          The certificate, agreements or batch changed since this preview. Run the preview again
          before continuing.
        </p>
      )}
      {(preview || batch) && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatTile
              label="New billing"
              value={displayMoney(batch?.total ?? preview?.total, currency)}
            />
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
            <p
              key={i}
              role="status"
              className="rounded-control bg-warning-soft px-3 py-2 text-caption"
            >
              Excluded: {x.message}
            </p>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            {!batch && (
              <Button variant="primary" disabled={state.busy} onClick={create}>
                Create batch for review
              </Button>
            )}
            {batch && (
              <>
                <Badge
                  tone={
                    batch.status === 'issued'
                      ? 'success'
                      : batch.status === 'partial' || batch.status === 'failed'
                        ? 'danger'
                        : 'info'
                  }
                >
                  {batch.status}
                </Badge>
                {batch.allowed_actions
                  .filter((a) => can(actionPermission('billing', a)))
                  .map((a) => (
                    <Button
                      key={a}
                      size="sm"
                      variant={a === 'issue' ? 'primary' : 'outline'}
                      disabled={state.busy}
                      onClick={() => (NEEDS_REASON.has(a) ? setActing(a) : void act(a as 'submit'))}
                    >
                      {a === 'issue' ? 'Issue invoices' : a}
                    </Button>
                  ))}
              </>
            )}
          </div>
          {batch?.status === 'partial' && (
            <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body">
              Some rows were not issued. The rows with an invoice link are done; the others show why
              they stopped. Issuing again continues only the remaining rows.
            </p>
          )}
        </>
      )}
      <Modal
        open={acting !== null}
        onClose={() => setActing(null)}
        title={`${acting ?? ''} batch`}
        footer={
          <>
            <Button onClick={() => setActing(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={reason.trim().length < 3}
              onClick={() => acting && act(acting as 'return', reason)}
            >
              Confirm
            </Button>
          </>
        }
      >
        <FormField label="Reason (3–300 characters)" required>
          <Textarea maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
      </Modal>
    </div>
  )
}
