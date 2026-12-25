import { useState } from 'react'
import { Badge, Button, DataTable, FormField, Input, Textarea } from '@shared/components'
import { IntentKeys, fpna, moneyInput, type rc4, type rc4_3_2, type rc4_final_1 } from '@shared/api/planning'
import { NamedSelect, monthLabel } from '@shared/planning'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import { useLabels } from './lookupApi'
import { movementError } from './moveModel'
import Rc432Boundary from './Rc432Boundary'
import { SpansOthersNote, useDeptView } from './screens/planParts'
import { SPANS_OTHERS, previewKind } from './unusedModel'
import { Money, Panel } from './ui'

type Entry = rc4_3_2.Rc432LedgerEntry
const ENTRY: Record<Entry['entry'], string> = {
  retain: 'Retain (record only)',
  reserve: 'Reserve',
  surrender: 'Surrender to the pool',
  lapse: 'Lapse',
  pool_release: 'Released from the pool',
  carry_forward: 'Carry forward',
  redistribute: 'Redistribute',
}

/**
 * The central budget pool and the authority ledger. Surrendered authority is credited to the pool; releasing it back to a line is a
 * movement that a different person approves. The pool figures are the server's: nothing is added up here. Only people who may see every
 * department are shown it (the server refuses everyone else).
 *
 * The release preview comes from the same preview shape as the unused-budget actions. RC4 final.1 labels it `pool_release` (with
 * the deprecated `legacy_label: "surrender"`); earlier servers label it `surrender`. Here it is always a pool release, never a
 * surrender (`previewKind`): its available-before and -after are the pool's free amount.
 */
