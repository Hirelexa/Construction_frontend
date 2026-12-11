import { useState } from 'react'
import { Send } from 'lucide-react'
import type { MemberRow } from '@shared/api/audiences'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import {
  Button,
  Card,
  Chip,
  FormField,
  Input,
  Select,
  Textarea,
  useToast,
} from '@shared/components'
import { sendCommHubMessage, type CommChannel } from './commHubApi'

type Props = {
  projectId: string
  leads: MemberRow[]
  onSent: () => void
}

const CHANNELS: readonly { id: CommChannel; label: string }[] = [
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'email', label: 'Email' },
  { id: 'sms', label: 'SMS' },
]

export default function QuickMessageTab({ projectId, leads, onSent }: Props) {
  const canSales = useCan('sales:edit')
  const canCampaign = useCan('marketing:campaign')
  const canEdit = canSales || canCampaign
  const toast = useToast()

  const [channel, setChannel] = useState<CommChannel>('whatsapp')
  const [leadId, setLeadId] = useState('')
  const [toAddress, setToAddress] = useState('')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const leadOptions = leads.map((l) => `${l.number} · ${l.name}`)
  const picked = leads.find((l) => l.id === leadId)

  const selectLead = (value: string) => {
    const found = leads.find((l) => `${l.number} · ${l.name}` === value)
    setLeadId(found?.id ?? '')
    if (!found) return
    setToAddress(channel === 'email' ? (found.email ?? '') : (found.phone ?? ''))
  }

  const switchChannel = (next: CommChannel) => {
    setChannel(next)
    setError('')
    if (picked) {
      setToAddress(next === 'email' ? (picked.email ?? '') : (picked.phone ?? ''))
    }
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!leadId) return setError('Pick a recipient lead first.')
    if (!toAddress.trim()) return setError('Enter destination phone number or email address.')
    if (!body.trim()) return setError('Message body cannot be empty.')

    setBusy(true)
    try {
      const res = await sendCommHubMessage(projectId, {
        entity_type: 'lead',
        entity_id: leadId,
        channel,
        to_address: toAddress.trim(),
        subject: channel === 'email' ? subject.trim() || null : null,
        body: body.trim(),
      })
      toast(`Dispatched ${res.channel} message (${res.status}).`)
      setBody('')
      setSubject('')
      onSent()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="max-w-[680px]">
      <form className="flex flex-col gap-4" onSubmit={(e) => void handleSend(e)}>
        <div>
          <span className="mb-2 block text-label font-medium text-foreground-body">Channel</span>
          <div role="group" aria-label="Channel" className="flex flex-wrap gap-2">
            {CHANNELS.map((c) => (
              <Chip key={c.id} active={channel === c.id} onClick={() => switchChannel(c.id)}>
                {c.label}
              </Chip>
            ))}
          </div>
        </div>

        <FormField label="Recipient lead" required>
          <Select
            aria-label="Recipient lead"
            options={leadOptions}
            placeholder="Select lead…"
            value={picked ? `${picked.number} · ${picked.name}` : ''}
            onChange={(e) => selectLead(e.target.value)}
          />
        </FormField>

        <FormField label={channel === 'email' ? 'Email address' : 'Phone number'} required>
          <Input
            value={toAddress}
            placeholder={channel === 'email' ? 'buyer@example.com' : '+919876543210'}
            onChange={(e) => setToAddress(e.target.value)}
          />
        </FormField>

        {channel === 'email' && (
          <FormField label="Subject">
            <Input
              value={subject}
              placeholder="Project brochure & floor plans"
              onChange={(e) => setSubject(e.target.value)}
            />
          </FormField>
        )}

        <FormField label="Message" required>
          <Textarea
            value={body}
            placeholder="Write a personalised update, cost sheet summary or site visit confirmation…"
            onChange={(e) => setBody(e.target.value)}
          />
        </FormField>

        {error && (
          <p role="alert" className="text-caption text-danger">
            {error}
          </p>
        )}

        {canEdit && (
          <div>
            <Button type="submit" variant="primary" disabled={busy}>
              <Send size={14} className="mr-2" /> Send via {channel.toUpperCase()}
            </Button>
          </div>
        )}
      </form>
    </Card>
  )
}
