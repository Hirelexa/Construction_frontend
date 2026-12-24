import { useRef, useState } from 'react'
import { Badge, Button, FormField, Input, Textarea } from '@shared/components'
import { IntentKeys, fpna, moneyInput, type rc4, type rc4_3_2 } from '@shared/api/planning'
import { NamedSelect, displayMoney } from '@shared/planning'
import { errorMessage } from '@shared/api/client'
import ActionDialog from '../spcf/ActionDialog'
import { useFpna } from './fpnaState'
import { useLabels } from './lookupApi'
import { Money, Panel } from './ui'

/**
 * Retain, reserve, surrender or lapse unused budget (RC4.3.2). Retain is a record only; reserve holds the amount inside the budget;
 * surrender credits the central pool; lapse removes the authority without crediting the pool. None of them moves cash, creates a bank
 * transaction or touches consumed, committed or reserved amounts: the server checks the
 * amount against what is transferable and against the active unused-budget policy, and a different person approves it. The
 * preview shows the available balance before and after and what blocks it.
 */
export default function UnusedActions({
  plan,
  rows,
}: {
  plan: rc4.Rc4Plan
  rows: readonly rc4.Rc4Use[]
}) {
  const { projectId } = useFpna()
  const labels = useLabels()
  const keys = useState(() => new IntentKeys())[0]
  const candidates = rows.filter(
    (r) => r.plan_id === plan.id && !r.transferable.startsWith('-') && r.transferable !== '0.00',
  )
  const [line, setLine] = useState('')
  const [kind, setKind] = useState<'retain' | 'reserve' | 'surrender' | 'lapse'>('retain')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [preview, setPreview] = useState<rc4_3_2.Rc432UnusedPreview | null>(null)
  const [created, setCreated] = useState<rc4.Rc4Move | null>(null)
  const [recorded, setRecorded] = useState<rc4_3_2.Rc432LedgerEntry | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [deciding, setDeciding] = useState<string | null>(null)
  const row = candidates.find((r) => `${r.line_key}:${r.month}` === line)
  const amt = moneyInput(amount)
  const body = (): rc4_3_2.Rc432UnusedInput | null =>
    row && amt && reason.trim().length >= 3
      ? {
          plan_id: plan.id,
          line_key: row.line_key,
          month: row.month,
          kind,
          amount: amt,
          reason: reason.trim(),
        }
      : null
  const reset = () => {
    setPreview(null)
    setCreated(null)
    setRecorded(null)
  }
  const doPreview = async () => {
    const b = body()
    if (!b) return
    setBusy(true)
    setError(null)
    try {
      setPreview(await fpna.unused.preview(projectId, keys.keyFor('unused-preview', b), b))
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const doCreate = async () => {
    const b = body()
    if (!b || !preview) return
    setBusy(true)
    setError(null)
    try {
      if (preview.effect === 'record_only' || !preview.data) {
        // A retain is recorded, not moved: there is no adjustment and nothing to approve.
        setRecorded(await fpna.unused.retain(projectId, keys.keyFor('unused-retain', b), b))
        return
      }
      // The ready movement the server returned is carried by the ordinary adjustment operations; its digest comes from the
      // adjustment preview.
      const move = await fpna.adjustments.preview(
        projectId,
        keys.keyFor('unused-move-preview', preview.data),
        preview.data,
      )
      setCreated(
        await fpna.adjustments.create(projectId, keys.keyFor('unused-create', { d: move.digest }), {
          data: move.data,
          digest: move.digest,
        }),
      )
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel title="Retain, reserve, surrender or lapse unused budget">
      <p className="mb-3 text-caption text-foreground-muted">
        No money moves and no bank transaction is created. Retain records that the unused amount is
        kept, with a reason, and changes nothing. Reserve holds it in a reserve inside this budget
        (annual budget unchanged, needs approval). Surrender gives it to the central budget pool
        (this budget's annual authority falls and the pool rises, needs approval). Lapse lets it
        expire out of the budget (annual authority falls, nothing is credited to the pool, needs
        approval). The amount cannot exceed what is transferable, and a different person approves a
        movement.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label="Line and month">
          <NamedSelect
            placeholder="Choose"
            options={candidates.map((r) => ({
              id: `${r.line_key}:${r.month}`,
              label: `${labels(r.dimensions.department_id)} · ${labels(r.dimensions.category_id)} · ${r.month} (transferable ${displayMoney(r.transferable)})`,
            }))}
            value={line}
            onChange={(v) => {
              setLine(v)
              reset()
            }}
          />
        </FormField>
        <FormField label="Action">
          <NamedSelect
            options={[
              { id: 'retain', label: 'Retain (record only)' },
              { id: 'reserve', label: 'Reserve (hold in reserve)' },
              { id: 'surrender', label: 'Surrender (to the central pool)' },
              { id: 'lapse', label: 'Lapse (expire)' },
            ]}
            value={kind}
            onChange={(v) => {
              setKind(v as typeof kind)
              reset()
            }}
          />
        </FormField>
        <FormField label="Amount (₹)" required>
          <Input
            inputMode="decimal"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value.trim())
              reset()
            }}
          />
        </FormField>
      </div>
      <FormField label="Reason" required>
        <Textarea
          maxLength={1000}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value)
            reset()
          }}
        />
      </FormField>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" disabled={!body() || busy} onClick={doPreview}>
          Preview
        </Button>
        <Button disabled={!preview?.valid || !!created || !!recorded || busy} onClick={doCreate}>
          {kind === 'retain' ? 'Record the retain' : 'Save as draft'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
      {preview && (
        <div className="mt-3 flex flex-col gap-1 text-body" aria-label="Preview">
          <p>
            <Badge tone={preview.valid ? 'success' : 'danger'}>
              {preview.valid ? 'Allowed' : 'Not allowed'}
            </Badge>{' '}
            Available before <Money value={preview.available_before} /> · after{' '}
            <Money value={preview.available_after} /> · Cash effect:{' '}
            {preview.no_cash_effect ? 'none' : 'not confirmed by the server'}
          </p>
          <p className="text-caption text-foreground-muted">
            {preview.effect === 'record_only'
              ? 'Record only: no movement, no change to any balance.'
              : preview.data && (
                  <>
                    {preview.label ? `${labelOf(preview.label)}: ` : ''}annual budget authority{' '}
                    {preview.data.authority_delta === '0.00' ? (
                      'unchanged'
                    ) : (
                      <>
                        changes by <Money value={preview.data.authority_delta} />
                      </>
                    )}{' '}
                    · held in reserve inside this budget:{' '}
                    <Money value={preview.data.reserve_delta} />
                  </>
                )}
            {preview.pool_after != null && (
              <>
                {' '}
                · central pool after: <Money value={preview.pool_after} />
              </>
            )}
          </p>
          {preview.blockers.length > 0 && (
            <ul className="list-disc pl-5 text-danger">
              {preview.blockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {recorded && (
        <p className="mt-3 text-body" aria-label="Recorded retain">
          <Badge tone="success">Recorded</Badge> Retain of <Money value={recorded.amount} /> is on
          the authority ledger. Nothing was moved.
        </p>
      )}
      {created && (
        <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Saved adjustment">
          <Badge tone="info">{created.status}</Badge>
          <span className="text-body">
            {preview?.label
              ? preview.label.charAt(0).toUpperCase() + preview.label.slice(1)
              : 'Movement'}{' '}
            saved as a draft.
          </span>
          {created.actions.map((a) => (
            <Button key={a} size="sm" variant="outline" onClick={() => setDeciding(a)}>
              {a.charAt(0).toUpperCase() + a.slice(1)}
            </Button>
          ))}
        </div>
      )}
      {created && deciding && (
        <UnusedDecide
          item={created}
          action={deciding}
          onClose={() => setDeciding(null)}
          onDone={(next) => {
            setDeciding(null)
            setCreated(next)
          }}
        />
      )}
    </Panel>
  )
}

const labelOf = (l: string) => l.charAt(0).toUpperCase() + l.slice(1)

function UnusedDecide({
  item,
  action,
  onClose,
  onDone,
}: {
  item: rc4.Rc4Move
  action: string
  onClose: () => void
  onDone: (next: rc4.Rc4Move) => void
}) {
  const { projectId } = useFpna()
  const [reason, setReason] = useState('')
  const body: rc4.Rc4Decision = {
    action: action as rc4.Rc4Decision['action'],
    expected_version: item.version,
    reason: reason.trim(),
  }
  const result = useRef<rc4.Rc4Move | null>(null)
  return (
    <ActionDialog
      title={action.charAt(0).toUpperCase() + action.slice(1)}
      intent={`unused-${action}-${item.id}-${item.version}`}
      body={body}
      danger={action === 'reject' || action === 'cancel'}
      canConfirm={reason.trim().length >= 3}
      run={async (key) => {
        const next = await fpna.adjustments.act(projectId, key, item.id, body)
        result.current = next
        return next
      }}
      onClose={onClose}
      onDone={() => (result.current ? onDone(result.current) : onClose())}
    >
      <FormField label="Reason" required>
        <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </ActionDialog>
  )
}