export default function BudgetPool({
  plan,
  rows,
}: {
  plan: rc4.Rc4Plan
  rows: readonly rc4.Rc4Use[]
}) {
  const { projectId, can } = useFpna()
  const { limited } = useDeptView()
  const labels = useLabels()
  const q = useRc2Query(
    `fpna-pool:${projectId}`,
    () => fpna.budgetPool.get(projectId, { limit: 50 }),
    !limited,
  )
  const keys = useState(() => new IntentKeys())[0]
  const [line, setLine] = useState('')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [preview, setPreview] = useState<rc4_final_1.Rc432UnusedPreview | null>(null)
  const [move, setMove] = useState<rc4.Rc4MovePreview | null>(null)
  const [saved, setSaved] = useState<rc4.Rc4Move | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const cells = rows.filter((r) => r.plan_id === plan.id)
  const row = cells.find((r) => `${r.line_key}:${r.month}` === line)
  const amt = moneyInput(amount)
  const input = (): rc4_3_2.Rc432PoolReleaseInput | null =>
    row && amt && reason.trim().length >= 3
      ? {
          plan_id: plan.id,
          line_key: row.line_key,
          month: row.month,
          amount: amt,
          reason: reason.trim(),
        }
      : null
  const reset = () => {
    setPreview(null)
    setMove(null)
    setSaved(null)
  }
  const run = async (step: 'preview' | 'save') => {
    const b = input()
    if (!b) return
    setBusy(true)
    setError(null)
    try {
      if (step === 'preview') {
        setMove(null)
        const pv = await fpna.budgetPool.releasePreview(
          projectId,
          keys.keyFor('pool-preview', b),
          b,
        )
        setPreview(pv)
        if (pv.valid && pv.data)
          setMove(
            await fpna.adjustments.preview(
              projectId,
              keys.keyFor('pool-move-preview', pv.data),
              pv.data,
            ),
          )
      } else if (move) {
        setSaved(
          await fpna.adjustments.create(projectId, keys.keyFor('pool-create', { d: move.digest }), {
            data: move.data,
            digest: move.digest,
          }),
        )
      }
    } catch (e) {
      setError(
        (e as { code?: string }).code === 'stale_preview'
          ? 'The budget or the pool changed since the preview. Preview again.'
          : movementError(e, limited),
      )
    } finally {
      setBusy(false)
    }
  }
  if (limited)
    return (
      <Panel title="Central budget pool and authority ledger">
        <p role="status" className="text-body text-foreground-muted">
          The central pool spans every department, so it is shown only to people who see every
          department.
        </p>
      </Panel>
    )
  const at = (list: readonly rc4.Rc4Use[] | undefined) =>
    row ? list?.find((r) => r.line_key === row.line_key && r.month === row.month) : undefined
  return (
    <Panel title="Central budget pool and authority ledger">
      <Rc432Boundary
        query={q}
        what="The central budget pool"
        operations={['rc432GetBudgetPool']}
        isEmpty={() => false}
      >
        {(d) => (
          <>
            <p className="mb-3 text-body">
              Pool balance <Money value={d.balance} /> · already asked for by pending releases{' '}
              <Money value={d.asked_for} /> · available to release <Money value={d.available} />.
              The pool is authority only; it is not cash.
            </p>
            <DataTable
              embedded
              rowKey={(e) => e.id}
              rows={d.entries}
              emptyMessage="Nothing has been surrendered to or released from the pool yet."
              columns={[
                { id: 'o', header: 'Date', render: (e: Entry) => e.on },
                { id: 'k', header: 'Entry', render: (e: Entry) => ENTRY[e.entry] },
                { id: 'a', header: 'Amount', render: (e: Entry) => <Money value={e.amount} /> },
                {
                  id: 'p',
                  header: 'Effect on the pool',
                  render: (e: Entry) => <Money value={e.pool_effect} />,
                },
                {
                  id: 'l',
                  header: 'Department and month',
                  render: (e: Entry) =>
                    `${e.department_id ? labels(e.department_id) : '—'} · ${e.month ? monthLabel(e.month) : '—'}`,
                },
                { id: 'r', header: 'Reason', render: (e: Entry) => e.reason },
              ]}
            />
          </>
        )}
      </Rc432Boundary>
      {can('fpna_budget:edit') && (
        <div className="mt-4 border-t border-line pt-3">
          <h3 className="mb-2 text-label font-medium">Release pooled authority to a line</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Line and month">
              <NamedSelect
                placeholder="Choose"
                options={cells.map((r) => ({
                  id: `${r.line_key}:${r.month}`,
                  label: `${labels(r.dimensions.department_id)} · ${labels(r.dimensions.category_id)} · ${monthLabel(r.month)}`,
                }))}
                value={line}
                onChange={(v) => {
                  setLine(v)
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
            <Button variant="primary" disabled={!input() || busy} onClick={() => run('preview')}>
              Preview
            </Button>
            <Button
              disabled={!preview?.valid || !move || !!saved || busy}
              onClick={() => run('save')}
            >
              Save as draft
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
            <div className="mt-2 flex flex-col gap-2 text-body" aria-label="Release preview">
              <p>
                <Badge tone={preview.valid ? 'success' : 'danger'}>
                  {preview.valid ? 'Allowed' : 'Not allowed'}
                </Badge>{' '}
                {previewKind(preview, 'pool') === 'pool_release' && 'Pool release (not a surrender)'} · Cash
                effect:{' '}
                {preview.no_cash_effect ? 'none' : 'not confirmed by the server'}
              </p>
              <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="flex flex-col gap-[2px] rounded-control border border-line p-2">
                  <dt className="text-caption text-foreground-muted">Pool available to release</dt>
                  <dd>
                    <Money value={preview.available_before} /> →{' '}
                    <Money value={preview.pool_after ?? preview.available_after} strong />
                  </dd>
                </div>
                <div className="flex flex-col gap-[2px] rounded-control border border-line p-2">
                  <dt className="text-caption text-foreground-muted">Line revised authority</dt>
                  <dd>
                    <Money value={at(move?.before)?.revised ?? null} /> →{' '}
                    <Money value={at(move?.after)?.revised ?? null} strong />
                  </dd>
                </div>
                <div className="flex flex-col gap-[2px] rounded-control border border-line p-2">
                  <dt className="text-caption text-foreground-muted">Line available</dt>
                  <dd>
                    <Money value={at(move?.before)?.available ?? null} /> →{' '}
                    <Money value={at(move?.after)?.available ?? null} strong />
                  </dd>
                </div>
              </dl>
              {preview.data && (
                <p className="text-caption text-foreground-muted">
                  Change to this budget's annual authority from outside (external change):{' '}
                  <Money value={preview.data.authority_delta} />. It applies only once a different
                  person approves the release.
                </p>
              )}
              {move?.warnings.map((w) => (
                <p key={w} className="text-caption text-warning">
                  {w}
                </p>
              ))}
              {preview.blockers.map((b) => (
                <span key={b} className="block text-danger">
                  {b}
                </span>
              ))}
            </div>
          )}
          {saved && (
            <p className="mt-2 text-body">
              <Badge tone="info">{saved.status}</Badge> Pool release saved as a draft. A different
              person decides it under Movements.
            </p>
          )}
        </div>
      )}
    </Panel>
  )
}
