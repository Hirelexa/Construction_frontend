import { useState } from 'react'
import { Button, FormField, Modal, Select, Textarea, useToast } from '@shared/components'
import type { OwnerView } from './DirectoryPage'

const AUDIENCES = ['All owners', 'KYC pending', 'NRI owners', 'Tower A', 'Tower B', 'Tower C']

type Props = { open: boolean; onClose: () => void; owners: readonly OwnerView[] }

/** Compose a construction-progress update (UI only; sending is mocked). */
export default function SendUpdateModal({ open, onClose, owners }: Props) {
  const toast = useToast()
  const [audience, setAudience] = useState(AUDIENCES[0])
  const [message, setMessage] = useState('')
  const recipients = owners.filter((o) => {
    if (audience === 'KYC pending') return o.kyc !== 'KYC complete'
    if (audience === 'NRI owners') return o.nri
    if (audience.startsWith('Tower'))
      return o.bookings.some((b) => `Tower ${b.unit?.tower}` === audience)
    return true
  })
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Send update to owners"
      subtitle="Share construction progress or a notice."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!message.trim() || recipients.length === 0}
            onClick={() => {
              toast(`Update sent to ${recipients.length} owners`)
              setMessage('')
              onClose()
            }}
          >
            Send to {recipients.length} owners
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Audience">
          <Select
            aria-label="Audience"
            options={AUDIENCES}
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
          />
        </FormField>
        <FormField label="Message" required>
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Slab 10 of Tower A is complete…"
          />
        </FormField>
      </div>
    </Modal>
  )
}
