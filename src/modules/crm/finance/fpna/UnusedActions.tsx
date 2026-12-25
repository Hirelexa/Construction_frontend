import { useRef, useState } from 'react'
import { Badge, Button, FormField, Input, Textarea } from '@shared/components'
import { IntentKeys, fpna, moneyInput, type rc4, type rc4_3_2, type rc4_final_1 } from '@shared/api/planning'
import { NamedSelect, displayMoney, monthLabel } from '@shared/planning'
import ActionDialog from '../spcf/ActionDialog'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import { useLabels } from './lookupApi'
import { movementError } from './moveModel'
import { SpansOthersNote, useDeptView } from './screens/planParts'
import { SPANS_OTHERS, previewKind } from './unusedModel'
import { Money, Panel } from './ui'

type Kind = rc4_3_2.Rc432UnusedInput['kind']
const KIND_LABEL: Record<Kind, string> = {
  retain: 'Retain (record only)',
  reserve: 'Reserve (hold in reserve)',
  surrender: 'Surrender (to the central pool)',
  lapse: 'Lapse (expire)',
}

/**
 * Retain, reserve, surrender or lapse unused budget (RC4.3.2). Retain is a record only; reserve holds the amount inside the budget;
 * surrender credits the central pool; lapse removes the authority without crediting the pool. None of them moves cash, creates a bank
 * transaction or touches consumed, committed or reserved amounts: the server checks the amount against what is transferable and
 * against the active unused-budget policy, and a different person approves a movement. Before anything is saved the person sees
 * the server's before-and-after figures: the line's available amount and revised authority, the reserve, the change to annual
 * authority from outside the budget, and the central pool. Nothing is worked out here.
 */
