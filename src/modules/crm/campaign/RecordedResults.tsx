import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { ApiError, errorMessage } from '@shared/api/client'
import { updateCampaign, type CampaignDetail, type Recorded } from '@shared/api/campaigns'
import { Badge, Button, Card, FormField, Input, useToast } from '@shared/components'
import { inr, inrShort, parseRupees, pct } from '@shared/utils/format'
import { canRecord } from './campaignText'
import { count } from './rules'

type Props = {
  projectId: string
  campaign: CampaignDetail
  canEdit: boolean
  onSaved: () => void
  /** The server refused with a conflict: the page loads the campaign again. */
  onConflict: () => void
}

type Rate = { label: string; value: string; note: string }

/** Rates worked out from the recorded numbers and the automatic results, where they make sense. */
function ratesOf(c: CampaignDetail): Rate[] {
  const r = c.recorded
  const p = c.performance
  const out: Rate[] = []
  const percent = (part: number, whole: number) => `${pct(part, whole, 1)}%`
  if (r.sent && r.delivered !== null)
    out.push({
      label: 'Delivery rate',
      value: percent(r.delivered, r.sent),
      note: 'Delivered ÷ sent',
    })
  if (r.sent && r.responded !== null)
    out.push({
      label: 'Response rate',
      value: percent(r.responded, r.sent),
      note: 'Responded ÷ sent',
    })
  if (c.kind === 'acquisition') {
    // The spend entered by hand wins; otherwise the Marketing spend carrying the campaign name.
    const spend = r.actualSpend ?? p.trackedSpend
    const from = r.actualSpend !== null ? 'Actual spend' : 'Tracked spend'
    if (spend && p.people)
      out.push({ label: 'Cost per lead', value: inr(spend / p.people), note: `${from} ÷ leads` })
    if (spend && p.qualified)
      out.push({
        label: 'Cost per qualified lead',
        value: inr(spend / p.qualified),
        note: `${from} ÷ qualified leads`,
      })
  } else if (r.actualSpend && p.newQualified) {
    out.push({
      label: 'Cost per qualified lead',
      value: inr(r.actualSpend / p.newQualified),
      note: 'Actual spend ÷ leads qualified since start',
    })
  }
  return out
}

const COUNTS = [
  ['sent', 'Sent'],
  ['delivered', 'Delivered'],
  ['responded', 'Responded'],
] as const

const text = (n: number | null) => (n === null ? '' : String(n))

/** A whole number of at least 0, null when empty, NaN when it cannot be read. */
function whole(raw: string): number | null {
  const t = raw.trim()
  if (!t) return null
  return /^\d+$/.test(t) ? Number(t) : NaN
}

/**
 * Results entered by hand (sent, delivered, responded, actual spend) from the tools or team that ran
 * the campaign, and the rates worked out from them.
 */
export default function RecordedResults({
  projectId,
  campaign: c,
  canEdit,
  onSaved,
  onConflict,
}: Props) {
  const toast = useToast()
  const r = c.recorded
  const open = canRecord(c)
  const any =
    r.sent !== null || r.delivered !== null || r.responded !== null || r.actualSpend !== null
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ sent: '', delivered: '', responded: '', spend: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const rates = ratesOf(c)

  if (!open && !any) return null

  const startEditing = () => {
    setForm({
      sent: text(r.sent),
      delivered: text(r.delivered),
      responded: text(r.responded),
      spend: r.actualSpend ? r.actualSpend.toLocaleString('en-IN') : '',
    })
    setError('')
    setEditing(true)
  }

  const spend = parseRupees(form.spend)
  const save = async () => {
    const next: Recorded = {
      sent: whole(form.sent),
      delivered: whole(form.delivered),
      responded: whole(form.responded),
      actualSpend: spend,
    }
    const counts = [next.sent, next.delivered, next.responded]
    if (counts.some((n) => Number.isNaN(n))) return setError('Write the counts as whole numbers.')
    if (Number.isNaN(spend)) return setError('Write the spend like 50000, 2.4 L or 1.2 Cr.')
    if (next.sent !== null && next.delivered !== null && next.delivered > next.sent)
      return setError('Delivered cannot be more than sent.')
    if (next.delivered !== null && next.responded !== null && next.responded > next.delivered)
      return setError('Responded cannot be more than delivered.')
    setBusy(true)
    setError('')
    try {
      await updateCampaign(projectId, c.id, c.version, { recorded: next })
      toast('Results saved')
      setEditing(false)
      onSaved()
    } catch (e) {
      setError(errorMessage(e))
      if (e instanceof ApiError && e.status === 409) onConflict()
    } finally {
      setBusy(false)
    }
  }

  const figures: [string, string][] = [
    ['Sent', r.sent === null ? '—' : count(r.sent)],
    ['Delivered', r.delivered === null ? '—' : count(r.delivered)],
    ['Responded', r.responded === null ? '—' : count(r.responded)],
    ['Actual spend', r.actualSpend === null ? '—' : inrShort(r.actualSpend)],
  ]

  return (
    <Card role="region" aria-label="Recorded results" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 className="flex items-center gap-2 text-subheading text-foreground-ink">
            Recorded results <Badge tone="outline">Entered by hand</Badge>
          </h2>
          <p className="text-caption text-foreground-muted">
            Numbers from tools or teams outside the app. Messages sent from here are counted
            separately.
          </p>
        </div>
        {canEdit && open && !editing && (
          <Button size="sm" onClick={startEditing}>
            <Pencil size={14} className="mr-2" /> {any ? 'Edit results' : 'Enter results'}
          </Button>
        )}
      </div>

      {editing ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {COUNTS.map(([field, label]) => (
              <FormField key={field} label={label}>
                <Input
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  value={form[field]}
                  onChange={(e) => setForm((f) => ({ ...f, [field]: e.target.value }))}
                />
              </FormField>
            ))}
            <FormField label="Actual spend">
              <Input
                aria-label="Actual spend"
                placeholder="50000"
                value={form.spend}
                aria-invalid={Number.isNaN(spend) || undefined}
                onChange={(e) => setForm((f) => ({ ...f, spend: e.target.value }))}
              />
              {spend !== null && !Number.isNaN(spend) && (
                <span className="text-caption text-foreground-muted">{inrShort(spend)}</span>
              )}
            </FormField>
          </div>
          {error && (
            <p role="alert" className="text-caption text-danger">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" variant="primary" disabled={busy}>
              Save results
            </Button>
            <Button onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </form>
      ) : (
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {figures.map(([label, value]) => (
            <div key={label} className="flex flex-col">
              <dt className="text-caption text-foreground-muted">{label}</dt>
              <dd className="text-heading tabular-nums text-foreground-ink">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {rates.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <h3 className="text-label font-medium text-foreground-body">
            Worked out from these numbers
          </h3>
          <dl aria-label="Rates" className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {rates.map((rate) => (
              <div key={rate.label} className="flex flex-col">
                <dt className="text-caption text-foreground-muted">{rate.label}</dt>
                <dd className="text-heading tabular-nums text-foreground-ink">{rate.value}</dd>
                <dd className="text-caption text-foreground-muted">{rate.note}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </Card>
  )
}
