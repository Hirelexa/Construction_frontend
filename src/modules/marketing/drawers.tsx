import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  Drawer,
  FileDrop,
  FormField,
  Input,
  Modal,
  Select,
  Textarea,
  useToast,
} from '@shared/components'
import {
  addAsset,
  addChannel,
  addSpend,
  connectChannel,
  sendCampaign,
  useDataset,
} from '@shared/data/store'
import type { Asset } from '@shared/data/types'
import { fmtDay, fileSize, inr } from '@shared/utils/format'

type Props = { open: boolean; onClose: () => void }

/** Connect a digital source (mock) or add a new physical/offline channel. */
export function ConnectChannelDrawer({ open, onClose }: Props) {
  const d = useDataset()
  const toast = useToast()
  const [kind, setKind] = useState<'digital' | 'offline'>('digital')
  const [name, setName] = useState('')
  const available = d.channels.filter((c) => c.state === 'Not connected')

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Connect channel"
      subtitle="Bring leads in from another source. Physical sources are logged manually."
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <div className="flex gap-2">
        <Button
          variant={kind === 'digital' ? 'primary' : 'outline'}
          onClick={() => setKind('digital')}
        >
          Digital marketing
        </Button>
        <Button
          variant={kind === 'offline' ? 'primary' : 'outline'}
          onClick={() => setKind('offline')}
        >
          Physical marketing
        </Button>
      </div>
      {kind === 'digital' ? (
        <ul className="mt-4 flex flex-col gap-2">
          {available.map((c) => (
            <li
              key={c.id}
              className="flex items-center justify-between rounded-control border border-line px-3 py-2"
            >
              <span className="text-body">{c.name}</span>
              <Button
                onClick={() => {
                  connectChannel(c.id)
                  toast(`${c.name} connected`)
                }}
              >
                Connect
              </Button>
            </li>
          ))}
          {available.length === 0 && (
            <li className="text-body text-foreground-muted">
              Every available source is connected.
            </li>
          )}
        </ul>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          <FormField label="Channel name" required>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Radio, bus shelters, flyers"
            />
          </FormField>
          <Button
            variant="primary"
            disabled={!name.trim()}
            onClick={() => {
              addChannel(name.trim(), 'offline')
              toast(`${name.trim()} added`)
              setName('')
              onClose()
            }}
          >
            Add channel
          </Button>
        </div>
      )}
    </Drawer>
  )
}

/** Log marketing spend against a channel (feeds cost per lead and the P&L). */
export function AddSpendDrawer({ open, onClose }: Props) {
  const d = useDataset()
  const toast = useToast()
  const channels = d.channels.filter((c) => c.state !== 'Not connected')
  const [channelId, setChannelId] = useState('')
  const [date, setDate] = useState(d.today)
  const [campaign, setCampaign] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [file, setFile] = useState<string>()
  const value = Number(amount)
  const valid = channelId && value > 0 && campaign.trim()

  const reset = () => {
    setChannelId('')
    setCampaign('')
    setAmount('')
    setNote('')
    setFile(undefined)
  }
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Add spend"
      subtitle="Money paid out on a channel."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!valid}
            onClick={() => {
              addSpend({
                channelId,
                date,
                campaign: campaign.trim(),
                amount: value,
                source: file ? 'Invoice' : 'Manual',
                note,
              })
              toast(`${inr(value)} added`)
              reset()
              onClose()
            }}
          >
            Add spend
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Channel" required>
          <select
            aria-label="Channel"
            value={channelId}
            onChange={(e) => setChannelId(e.target.value)}
            className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input"
          >
            <option value="">Select channel</option>
            {channels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Date" required>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </FormField>
        <FormField label="Campaign" required>
          <Input
            value={campaign}
            onChange={(e) => setCampaign(e.target.value)}
            placeholder="e.g. Search · Cedar 3 BHK"
          />
        </FormField>
        <FormField label="Amount (₹)" required>
          <Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </FormField>
        <FormField label="Note">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
        </FormField>
        <FileDrop
          multiple={false}
          label={file ?? 'Attach invoice or receipt'}
          hint="PDF or image"
          onFiles={(f) => setFile(f[0].name)}
        />
      </div>
    </Drawer>
  )
}

