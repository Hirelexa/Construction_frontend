import { useState } from 'react'
import { Badge, Button, DataTable, FormField, Input, Textarea } from '@shared/components'
import { IntentKeys, fpna, moneyInput, type rc4, type rc4_3_2 } from '@shared/api/planning'
import { NamedSelect } from '@shared/planning'
import { errorMessage } from '@shared/api/client'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import { useLabels } from './lookupApi'
import Rc432Boundary from './Rc432Boundary'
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
 * movement that a different person approves. The pool figure is the server's: nothing is added up here. Only people who may see every
 * department are shown it.
 */
export default function BudgetPool({
  plan,
  rows,
}: {
  plan: rc4.Rc4Plan
  rows: readonly rc4.Rc4Use[]
}) {
  const { projectId, can } = useFpna()
  const labels = useLabels()
  const q = useRc2Query(`fpna-pool:${projectId}`, () =>
    fpna.budgetPool.get(projectId, { limit: 50 }),
  )
  const keys = useState(() => new IntentKeys())[0]
  const [line, setLine] = useState('')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [preview, setPreview] = useState<rc4_3_2.Rc432UnusedPreview | null>(null)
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
    setSaved(null)
  }
  const run = async (step: 'preview' | 'save') => {
    const b = input()
    if (!b) return
    setBusy(true)
    setError(null)
    try {
      if (step === 'preview') {
        setPreview(
          await fpna.budgetPool.releasePreview(projectId, keys.keyFor('pool-preview', b), b),
        )
      } else if (preview?.data) {
        const move = await fpna.adjustments.preview(
          projectId,
          keys.keyFor('pool-move-preview', preview.data),
          preview.data,
        )
        setSaved(
          await fpna.adjustments.create(projectId, keys.keyFor('pool-create', { d: move.digest }), {
            data: move.data,
            digest: move.digest,
          }),
        )
      }
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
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
              Pool balance <Money value={d.balance} /> · available to release{' '}
              <Money value={d.available} />. The pool is authority only; it is not cash.
            </p>
            <DataTable
              embedded
              rowKey={(e) => e.id}
              rows={d.entries}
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
                    `${e.department_id ? labels(e.department_id) : '—'} · ${e.month ?? '—'}`,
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
                  label: `${labels(r.dimensions.department_id)} · ${labels(r.dimensions.category_id)} · ${r.month}`,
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
              disabled={!preview?.valid || !preview.data || !!saved || busy}
              onClick={() => run('save')}
            >
              Save as draft
            </Button>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-danger">
              {error}
            </p>
          )}
          {preview && (
            <p className="mt-2 text-body" aria-label="Release preview">
              <Badge tone={preview.valid ? 'success' : 'danger'}>
                {preview.valid ? 'Allowed' : 'Not allowed'}
              </Badge>{' '}
              Line available before <Money value={preview.available_before} /> · after{' '}
              <Money value={preview.available_after} />
              {preview.pool_after != null && (
                <>
                  {' '}
                  · pool after <Money value={preview.pool_after} />
                </>
              )}
              {preview.blockers.map((b) => (
                <span key={b} className="block text-danger">
                  {b}
                </span>
              ))}
            </p>
          )}
          {saved && (
            <p className="mt-2 text-body">
              <Badge tone="info">{saved.status}</Badge> Saved as a draft. A different person decides
              it under Revision history.
            </p>
          )}
        </div>
      )}
    </Panel>
  )
}
