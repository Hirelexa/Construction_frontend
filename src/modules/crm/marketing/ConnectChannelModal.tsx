import { useState } from 'react'
import { Check, Copy, KeyRound, Link2, Unplug } from 'lucide-react'
import { Badge, Button, FormField, Input, Modal, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { createIntakeKey, revokeIntakeKey, type IntakeKeyCreated, type Row } from './api'
import { STATE_TONE } from './ui'

type CreatedKey = IntakeKeyCreated & { sourceId: string; sourceLabel: string }

export default function ConnectChannelModal({
  open,
  projectId,
  rows,
  canConnect,
  onClose,
  onChanged,
}: {
  open: boolean
  projectId: string
  rows: Row[]
  canConnect: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const toast = useToast()
  const [names, setNames] = useState<Record<string, string>>({})
  const [created, setCreated] = useState<CreatedKey | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const close = () => {
    if (busy) return
    setCreated(null)
    setError(null)
    onClose()
  }

  const connect = async (row: Row) => {
    if (!canConnect || !row.key || !row.isActive) return
    const name = (names[row.key] ?? `${row.label} integration`).trim()
    if (!name) {
      setError('Enter a name for this intake key.')
      return
    }
    setBusy(row.key)
    setError(null)
    try {
      const key = await createIntakeKey(projectId, row.key, name)
      setCreated({ ...key, sourceId: row.key, sourceLabel: row.label })
      onChanged()
      toast(`Intake key created for ${row.label}.`)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(null)
    }
  }

  const copyKey = async () => {
    if (!created) return
    try {
      await navigator.clipboard.writeText(created.key)
      toast('Intake key copied.')
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  const revoke = async () => {
    if (!created || !canConnect) return
    setBusy(created.sourceId)
    setError(null)
    try {
      await revokeIntakeKey(projectId, created.sourceId, created.id)
      setCreated(null)
      onChanged()
      toast('Intake key revoked.')
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(null)
    }
  }

  const channels = rows.filter(
    (row): row is Row & { key: string } => Boolean(row.key) && row.kind === 'digital',
  )

  return (
    <Modal
      closeOnBackdrop={created === null && !busy}
      open={open}
      title="Connect lead channels"
      subtitle="Create an intake key for one channel at a time. No external providers are enabled automatically."
      onClose={close}
      className="max-w-[720px]"
      footer={
        <Button onClick={close} disabled={Boolean(busy)}>
          Close
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="rounded-card border border-line bg-canvas px-4 py-3 text-caption text-foreground-muted">
          An active key lets a form or integration send leads into this project for the selected
          channel. Add the key to that system's configuration; creating the key does not connect an
          ad platform or enable a provider.
        </p>

        {error && (
          <p
            role="alert"
            className="rounded-card border border-danger/30 bg-danger/5 px-3 py-2 text-caption text-danger"
          >
            {error}
          </p>
        )}

        {created && (
          <section
            aria-label="New intake key"
            className="flex flex-col gap-3 rounded-card border border-brand/30 bg-pale p-4"
          >
            <div className="flex items-center gap-2 text-subheading">
              <KeyRound size={16} aria-hidden="true" />
              Key for {created.sourceLabel}
            </div>
            <p className="text-caption text-danger">
              Copy this key now. For security, it will not be shown again after you close this
              dialog.
            </p>
            <code className="block overflow-x-auto rounded-control border border-line bg-surface px-3 py-2 text-caption">
              {created.key}
            </code>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void copyKey()}>
                <Copy size={14} className="mr-2" /> Copy key
              </Button>
              <Button variant="danger" disabled={busy !== null} onClick={() => void revoke()}>
                <Unplug size={14} className="mr-2" /> Revoke key
              </Button>
            </div>
            <p className="text-caption text-foreground-muted">
              Configure the integration to send its lead data to the Construction OS lead intake
              endpoint at <code>/api/v1/intake/leads</code> using this value in the{' '}
              <code>X-Intake-Key</code> header.
            </p>
          </section>
        )}

        <div className="flex items-center justify-between">
          <h3 className="text-subheading">Digital lead channels</h3>
          <span className="text-caption text-foreground-muted">
            {
              channels.filter((row) => row.state === 'Connected' || row.key === created?.sourceId)
                .length
            }{' '}
            connected
          </span>
        </div>

        {channels.length === 0 ? (
          <p className="rounded-card border border-line px-4 py-5 text-center text-body text-foreground-muted">
            No digital lead channels are configured for this project.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {channels.map((row) => {
              const isConnected = row.state === 'Connected' || row.key === created?.sourceId
              const isBusy = busy === row.key
              return (
                <li key={row.key} className="rounded-card border border-line p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Link2 size={16} className="text-foreground-muted" aria-hidden="true" />
                      <span className="text-subheading">{row.label}</span>
                    </div>
                    <Badge tone={isConnected ? (STATE_TONE.Connected ?? 'success') : 'neutral'}>
                      {isConnected ? (
                        <>
                          <Check size={12} className="mr-1" /> Connected
                        </>
                      ) : (
                        (row.state ?? 'Not connected')
                      )}
                    </Badge>
                  </div>
                  {!row.isActive ? (
                    <p className="mt-2 text-caption text-foreground-muted">
                      This channel is inactive. Activate it in lead source settings before
                      connecting it.
                    </p>
                  ) : !isConnected && canConnect ? (
                    <div className="mt-3 flex flex-wrap items-end gap-2">
                      <FormField label={`Intake key name for ${row.label}`}>
                        <Input
                          value={names[row.key] ?? `${row.label} integration`}
                          maxLength={100}
                          onChange={(event) =>
                            setNames((current) => ({ ...current, [row.key]: event.target.value }))
                          }
                        />
                      </FormField>
                      <Button
                        variant="primary"
                        disabled={
                          isBusy ||
                          Boolean(created) ||
                          !(names[row.key] ?? `${row.label} integration`).trim()
                        }
                        onClick={() => void connect(row)}
                      >
                        {isBusy ? 'Creating…' : 'Create intake key'}
                      </Button>
                    </div>
                  ) : isConnected ? (
                    <p className="mt-2 text-caption text-foreground-muted">
                      An active intake key is set up for this channel.
                    </p>
                  ) : (
                    <p className="mt-2 text-caption text-foreground-muted">
                      You need Connect channels or Lead source management permission to create or
                      revoke intake keys.
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Modal>
  )
}
