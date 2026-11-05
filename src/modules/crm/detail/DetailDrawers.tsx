import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import {
  Button,
  Drawer,
  FormField,
  Input,
  Modal,
  MultiSelect,
  Select,
  Textarea,
  useToast,
} from '@shared/components'
import { CURRENT_USER_ID, SOURCES, SUB_SOURCES } from '../constants'
import { addCostSheet, addNote, addSiteVisit, addTask, sendEmail } from '../services/entityService'
import { updateLead } from '../services/leadService'
import { useDb } from '../store'
import type { Lead } from '../types'

type Base = { entityId: string; onClose: () => void }

function Footer({
  onClose,
  onSave,
  disabled,
  label,
}: {
  onClose: () => void
  onSave: () => void
  disabled?: boolean
  label: string
}) {
  return (
    <>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" disabled={disabled} onClick={onSave}>
        {label}
      </Button>
    </>
  )
}

export function NoteDrawer({ entityId, onClose }: Base) {
  const toast = useToast()
  const [text, setText] = useState('')
  return (
    <Drawer
      open
      title="Create note"
      onClose={onClose}
      footer={
        <Footer
          onClose={onClose}
          label="Save"
          disabled={!text.trim()}
          onSave={() => (
            addNote(CURRENT_USER_ID, entityId, text.trim()),
            toast('Note added'),
            onClose()
          )}
        />
      }
    >
      <FormField label="Note" required>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} />
      </FormField>
    </Drawer>
  )
}

export function TaskDrawer({ entityId, onClose }: Base) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const [remarks, setRemarks] = useState('')
  return (
    <Drawer
      open
      title="Create task"
      onClose={onClose}
      footer={
        <Footer
          onClose={onClose}
          label="Create"
          disabled={!title.trim() || !due}
          onSave={() => (
            addTask(CURRENT_USER_ID, entityId, { title: title.trim(), dueAt: due, remarks }),
            toast('Task created'),
            onClose()
          )}
        />
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Title" required>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        </FormField>
        <FormField label="Due date & time" required>
          <Input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
        </FormField>
        <FormField label="Remarks">
          <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </FormField>
      </div>
    </Drawer>
  )
}

