import { useMemo, useState } from 'react'
import { PhoneCall } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import { Button, Checkbox, FormField, Input, Modal, useToast } from '@shared/components'
import { createLeadApi, isServerId, startAiCallApi, type CreateLeadBody } from '../sales/leadsApi'
import { reloadLive } from '../sales/liveLeads'
import type { Lead } from '../sales/types'

type Props = {
  channel: string
  projectId: string
  leads: Lead[]
  ready: boolean
  onUpdated: () => void
}

type Mode = 'existing' | 'new'

const isAiCallingChannel = (channel: string): boolean =>
  channel.trim().toLowerCase() === 'ai calling'

export default function AiCallLauncher({ channel, projectId, leads, ready, onUpdated }: Props) {
  const canEdit = useCan('sales:edit')
  const toast = useToast()
  const callableLeads = useMemo(
    () => leads.filter((lead) => isServerId(lead.id) && lead.mobile.trim()),
    [leads],
  )
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<Mode>('existing')
  const [selectedLeadId, setSelectedLeadId] = useState('')
  const [search, setSearch] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [mobile, setMobile] = useState('')
  const [email, setEmail] = useState('')
  const [consent, setConsent] = useState(false)
  const [loading, setLoading] = useState(false)

  if (!isAiCallingChannel(channel)) return null

  const filteredLeads = callableLeads.filter((lead) => {
    const name = `${lead.firstName} ${lead.lastName}`.toLowerCase()
    const phone = `${lead.countryCode}${lead.mobile}`.replace(/\s/g, '').toLowerCase()
    const query = search.trim().toLowerCase()
    return !query || name.includes(query) || phone.includes(query)
  })
  const hasLeadDetails =
    mode === 'existing'
      ? callableLeads.some((lead) => lead.id === selectedLeadId)
      : Boolean(firstName.trim() && mobile.trim())
  const canStart = canEdit && ready && hasLeadDetails && consent && !loading

  const show = () => {
    setMode(callableLeads.length ? 'existing' : 'new')
    setSelectedLeadId(callableLeads[0]?.id ?? '')
    setSearch('')
    setFirstName('')
    setLastName('')
    setMobile('')
    setEmail('')
    setConsent(false)
    setOpen(true)
  }

  const start = async () => {
    if (!canStart) return
    setLoading(true)
    let targetLeadId = selectedLeadId
    let createdLeadNumber: string | null = null
    let duplicateLeadNumber: string | null = null

    try {
      if (mode === 'new') {
        const newLead: CreateLeadBody = {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          mobile: mobile.trim(),
          countryCode: '+91',
          email: email.trim(),
          source: channel,
          subSource: '',
        }
        const result = await createLeadApi(projectId, newLead)
        targetLeadId = result.lead_id
        if (result.outcome === 'created') createdLeadNumber = result.lead_number
        else duplicateLeadNumber = result.lead_number
      }

      await startAiCallApi(projectId, targetLeadId, window.crypto.randomUUID())
      setOpen(false)
      onUpdated()
      toast('AI call started')
      void reloadLive().catch((error: unknown) =>
        toast(`AI call started, but the lead list could not be refreshed: ${errorMessage(error)}`),
      )
    } catch (error) {
      if (createdLeadNumber) {
        onUpdated()
        void reloadLive().catch((refreshError: unknown) =>
          toast(
            `Lead saved, but the lead list could not be refreshed: ${errorMessage(refreshError)}`,
          ),
        )
        toast(
          `Lead ${createdLeadNumber} was saved, but the AI call did not start: ${errorMessage(error)}`,
        )
      } else if (duplicateLeadNumber) {
        toast(
          `This number already belongs to lead ${duplicateLeadNumber}; no duplicate was created. ${errorMessage(error)}`,
        )
      } else {
        toast(errorMessage(error))
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button
        variant="primary"
        disabled={!canEdit || !ready}
        title={
          !canEdit
            ? 'You need permission to edit leads'
            : ready
              ? 'Start a consent-confirmed AI call'
              : 'Loading this project’s leads'
        }
        onClick={show}
      >
        <PhoneCall size={14} className="mr-2" /> AI call
      </Button>
      <Modal
        open={open}
        title="Initiate AI calling"
        subtitle="Choose an existing lead or create a new lead before calling."
        onClose={() => {
          if (!loading) setOpen(false)
        }}
        footer={
          <>
            <Button onClick={() => setOpen(false)} disabled={loading}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void start()} disabled={!canStart}>
              {loading ? 'Starting…' : 'Save and start call'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex gap-2" role="group" aria-label="Lead selection mode">
            <Button
              variant={mode === 'existing' ? 'primary' : 'outline'}
              aria-pressed={mode === 'existing'}
              onClick={() => setMode('existing')}
              disabled={loading}
            >
              Existing lead
            </Button>
            <Button
              variant={mode === 'new' ? 'primary' : 'outline'}
              aria-pressed={mode === 'new'}
              onClick={() => setMode('new')}
              disabled={loading}
            >
              New lead
            </Button>
          </div>

          {mode === 'existing' ? (
            <div className="flex flex-col gap-3">
              <FormField label="Search leads">
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Name or phone number"
                  disabled={loading}
                />
              </FormField>
              <FormField label="Lead" required>
                <select
                  aria-label="Lead"
                  className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input"
                  value={selectedLeadId}
                  onChange={(event) => setSelectedLeadId(event.target.value)}
                  disabled={loading}
                >
                  <option value="">Select a lead</option>
                  {filteredLeads.map((lead) => (
                    <option key={lead.id} value={lead.id}>
                      {`${lead.firstName} ${lead.lastName}`.trim()} · {lead.countryCode}{' '}
                      {lead.mobile}
                    </option>
                  ))}
                </select>
              </FormField>
              {callableLeads.length === 0 && (
                <p className="text-caption text-foreground-muted">
                  No existing leads with a phone number. Choose New lead to add one.
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-caption text-foreground-muted">
                The new lead will be saved with <strong>{channel}</strong> as its source.
              </p>
              <FormField label="First name" required>
                <Input
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                  autoComplete="given-name"
                  disabled={loading}
                />
              </FormField>
              <FormField label="Last name">
                <Input
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                  autoComplete="family-name"
                  disabled={loading}
                />
              </FormField>
              <FormField label="Mobile (India)" required>
                <Input
                  type="tel"
                  inputMode="tel"
                  value={mobile}
                  onChange={(event) => setMobile(event.target.value)}
                  placeholder="9876543210"
                  autoComplete="tel-national"
                  disabled={loading}
                />
              </FormField>
              <FormField label="Email">
                <Input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  disabled={loading}
                />
              </FormField>
            </div>
          )}

          <Checkbox
            checked={consent}
            disabled={loading}
            onChange={(event) => setConsent(event.target.checked)}
            label="I confirm this lead has consented to an AI voice call."
          />
        </div>
      </Modal>
    </>
  )
}
