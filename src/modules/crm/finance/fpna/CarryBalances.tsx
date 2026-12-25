import { useState } from 'react'
import { Badge, Button, DataTable, FormField, Input, Textarea } from '@shared/components'
import { getSessionUser } from '@shared/auth/session'
import { ApiError } from '@shared/api/client'
import ActionDialog from '../spcf/ActionDialog'
import { fpna, type rc4_3_2 } from '@shared/api/planning'
import { NamedSelect } from '@shared/planning'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import { useLabels } from './lookupApi'
import Rc432Boundary from './Rc432Boundary'
import { Money, Panel } from './ui'
import { daysLeft, effectiveStatus } from './unusedModel'

type Balance = rc4_3_2.Rc432CarryBalance
const STATUS: Record<
  Balance['expiry_status'],
  { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  active: { label: 'Valid', tone: 'success' },
  expiring_soon: { label: 'Expiring soon', tone: 'warning' },
  expired: { label: 'Expired: only surrender', tone: 'danger' },
  closed: { label: 'Closed', tone: 'neutral' },
}

/**
 * Carried budget and its validity. A carry under a policy with an expiry is valid until the end of its last month; after that the unused
 * remainder is frozen: it may only be surrendered, never spent or carried again, unless a later expiry is requested and independently approved. A frozen
 * amount is budget authority that can no longer be used. It is not a payment and not expenditure.
 */
export default function CarryBalances({ planId }: { planId: string }) {
  const { projectId, can } = useFpna()
  const [asking, setAsking] = useState<Balance | null>(null)
  const [deciding, setDeciding] = useState<{
    ext: rc4_3_2.Rc432CarryExtension
    action: 'approve' | 'reject'
  } | null>(null)
  const me = getSessionUser()?.id
  const labels = useLabels()
  const [status, setStatus] = useState('')
  const q = useRc2Query(`fpna-carry:${projectId}:${planId}:${status}`, () =>
    fpna.carryBalances.list(projectId, { ...(status ? { status } : {}), limit: 100 }),
  )
  return (
    <Panel title="Carried budget and its validity">
      <p className="mb-3 text-caption text-foreground-muted">
        Expired amounts are frozen budget authority, not cash paid and not expenditure. Only
        surrender is offered once a balance has expired. A later expiry date can be asked for only
        before it expires, and a different person approves it; expired authority is never revived.
      </p>
      <div className="mb-3 max-w-xs">
        <FormField label="Validity">
          <NamedSelect
            options={[
              { id: '', label: 'All' },
              { id: 'active', label: 'Valid' },
              { id: 'expiring_soon', label: 'Expiring soon' },
              { id: 'expired', label: 'Expired' },
              { id: 'closed', label: 'Closed' },
            ]}
            value={status}
            onChange={setStatus}
          />
        </FormField>
      </div>
      <Rc432Boundary
        query={q}
        what="Carried budget"
        operations={['rc432ListCarryBalances']}
        isEmpty={(d) => d.items.filter((b) => b.plan_id === planId).length === 0}
        emptyTitle="No carried budget with a validity period"
        emptyHint="A carry has a validity only when the unused-budget policy sets an expiry."
      >
        {(d) => (
          <DataTable
            embedded
            rowKey={(b) => b.id}
            rows={d.items.filter((b) => b.plan_id === planId)}
            columns={[
              {
                id: 'l',
                header: 'Line',
                render: (b: Balance) => labels(b.department_id ?? ''),
              },
              {
                id: 'p',
                header: 'Carried from → to',
                render: (b: Balance) => `${b.source_month} → ${b.destination_month}`,
              },
              {
                id: 'o',
                header: 'Original eligible amount',
                render: (b: Balance) => <Money value={b.original_allocation} />,
              },
              {
                id: 'c',
                header: 'Carried',
                render: (b: Balance) => <Money value={b.carried_amount} />,
              },
              {
                id: 'u',
                header: 'Used',
                render: (b: Balance) => <Money value={b.consumed_amount} />,
              },
              {
                id: 'r',
                header: 'Reserved',
                render: (b: Balance) => <Money value={b.reserved_amount} />,
              },
              {
                id: 'a',
                header: 'Remaining',
                render: (b: Balance) => <Money value={b.remaining_carried_balance} />,
              },
              {
                id: 'e',
                header: 'Valid until',
                render: (b: Balance) => {
                  const n = daysLeft(b.expiry_date)
                  return `${b.expiry_date} (${n >= 0 ? `${n} day${n === 1 ? '' : 's'} left` : 'passed'})${
                    b.original_expiry_date && b.original_expiry_date !== b.expiry_date
                      ? `, originally ${b.original_expiry_date}`
                      : ''
                  }`
                },
              },
              {
                id: 'f',
                header: 'Expired (frozen)',
                render: (b: Balance) => <Money value={b.frozen_amount} />,
              },
              {
                id: 's',
                header: 'Status',
                render: (b: Balance) => (
                  <Badge tone={STATUS[effectiveStatus(b)].tone}>
                    {STATUS[effectiveStatus(b)].label}
                  </Badge>
                ),
              },
              {
                id: 'ext',
                header: 'Expiry extension',
                render: (b: Balance) => (
                  <div className="flex flex-col gap-1">
                    {(b.extensions ?? []).map((x) => (
                      <div key={x.id} className="flex flex-wrap items-center gap-1">
                        <Badge
                          tone={
                            x.status === 'approved'
                              ? 'success'
                              : x.status === 'rejected'
                                ? 'danger'
                                : 'warning'
                          }
                        >
                          {x.status}
                        </Badge>
                        <span>
                          to {x.to_expires_on}: {x.reason}
                        </span>
                        {x.status === 'pending' && x.requested_by === me && (
                          <span className="text-caption text-foreground-muted">
                            Asked by you: a different person decides it.
                          </span>
                        )}
                        {x.status === 'pending' &&
                          effectiveStatus(b) === 'expired' &&
                          x.requested_by !== me && (
                            <span className="text-caption text-danger">
                              The balance has expired, so the server refuses an approval (expired
                              authority is never revived). It can only be rejected.
                            </span>
                          )}
                        {x.status === 'pending' &&
                          can('fpna_budget:act') &&
                          x.requested_by !== me &&
                          (effectiveStatus(b) === 'expired'
                            ? (['reject'] as const)
                            : (['approve', 'reject'] as const)
                          ).map((a) => (
                            <Button
                              key={a}
                              size="sm"
                              variant="outline"
                              onClick={() => setDeciding({ ext: x, action: a })}
                            >
                              {a === 'approve' ? 'Approve extension' : 'Reject extension'}
                            </Button>
                          ))}
                      </div>
                    ))}
                    {can('fpna_budget:edit') &&
                      !['closed', 'expired'].includes(effectiveStatus(b)) &&
                      !(b.extensions ?? []).some((x) => x.status === 'pending') && (
                        <div>
                          <Button size="sm" variant="outline" onClick={() => setAsking(b)}>
                            Ask for a later expiry
                          </Button>
                        </div>
                      )}
                  </div>
                ),
              },
              {
                id: 'x',
                header: 'Available action',
                render: (b: Balance) =>
                  effectiveStatus(b) === 'expired'
                    ? 'Surrender only'
                    : b.expiry_status === 'closed'
                      ? 'None'
                      : 'Use, carry or surrender (approval policy applies)',
              },
            ]}
          />
        )}
      </Rc432Boundary>
      {asking && (
        <ExtendDialog
          balance={asking}
          onClose={() => setAsking(null)}
          onDone={() => {
            setAsking(null)
            q.reload()
          }}
        />
      )}
      {deciding && (
        <DecideDialog
          ext={deciding.ext}
          action={deciding.action}
          onClose={() => setDeciding(null)}
          onDone={() => {
            setDeciding(null)
            q.reload()
          }}
        />
      )}
    </Panel>
  )
}