export default function UnusedActions({
  plan,
  rows,
}: {
  plan: rc4.Rc4Plan
  rows: readonly rc4.Rc4Use[]
}) {
  const { projectId } = useFpna()
  const { limited } = useDeptView()
  const labels = useLabels()
  const keys = useState(() => new IntentKeys())[0]
  const candidates = rows.filter(
    (r) => r.plan_id === plan.id && !r.transferable.startsWith('-') && r.transferable !== '0.00',
  )
  // The pool balance now, for "before". The pool is shown only to people who see every department (a limited person gets 403).
  const pool = useRc2Query(
    `fpna-pool:${projectId}`,
    () => fpna.budgetPool.get(projectId, { limit: 50 }),
    !limited,
  )
  const [line, setLine] = useState('')
  const [kind, setKind] = useState<Kind>('retain')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [preview, setPreview] = useState<rc4_final_1.Rc432UnusedPreview | null>(null)
  const [move, setMove] = useState<rc4.Rc4MovePreview | null>(null)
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
    setMove(null)
    setCreated(null)
    setRecorded(null)
  }
  const doPreview = async () => {
    const b = body()
    if (!b) return
    setBusy(true)
    setError(null)
    setMove(null)
    try {
      const pv = await fpna.unused.preview(projectId, keys.keyFor('unused-preview', b), b)
      setPreview(pv)
      // A movement is also previewed as an adjustment, so the line's revised authority before and after is the server's.
      if (pv.valid && pv.effect !== 'record_only' && pv.data)
        setMove(
          await fpna.adjustments.preview(
            projectId,
            keys.keyFor('unused-move-preview', pv.data),
            pv.data,
          ),
        )
    } catch (e) {
      setError(movementError(e, limited))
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
      if (!move) return
      setCreated(
        await fpna.adjustments.create(projectId, keys.keyFor('unused-create', { d: move.digest }), {
          data: move.data,
          digest: move.digest,
        }),
      )
    } catch (e) {
      setError(
        (e as { code?: string }).code === 'stale_preview'
          ? 'The budget changed since the preview. Preview again.'
          : movementError(e, limited),
      )
    } finally {
      setBusy(false)
    }
  }
  const movement = preview?.effect !== 'record_only' && Boolean(preview?.data)
  const ready = Boolean(preview?.valid) && (!movement || Boolean(move))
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
              label: `${labels(r.dimensions.department_id)} · ${labels(r.dimensions.category_id)} · ${monthLabel(r.month)} (transferable ${displayMoney(r.transferable)})`,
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
            options={(Object.keys(KIND_LABEL) as Kind[]).map((k) => ({
              id: k,
              label: KIND_LABEL[k],
            }))}
            value={kind}
            onChange={(v) => {
              setKind(v as Kind)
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
        <Button disabled={!ready || !!created || !!recorded || busy} onClick={doCreate}>
          {kind === 'retain' ? 'Record the retain' : 'Save as draft'}
        </Button>
      </div>
      {error === SPANS_OTHERS ? (
        <div className="mt-2">
          <SpansOthersNote />
        </div>
      ) : (
        error && (
          <p role="alert" className="mt-2 text-danger">
            {error}
          </p>
        )
      )}
      {preview && (
        <Implications
          preview={preview}
          move={move}
          row={row}
          poolBefore={pool.status === 'ready' ? pool.data.balance : null}
          kindLabel={KIND_LABEL[kind]}
        />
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
          <span className="text-body">{KIND_LABEL[kind]} saved as a draft.</span>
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

/**
 * The financial implications of the previewed action, every figure from the server: the line's available amount (unused
 * preview), the line's revised authority (adjustment preview), the reserve and the annual authority change carried by the
 * movement, and the central pool before (pool balance now) and after (`pool_after`).
 */
function Implications({
  preview,
  move,
  row,
  poolBefore,
  kindLabel,
}: {
  preview: rc4_final_1.Rc432UnusedPreview
  move: rc4.Rc4MovePreview | null
  row: rc4.Rc4Use | undefined
  poolBefore: string | null
  kindLabel: string
}) {
  const recordOnly = preview.effect === 'record_only' || !preview.data
  const at = (list: readonly rc4.Rc4Use[] | undefined) =>
    row ? list?.find((r) => r.line_key === row.line_key && r.month === row.month) : undefined
  const before = at(move?.before)
  const after = at(move?.after)
  const authority = preview.data?.authority_delta ?? '0.00'
  const items: { label: string; before: string | null; after: string | null; note?: string }[] = [
    {
      label: 'Line available',
      before: preview.available_before,
      after: preview.available_after,
    },
    {
      label: 'Line revised authority',
      before: recordOnly ? (row?.revised ?? null) : (before?.revised ?? null),
      after: recordOnly ? (row?.revised ?? null) : (after?.revised ?? null),
      note: recordOnly ? 'unchanged: record only' : undefined,
    },
    {
      label: 'Central pool',
      before: poolBefore,
      after: preview.pool_after ?? null,
      note:
        poolBefore === null ? 'the pool is shown to people who see every department' : undefined,
    },
  ]
  return (
    <div className="mt-3 flex flex-col gap-2 text-body" aria-label="Preview">
      <p>
        <Badge tone={preview.valid ? 'success' : 'danger'}>
          {preview.valid ? 'Allowed' : 'Not allowed'}
        </Badge>{' '}
        {previewKind(preview, 'unused') === 'pool_release' ? 'Pool release' : kindLabel} ·
        transferable now <Money value={preview.transferable} /> · Cash effect:{' '}
        {preview.no_cash_effect ? 'none' : 'not confirmed by the server'}
      </p>
      <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {items.map((i) => (
          <div
            key={i.label}
            className="flex flex-col gap-[2px] rounded-control border border-line p-2"
          >
            <dt className="text-caption text-foreground-muted">{i.label}</dt>
            <dd>
              <Money value={i.before} /> → <Money value={i.after} strong />
              {i.note && <span className="block text-caption text-foreground-muted">{i.note}</span>}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-caption text-foreground-muted">
        {recordOnly ? (
          'Record only: no movement, no change to any balance.'
        ) : (
          <>
            Change to this budget's annual authority from outside (external change):{' '}
            {authority === '0.00' ? 'none' : <Money value={authority} />} · held in reserve inside
            this budget: <Money value={preview.data?.reserve_delta ?? '0.00'} />
          </>
        )}
      </p>
      {move?.warnings.map((w) => (
        <p key={w} className="text-caption text-warning">
          {w}
        </p>
      ))}
      {preview.blockers.length > 0 && (
        <ul className="list-disc pl-5 text-danger">
          {preview.blockers.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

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