/** Digital assets library: brochures, plans, images used in campaigns and owner documents. */
export function AssetsDrawer({ open, onClose }: Props) {
  const d = useDataset()
  const toast = useToast()
  const typeOf = (n: string): Asset['type'] =>
    /plan/i.test(n)
      ? 'Floor plan'
      : /price/i.test(n)
        ? 'Price list'
        : /brochure/i.test(n)
          ? 'Brochure'
          : /\.(png|jpe?g)$/i.test(n)
            ? 'Image'
            : 'Other'
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Digital assets"
      subtitle="Brochures, floor plans and images you can attach to campaigns."
    >
      <FileDrop
        hint="PDF, JPG or PNG"
        onFiles={(files) => {
          files.forEach((f) =>
            addAsset({
              name: f.name,
              type: typeOf(f.name),
              size: fileSize(f.size),
              addedAt: d.today,
            }),
          )
          toast(`${files.length} asset${files.length > 1 ? 's' : ''} added`)
        }}
      />
      <ul className="mt-4 flex flex-col gap-2">
        {d.assets.map((a) => (
          <li
            key={a.id}
            className="flex items-center justify-between rounded-control border border-line px-3 py-2"
          >
            <span>
              <span className="block text-body">{a.name}</span>
              <span className="block text-caption text-foreground-muted">
                {a.type} · {a.size} · {fmtDay(a.addedAt)}
              </span>
            </span>
            <Trash2 size={14} className="text-foreground-off" aria-hidden="true" />
          </li>
        ))}
      </ul>
    </Drawer>
  )
}

/** Bulk send wizard (UI only): audience, asset, preview, confirm. */
export function CampaignModal({ open, onClose }: Props) {
  const d = useDataset()
  const toast = useToast()
  const [name, setName] = useState('')
  const [audience, setAudience] = useState('All leads')
  const [assetId, setAssetId] = useState('')
  const [message, setMessage] = useState('')
  const audiences = [
    'All leads',
    ...d.channels
      .filter((c) => d.leads.some((l) => l.channelId === c.id))
      .map((c) => `${c.name} leads`),
  ]
  const recipients = d.leads.filter(
    (l) =>
      !l.duplicateOf &&
      l.stage !== 'Booked' &&
      (audience === 'All leads' ||
        `${d.channels.find((c) => c.id === l.channelId)?.name} leads` === audience),
  ).length
  const asset = d.assets.find((a) => a.id === assetId)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Bulk send"
      subtitle="Send an offer to a group of leads on WhatsApp."
      className="max-w-[640px]"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!name.trim() || recipients === 0}
            onClick={() => {
              sendCampaign({
                name: name.trim(),
                audience,
                assetId: assetId || undefined,
                sentAt: d.today,
                recipients,
              })
              toast(`Campaign sent to ${recipients} leads`)
              setName('')
              setMessage('')
              onClose()
            }}
          >
            Send to {recipients} leads
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Campaign name" required>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Diwali 5% offer"
          />
        </FormField>
        <FormField label="Audience">
          <Select
            aria-label="Audience"
            options={audiences}
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
          />
        </FormField>
        <FormField label="Asset">
          <select
            aria-label="Asset"
            value={assetId}
            onChange={(e) => setAssetId(e.target.value)}
            className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input"
          >
            <option value="">No attachment</option>
            {d.assets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Message">
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Hello! Our Diwali offer is live at Cedar…"
          />
        </FormField>
        <div className="rounded-control border border-line bg-canvas p-3 text-body">
          <div className="text-caption text-foreground-muted">Preview</div>
          <p className="mt-1">{message || 'Your message appears here.'}</p>
          {asset && (
            <Badge tone="info" className="mt-2">
              {asset.name}
            </Badge>
          )}
        </div>
        <div className="text-caption text-foreground-muted">
          Previous campaigns:{' '}
          {d.campaigns.map((c) => `${c.name} (${c.recipients})`).join(', ') || 'none'}
        </div>
      </div>
    </Modal>
  )
}
