import { useState } from 'react'
import { Button, Card, DataTable, FormField, Textarea } from '@shared/components'
import type { rc5 } from '@shared/api/planning'
import type { DocKind } from './api'
import { stamp } from './format'
import { useOptionLabel } from './OptionSelect'
import type { DraftState } from './useDraft'
import { AmountsGrid, ErrorNote, IssueList, Money } from './ui'

/**
 * The server's preview of a draft: amounts, blockers and review flags, per-line budget impact and authority before and after
 * (earmark, commitment, consumption and cash), with its expiry. Figures are the server's; an estimate shown while typing is
 * labelled as such elsewhere and never stands in for these.
 */
export function PreviewPanel({ preview }: { preview: rc5.Rc5Preview }) {
  const dept = useOptionLabel('department')
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-subheading font-semibold">Server preview</h2>
        <span className="text-caption text-foreground-muted">Valid until {stamp(preview.expires_at)}</span>
      </div>
      <div className="flex flex-col gap-4">
        <IssueList issues={preview.issues} />
        <AmountsGrid amounts={preview.amounts} />
        {preview.impact.length > 0 && (
          <section>
            <h3 className="mb-1 text-label font-semibold">Budget impact by line</h3>
            <DataTable
              embedded
              rowKey={(i) => i.line_key}
              rows={preview.impact}
              columns={[
                { id: 'l', header: 'Line', render: (i) => i.line_key.slice(0, 8) },
                { id: 'b', header: 'Budget available', render: (i) => <Money value={i.budget_available} /> },
                { id: 'p', header: 'This document', render: (i) => <Money value={i.proposed} /> },
                { id: 'r', header: 'Resulting available', render: (i) => <Money value={i.resulting_available} /> },
                {
                  id: 'w',
                  header: 'Warnings',
                  render: (i) => (i.warnings.length ? i.warnings.map((w) => w.message).join('; ') : '—'),
                },
              ]}
            />
          </section>
        )}
        <section>
          <h3 className="mb-1 text-label font-semibold">Authority before and after</h3>
          {preview.authority_changes.length === 0 ? (
            <p className="text-caption text-foreground-muted">No budget authority changes: this step has no financial effect.</p>
          ) : (
            <DataTable
              embedded
              rowKey={(a) => `${a.department_id}:${a.budget_line_key}`}
              rows={preview.authority_changes}
              columns={[
                { id: 'd', header: 'Department', render: (a) => dept(a.department_id) },
                { id: 'k', header: 'Budget line', render: (a) => a.budget_line_key.slice(0, 8) },
                { id: 'b', header: 'Available before', render: (a) => <Money value={a.available_before} /> },
                { id: 'e', header: 'Earmark', render: (a) => <Money value={a.earmark_delta} /> },
                { id: 'c', header: 'Commitment', render: (a) => <Money value={a.commitment_delta} /> },
                { id: 'u', header: 'Consumed', render: (a) => <Money value={a.consumption_delta} /> },
                { id: 'a', header: 'Available after', render: (a) => <Money value={a.available_after} strong /> },
                { id: 'x', header: 'Cash', render: (a) => <Money value={a.cash_delta} /> },
              ]}
            />
          )}
          <p className="mt-1 text-caption text-foreground-muted">
            A positive change increases the named bucket; a release shows as negative. Drafts reserve nothing until approved.
          </p>
        </section>
      </div>
    </Card>
  )
}

/**
 * Preview, then save, as two explicit steps. Saving is offered only while the preview still matches the draft, has not expired
 * and has no blocker. Revising needs a reason. A stale (409) draft asks for a reload instead.
 */
export function DraftFooter<K extends DocKind>({
  draft,
  revising,
  onSaved,
  onReload,
  saveLabel,
  canEdit,
}: {
  draft: DraftState<K>
  revising: boolean
  onSaved: (r: NonNullable<Awaited<ReturnType<DraftState<K>['save']>>>) => void
  onReload?: () => void
  saveLabel?: string
  /** The person holds the family's edit grant. */
  canEdit: boolean
}) {
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  if (!canEdit) return <p className="text-caption text-foreground-muted">Your role can view this but not prepare it.</p>
  const ready = Boolean(draft.preview) && !draft.expired && !draft.blocked && !draft.stale
  return (
    <div className="flex flex-col gap-3">
      {draft.preview && <PreviewPanel preview={draft.preview} />}
      <ErrorNote error={draft.error} />
      {draft.stale && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-control bg-warning-soft px-3 py-2 text-caption">
          The source changed since this was opened. Reload to see the current version, then preview again. What you entered is kept
          until you reload.
          {onReload && (
            <Button size="sm" onClick={onReload}>
              Reload
            </Button>
          )}
        </div>
      )}
      {draft.expired && <p role="alert" className="text-caption text-warning">The preview has expired. Preview again before saving.</p>}
      {revising && (
        <FormField label="Reason for this revision" required>
          <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
      )}
      {ready && (
        <label className="flex items-center gap-2 text-caption">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          I have checked the server preview above and want to save this draft.
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={draft.previewing || draft.saving} onClick={() => void draft.runPreview().then(() => setConfirmed(false))}>
          {draft.previewing ? 'Previewing…' : draft.preview ? 'Preview again' : 'Preview'}
        </Button>
        <Button
          variant="primary"
          disabled={!ready || !confirmed || draft.saving || (revising && reason.trim().length < 3)}
          onClick={async () => {
            const r = await draft.save(revising ? reason.trim() : undefined)
            if (r) {
              setConfirmed(false)
              onSaved(r as NonNullable<Awaited<ReturnType<DraftState<K>['save']>>>)
            }
          }}
        >
          {draft.saving ? 'Saving…' : (saveLabel ?? (revising ? 'Save revision' : 'Save draft'))}
        </Button>
      </div>
      {!draft.preview && !draft.stale && (
        <p className="text-caption text-foreground-muted">Saving needs a current server preview of exactly what is entered.</p>
      )}
    </div>
  )
}
