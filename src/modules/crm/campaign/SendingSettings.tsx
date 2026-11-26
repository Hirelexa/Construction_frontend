import { useState } from 'react'
import { ApiError, errorMessage } from '@shared/api/client'
import {
  getOutreachSettings,
  parseCost,
  saveOutreachSettings,
  type CostChannel,
  type OutreachSettings,
} from '@shared/api/campaignContent'
import { OUTREACH_CHANNELS } from '@shared/api/outreach'
import { useAsync } from '@shared/api/useAsync'
import { Button, Card, Checkbox, FormField, Input, useToast } from '@shared/components'
import { fmtDay } from '@shared/utils/format'

type Props = { projectId: string; canEdit: boolean }

const COST_LABEL: Record<CostChannel, string> = {
  whatsapp: 'Cost per WhatsApp message (₹)',
  sms: 'Cost per SMS (₹)',
  email: 'Cost per email (₹)',
  call: 'Cost per AI call (₹)',
}

/** Whether templates need a second person's approval, and what one message costs per channel. */
export default function SendingSettings({ projectId, canEdit }: Props) {
  const [rev, setRev] = useState(0)
  const loaded = useAsync(`outreach-settings:${projectId}:${rev}`, () =>
    getOutreachSettings(projectId),
  )
  return (
    <section aria-label="Sending settings" className="flex flex-col gap-3">
      <div>
        <h2 className="text-subheading">Sending settings</h2>
        <p className="text-caption text-foreground-muted">
          Approval makes a second person check each new or changed template before it can be sent.
          The costs give an estimate before a campaign starts.
        </p>
      </div>
      <Card>
        {loaded.error && !loaded.data ? (
          <p className="text-caption text-danger">{errorMessage(loaded.error)}</p>
        ) : !loaded.data ? (
          <p role="status" className="text-caption text-foreground-muted">
            Loading settings…
          </p>
        ) : (
          <SettingsForm
            key={`${loaded.data.version}:${rev}`}
            projectId={projectId}
            settings={loaded.data}
            canEdit={canEdit}
            reload={() => setRev((r) => r + 1)}
          />
        )}
      </Card>
    </section>
  )
}

function SettingsForm({
  projectId,
  settings,
  canEdit,
  reload,
}: {
  projectId: string
  settings: OutreachSettings
  canEdit: boolean
  reload: () => void
}) {
  const toast = useToast()
  const [approval, setApproval] = useState(settings.approvalRequired)
  const [costs, setCosts] = useState<Record<CostChannel, string>>({
    whatsapp: settings.costs.whatsapp ?? '',
    sms: settings.costs.sms ?? '',
    email: settings.costs.email ?? '',
    call: settings.costs.call ?? '',
  })
  const [error, setError] = useState('')
  const [stale, setStale] = useState(false)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    const parsed = {} as Record<CostChannel, string | null>
    for (const c of OUTREACH_CHANNELS) {
      const r = parseCost(costs[c.id])
      if ('error' in r) return setError(`${COST_LABEL[c.id]}: ${r.error}`)
      parsed[c.id] = r.value
    }
    setBusy(true)
    setError('')
    try {
      await saveOutreachSettings(projectId, {
        version: settings.version,
        approvalRequired: approval,
        costs: parsed,
      })
      toast('Sending settings saved')
      reload()
    } catch (e) {
      setError(errorMessage(e))
      setStale(e instanceof ApiError && e.status === 409)
      setBusy(false)
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <Checkbox
        aria-label="Templates need approval"
        label="Templates need approval before they can be sent"
        checked={approval}
        disabled={!canEdit}
        onChange={(e) => setApproval(e.target.checked)}
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {OUTREACH_CHANNELS.map((c) => (
          <FormField key={c.id} label={COST_LABEL[c.id]}>
            <Input
              aria-label={COST_LABEL[c.id]}
              inputMode="decimal"
              value={costs[c.id]}
              placeholder="Not recorded"
              disabled={!canEdit}
              onChange={(e) => setCosts({ ...costs, [c.id]: e.target.value })}
            />
          </FormField>
        ))}
      </div>
      <p className="text-caption text-foreground-muted">
        {settings.version === 0
          ? 'Never saved: no approval and no costs.'
          : `Saved ${settings.updatedAt ? fmtDay(settings.updatedAt) : ''}${settings.updatedByName ? ` by ${settings.updatedByName}` : ''}.`}{' '}
        Turning approval on does not change templates already approved.
      </p>
      {error && (
        <div className="flex flex-col gap-2">
          <p role="alert" className="text-caption text-danger">
            {error}
          </p>
          {stale && (
            <Button size="sm" className="self-start" onClick={reload}>
              Load the latest settings
            </Button>
          )}
        </div>
      )}
      {canEdit && (
        <Button type="submit" variant="primary" className="self-start" disabled={busy}>
          Save settings
        </Button>
      )}
    </form>
  )
}