/**
 * The server's refusals of an extension, said plainly: after expiry the expiry wins and the request or approval is refused
 * with 409; the person who asked cannot decide it (403, independent approval). A stale version keeps its own message.
 */
async function refusalInWords<T>(p: Promise<T>): Promise<T> {
  try {
    return await p
  } catch (e) {
    if (e instanceof ApiError && e.status === 409 && !/stale|version/i.test(e.code))
      throw new ApiError(409, e.code, `Refused: ${e.message}`)
    if (e instanceof ApiError && e.status === 403)
      throw new ApiError(
        403,
        e.code,
        `${e.message} An extension needs an independent approval by a different person.`,
      )
    throw e
  }
}

function ExtendDialog({
  balance,
  onClose,
  onDone,
}: {
  balance: Balance
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useFpna()
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  const body: rc4_3_2.Rc432ExtensionRequest = { to_expires_on: to, reason: reason.trim() }
  return (
    <ActionDialog
      title="Ask for a later expiry"
      subtitle={`Now valid until ${balance.expiry_date}. A different person approves; nothing changes until then. If the balance expires first, the expiry wins and the extension is refused.`}
      intent={`carry-extend-${balance.id}-${to}`}
      body={body}
      canConfirm={Boolean(to) && to > balance.expiry_date && reason.trim().length >= 3}
      confirmLabel="Send the request"
      run={(key) => refusalInWords(fpna.carryExtensions.request(projectId, key, balance.id, body))}
      onClose={onClose}
      onDone={onDone}
    >
      <FormField label="New expiry date" required>
        <Input
          type="date"
          min={balance.expiry_date}
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
      </FormField>
      <FormField label="Reason" required>
        <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </ActionDialog>
  )
}

function DecideDialog({
  ext,
  action,
  onClose,
  onDone,
}: {
  ext: rc4_3_2.Rc432CarryExtension
  action: 'approve' | 'reject'
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useFpna()
  const [reason, setReason] = useState('')
  const body: rc4_3_2.Rc432ExtensionDecision = { action, reason: reason.trim() }
  return (
    <ActionDialog
      title={action === 'approve' ? 'Approve the expiry extension' : 'Reject the expiry extension'}
      subtitle={`From ${ext.from_expires_on} to ${ext.to_expires_on}. Requested reason: ${ext.reason}`}
      intent={`carry-extension-${action}-${ext.id}`}
      body={body}
      danger={action === 'reject'}
      canConfirm={reason.trim().length >= 3}
      run={(key) => refusalInWords(fpna.carryExtensions.decide(projectId, key, ext.id, body))}
      onClose={onClose}
      onDone={onDone}
    >
      <FormField label="Reason" required>
        <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </ActionDialog>
  )
}
