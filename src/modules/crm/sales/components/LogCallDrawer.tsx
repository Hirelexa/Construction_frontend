import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button, Drawer, FormField, Input, Select, Textarea, useToast } from '@shared/components'
import { CURRENT_USER_ID, LEAD_STATUSES, RATINGS } from '../constants'
import { nowIso } from '../format'
import { saveCall } from '../services/liveEntityService'
import { errorMessage } from '@shared/api/client'
import { FIELD_MAX, optionalTextError } from '@shared/utils/validators'
import { statusLabel, statusValue } from '@shared/utils/leadStatus'
import { leadFullName } from '../services/leadService'
import { useDb } from '../store'
import type { LeadStatus, Rating } from '../types'

type LogCallDrawerProps = {
  leadId: string | null
  onClose: () => void
  onSavedAndList?: () => void
}

export default function LogCallDrawer({ leadId, ...rest }: LogCallDrawerProps) {
  // keyed so the form state resets for every lead
  return leadId ? <Form key={leadId} leadId={leadId} {...rest} /> : null
}

function Form({ leadId, onClose, onSavedAndList }: LogCallDrawerProps & { leadId: string }) {
  const db = useDb()
  const toast = useToast()
  const lead = db.leads.find((l) => l.id === leadId)
  const [summary, setSummary] = useState('')
  const [status, setStatus] = useState<string>(lead?.status ?? '')
  const [rating, setRating] = useState<string>(lead?.rating ?? '')
  const [open, setOpen] = useState(false)
  const now = nowIso()
  const [date, setDate] = useState(now.slice(0, 10))
  const [start, setStart] = useState(now.slice(11, 16))
  const [end, setEnd] = useState('')
  const [busy, setBusy] = useState(false)
  const summaryErr = optionalTextError(summary, FIELD_MAX.notes, 'Call summary')
  if (!lead) return null

  const save = async (thenList: boolean) => {
    setBusy(true)
    try {
      await saveCall(CURRENT_USER_ID, leadId, {
        summary: summary.trim(),
        status: status ? (status as LeadStatus) : undefined,
        rating: rating ? (rating as Rating) : undefined,
        date,
        startTime: start,
        endTime: end || undefined,
      })
    } catch (error) {
      toast(errorMessage(error))
      setBusy(false)
      return
    }
    toast(`Call logged for ${leadFullName(lead)}`)
    onClose()
    if (thenList) onSavedAndList?.()
  }

  return (
    <Drawer
      open
      title="Log a Call"
      subtitle="Enter details to log a call"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          {onSavedAndList && (
            <Button disabled={!summary.trim() || busy} onClick={() => void save(true)}>
              Save &amp; view list
            </Button>
          )}
          <Button
            variant="primary"
            disabled={!summary.trim() || Boolean(summaryErr) || busy}
            onClick={() => void save(false)}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label="Summary" required error={summaryErr}>
          <Textarea
            maxLength={FIELD_MAX.notes}
            placeholder="Enter call summary here"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
        </FormField>
        <FormField label="Change Status To">
          <Select
            options={LEAD_STATUSES.map(statusLabel)}
            value={statusLabel(status)}
            onChange={(e) => setStatus(statusValue(e.target.value))}
          />
        </FormField>
        <FormField label="Rating">
          <Select
            options={RATINGS}
            placeholder="Select Rating"
            value={rating}
            onChange={(e) => setRating(e.target.value)}
          />
        </FormField>
        <div>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex items-center gap-1 text-subheading"
          >
            Call Details <ChevronDown size={14} />
          </button>
          {open && (
            <div className="mt-3 flex flex-col gap-3">
              <FormField label="Date">
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </FormField>
              <FormField label="Call Start Time">
                <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
              </FormField>
              <FormField label="Call End Time">
                <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
              </FormField>
            </div>
          )}
        </div>
      </div>
    </Drawer>
  )
}
