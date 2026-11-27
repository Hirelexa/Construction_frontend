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
import { errorMessage } from '@shared/api/client'
import { useProject } from '@shared/project/project'
import { CURRENT_USER_ID } from '../constants'
import { useSourceOptions, withCurrent } from '../useSourceOptions'
import { isPartnerSource } from '../partnerSource'
import PartnerSelect, { type PickedPartner } from '../components/PartnerSelect'
import { keptOnServer, saveNote, saveSiteVisit, saveTask } from '../services/liveEntityService'
import { updateLead } from '../services/leadService'
import { useDb } from '../store'
import type { Lead } from '../types'

type Base = { entityId: string; onClose: () => void }

/** Run a save, say how it went, and close only when it worked (so a failure keeps the form). */
function useSave(onClose: () => void) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = async (work: () => Promise<void>, done: string) => {
    setBusy(true)
    try {
      await work()
      toast(done)
      onClose()
    } catch (error) {
      toast(errorMessage(error))
      setBusy(false)
    }
  }
  return { busy, run }
}

/** What stands in for a form that cannot save anywhere yet. */
function NotAvailable({ what }: { what: string }) {
  return (
    <p
      role="note"
      className="rounded-card border border-line bg-pale px-3 py-3 text-body text-foreground-ink"
    >
      {what} is not available yet, so nothing is saved from here.
    </p>
  )
}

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
  const { busy, run } = useSave(onClose)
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
          disabled={!text.trim() || busy}
          onSave={() =>
            void run(() => saveNote(CURRENT_USER_ID, entityId, text.trim()), 'Note added')
          }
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
  const { busy, run } = useSave(onClose)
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
          disabled={!title.trim() || !due || busy}
          onSave={() =>
            void run(
              () =>
                saveTask(CURRENT_USER_ID, entityId, { title: title.trim(), dueAt: due, remarks }),
              'Task created',
            )
          }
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
  const { busy, run } = useSave(onClose)
  // The server has no place for notes on a visit that has not happened yet.
  const onServer = keptOnServer(entityId)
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
          disabled={!when || busy}
          onSave={() =>
            void run(
              () =>
                saveSiteVisit(CURRENT_USER_ID, entityId, {
                  scheduledAt: when,
                  assignedToId: db.users.find((u) => u.name === who)!.id,
                  notes,
                }),
              'Site visit added',
            )
          }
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
        {!onServer && (
          <FormField label="Notes">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormField>
        )}
      </div>
    </Drawer>
  )
}

export function EmailDrawer({ onClose }: Base) {
  return (
    <Drawer
      open
      title="Send email"
      onClose={onClose}
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <NotAvailable what="Sending email to a lead from here" />
    </Drawer>
  )
}

export function CostSheetDrawer({ onClose }: Base) {
  return (
    <Drawer
      open
      title="Cost sheet generator"
      onClose={onClose}
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <NotAvailable what="Generating a cost sheet for a lead" />
    </Drawer>
  )
}

export function EditSourceDrawer({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const [source, setSource] = useState<string>(lead.source)
  const [sub, setSub] = useState(lead.subSource)
  const [campaign, setCampaign] = useState(lead.campaign)
  // Who brought the lead: kept while the source is a channel partner, dropped when it is not.
  const [partner, setPartner] = useState<PickedPartner>(
    lead.partnerId ? { id: lead.partnerId, name: lead.partnerName ?? '' } : null,
  )
  const sources = useSourceOptions()
  const subs = withCurrent(
    sources.subSources[source] ?? [],
    source === lead.source ? lead.subSource : '',
  )
  return (
    <Drawer
      open
      title="Edit Source"
      onClose={onClose}
      footer={
        <Footer
          onClose={onClose}
          label="Update"
          disabled={!source || (!sub && subs.length > 0)}
          onSave={() => {
            const brought = isPartnerSource(source) ? partner : null
            updateLead(CURRENT_USER_ID, lead.id, {
              source,
              subSource: sub,
              campaign,
              // Only sent when it changed, so a source edit does not rewrite an untouched partner.
              ...((brought?.id ?? undefined) !== lead.partnerId
                ? { partnerId: brought?.id, partnerName: brought?.name }
                : {}),
            })
            onClose()
          }}
        />
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Select Source" required>
          <Select
            options={withCurrent(sources.sources, lead.source)}
            value={source}
            onChange={(e) => (setSource(e.target.value), setSub(''))}
          />
        </FormField>
        <FormField label="Select Sub Source" required={subs.length > 0}>
          <Select
            options={subs}
            placeholder="Select Sub Source"
            value={sub}
            onChange={(e) => setSub(e.target.value)}
          />
        </FormField>
        {isPartnerSource(source) && (
          <PartnerSelect
            value={partner?.id ?? ''}
            currentName={lead.partnerName}
            onChange={setPartner}
          />
        )}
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
      closeOnBackdrop={false}
      open
      title="Deactivate lead"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" className="bg-danger border-danger" onClick={onConfirm}>
            Deactivate
          </Button>
        </>
      }
    >
      <p className="text-body">
        Deactivate {name}? The lead leaves the lists and its history is kept. It can be reactivated
        from Deactivated leads.
      </p>
    </Modal>
  )
}

/** TODO(design): not in reference — simple template-based message generator. */
export function AiPanel({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const project = useProject().name
  const [channel, setChannel] = useState('WhatsApp')
  const msg =
    channel === 'WhatsApp'
      ? `Hi ${lead.firstName}, thanks for your interest in ${project}. Would you like to schedule a site visit this week?`
      : `Subject: Your enquiry about ${project}\n\nDear ${lead.firstName},\n\nThank you for your interest in ${project}. We would be glad to arrange a site visit at your convenience.\n\nRegards,\nSales team`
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