export function SiteVisitDrawer({ entityId, onClose }: Base) {
  const db = useDb()
  const toast = useToast()
  const [when, setWhen] = useState('')
  const [who, setWho] = useState(db.users.find((u) => u.id === CURRENT_USER_ID)!.name)
  const [notes, setNotes] = useState('')
  return (
    <Drawer
      open
      title="Add site visit"
      onClose={onClose}
      footer={
        <Footer
          onClose={onClose}
          label="Save"
          disabled={!when}
          onSave={() => (
            addSiteVisit(CURRENT_USER_ID, entityId, {
              scheduledAt: when,
              assignedToId: db.users.find((u) => u.name === who)!.id,
              notes,
            }),
            toast('Site visit added'),
            onClose()
          )}
        />
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Date & time" required>
          <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </FormField>
        <FormField label="Assigned to">
          <Select
            options={db.users.map((u) => u.name)}
            value={who}
            onChange={(e) => setWho(e.target.value)}
          />
        </FormField>
        <FormField label="Notes">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
        </FormField>
      </div>
    </Drawer>
  )
}

export function EmailDrawer({ entityId, onClose }: Base) {
  const toast = useToast()
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  return (
    <Drawer
      open
      title="Send email"
      onClose={onClose}
      footer={
        <Footer
          onClose={onClose}
          label="Send"
          disabled={!subject.trim()}
          onSave={() => (
            sendEmail(CURRENT_USER_ID, entityId, subject.trim(), body),
            toast('Email sent'),
            onClose()
          )}
        />
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Subject" required>
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
        </FormField>
        <FormField label="Message">
          <Textarea value={body} onChange={(e) => setBody(e.target.value)} />
        </FormField>
      </div>
    </Drawer>
  )
}

export function CostSheetDrawer({ entityId, onClose }: Base) {
  const toast = useToast()
  const [unit, setUnit] = useState('')
  const [rate, setRate] = useState('')
  const [area, setArea] = useState('')
  const [charges, setCharges] = useState('0')
  const [discount, setDiscount] = useState('0')
  const total = Number(rate) * Number(area) + Number(charges) - Number(discount)
  return (
    <Drawer
      open
      title="Cost sheet generator"
      onClose={onClose}
      footer={
        <Footer
          onClose={onClose}
          label="Generate"
          disabled={!unit || !rate || !area}
          onSave={() => (
            addCostSheet(entityId, {
              unit,
              baseRate: Number(rate),
              area: Number(area),
              charges: Number(charges),
              discount: Number(discount),
            }),
            toast('Cost sheet generated'),
            onClose()
          )}
        />
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Unit" required>
          <Input value={unit} onChange={(e) => setUnit(e.target.value)} />
        </FormField>
        <FormField label="Base rate (₹/sq ft)" required>
          <Input type="number" value={rate} onChange={(e) => setRate(e.target.value)} />
        </FormField>
        <FormField label="Area (sq ft)" required>
          <Input type="number" value={area} onChange={(e) => setArea(e.target.value)} />
        </FormField>
        <FormField label="Other charges">
          <Input type="number" value={charges} onChange={(e) => setCharges(e.target.value)} />
        </FormField>
        <FormField label="Discount">
          <Input type="number" value={discount} onChange={(e) => setDiscount(e.target.value)} />
        </FormField>
        <p className="text-body">
          Total: ₹ {(Number.isFinite(total) ? total : 0).toLocaleString('en-IN')}
        </p>
      </div>
    </Drawer>
  )
}

export function EditSourceDrawer({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const [source, setSource] = useState<string>(lead.source)
  const [sub, setSub] = useState(lead.subSource)
  const [campaign, setCampaign] = useState(lead.campaign)
  return (
    <Drawer
      open
      title="Edit Source"
      onClose={onClose}
      footer={
        <Footer
          onClose={onClose}
          label="Update"
          disabled={!source || !sub}
          onSave={() => (
            updateLead(CURRENT_USER_ID, lead.id, { source, subSource: sub, campaign }),
            onClose()
          )}
        />
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Select Source" required>
          <Select
            options={SOURCES}
            value={source}
            onChange={(e) => (setSource(e.target.value), setSub(''))}
          />
        </FormField>
        <FormField label="Select Sub Source" required>
          <Select
            options={SUB_SOURCES[source] ?? []}
            placeholder="Select Sub Source"
            value={sub}
            onChange={(e) => setSub(e.target.value)}
          />
        </FormField>
        <FormField label="Select Campaign">
          <Input value={campaign} onChange={(e) => setCampaign(e.target.value)} />
        </FormField>
        <p className="flex items-start gap-2 rounded-control bg-warning-soft p-3 text-desc text-warning">
          <AlertTriangle size={14} className="mt-[2px] shrink-0" />
          Update the campaign name if needed; otherwise, it remains unchanged.
        </p>
      </div>
    </Drawer>
  )
}

export function TransferModal({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const db = useDb()
  const toast = useToast()
  const [who, setWho] = useState<string[]>([])
  return (
    <Modal
      open
      title="Transfer lead"
      onClose={onClose}
      footer={
        <Footer
          onClose={onClose}
          label="Transfer"
          disabled={!who.length}
          onSave={() => (
            updateLead(CURRENT_USER_ID, lead.id, {
              leadOwnerId: db.users.find((u) => u.name === who[0])!.id,
            }),
            toast(`Lead transferred to ${who[0]}`),
            onClose()
          )}
        />
      }
    >
      <MultiSelect
        single
        options={db.users.map((u) => u.name)}
        value={who}
        onChange={setWho}
        searchPlaceholder="Search users"
      />
    </Modal>
  )
}

export function DeleteModal({
  name,
  onConfirm,
  onClose,
}: {
  name: string
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Modal
      open
      title="Delete lead"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" className="bg-danger border-danger" onClick={onConfirm}>
            Delete
          </Button>
        </>
      }
    >
      <p className="text-body">Delete {name}? This cannot be undone.</p>
    </Modal>
  )
}

/** TODO(design): not in reference — simple template-based message generator. */
export function AiPanel({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const [channel, setChannel] = useState('WhatsApp')
  const msg =
    channel === 'WhatsApp'
      ? `Hi ${lead.firstName}, thanks for your interest in Cedar. Would you like to schedule a site visit this week?`
      : `Subject: Your enquiry about Cedar\n\nDear ${lead.firstName},\n\nThank you for your interest in Cedar. We would be glad to arrange a site visit at your convenience.\n\nRegards,\nSales team`
  return (
    <Drawer open title="AI Message & Email Generator" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <Select
          aria-label="Channel"
          options={['WhatsApp', 'Email']}
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
        />
        <Textarea aria-label="Generated message" readOnly value={msg} className="min-h-[180px]" />
      </div>
    </Drawer>
  )
}

export function BotConversation({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  return (
    <Drawer open title="Chatbot conversation" subtitle={lead.firstName} onClose={onClose}>
      <p className="text-body text-foreground-muted">
        No chatbot conversation found for this lead.
      </p>
    </Drawer>
  )
}
