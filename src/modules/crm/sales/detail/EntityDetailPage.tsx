import { useState, useEffect } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { Button, FormField, Input, Modal, Tabs, Text, useToast } from '@shared/components'
import ConvertModal from '../components/ConvertModal'
import LogCallDrawer from '../components/LogCallDrawer'
import { hydrateLead } from '../services/liveEntityService'
import { CURRENT_USER_ID } from '../constants'
import { entityCounts } from '../services/entityService'
import { deleteLeads, leadFullName } from '../services/leadService'
import { initiateBooking } from '../services/bookingService'
import { useDb } from '../store'
import ActivitiesTab, { type CreateKind } from './ActivitiesTab'
import DetailPanel, { type QuickAction } from './DetailPanel'
import {
  AiPanel,
  BotConversation,
  CostSheetDrawer,
  DeleteModal,
  EditSourceDrawer,
  EmailDrawer,
  NoteDrawer,
  SiteVisitDrawer,
  TaskDrawer,
  TransferModal,
} from './DetailDrawers'
import ProfileTab from './ProfileTab'
import ScoringTab from './ScoringTab'
import {
  CallsTab,
  CostSheetTab,
  DocumentsTab,
  EmailsTab,
  InsightsTab,
  NotesTab,
  OpportunityTab,
  ReengagedTab,
  SiteVisitsTab,
  TasksTab,
} from './SimpleTabs'

type Overlay = CreateKind | QuickAction | 'convert' | 'source' | 'bot' | 'booking' | null

/** Shared by lead and opportunity detail: left panel + tabbed content. */
export default function EntityDetailPage({ kind }: { kind: 'lead' | 'opportunity' }) {
  const params = useParams()
  const db = useDb()
  const navigate = useNavigate()
  const toast = useToast()
  const [search, setSearch] = useSearchParams()
  const [overlay, setOverlay] = useState<Overlay>(null)

  const opp =
    kind === 'opportunity' ? db.opportunities.find((o) => o.id === params.oppId) : undefined
  const lead = db.leads.find((l) => l.id === (kind === 'lead' ? params.leadId : opp?.leadId))
  const base = kind === 'lead' ? '/sales/leads' : '/sales/opportunities'

  // The lead's notes, calls, tasks and site visits come from the server, for every tab.
  const leadId = lead?.id
  useEffect(() => {
    if (leadId) void hydrateLead(leadId).catch(() => undefined)
  }, [leadId])

  if (!lead) {
    return (
      <div>
        <Link to={base}>Back</Link>
        <Text as="h1" variant="heading">
          {kind === 'lead' ? 'Lead' : 'Opportunity'} not found
        </Text>
      </div>
    )
  }

  const c = entityCounts(db, lead.id)
  const tab = search.get('tab') ?? 'activities'
  const items = [
    { id: 'activities', label: 'Activities' },
    ...(kind === 'opportunity'
      ? [{ id: 'opportunity', label: 'Opportunity', count: c.opportunities }]
      : []),
    { id: 'scoring', label: 'Scoring' },
    { id: 'insights', label: 'Insights' },
    { id: 'reengaged', label: 'Re-engaged', count: c.reengaged },
    { id: 'costsheet', label: 'Cost Sheet', count: c.costsheet },
    { id: 'sitevisits', label: 'Site Visits', count: c.sitevisits },
    { id: 'tasks', label: 'Tasks', count: c.tasks },
    { id: 'notes', label: 'Notes', count: c.notes },
    { id: 'calls', label: 'Calls', count: c.calls },
    { id: 'emails', label: 'Emails', count: c.emails },
    { id: 'profile', label: 'Profile' },
    { id: 'documents', label: 'Documents', count: c.documents },
  ]
  const close = () => setOverlay(null)
  const create = (k: CreateKind) => setOverlay(k)
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate(base))

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <DetailPanel
        lead={lead}
        opp={opp}
        onBack={back}
        onCall={() => setOverlay('call')}
        onConvert={() => setOverlay(kind === 'opportunity' ? 'booking' : 'convert')}
        onQuick={(a) => setOverlay(a)}
        onEditSource={() => setOverlay('source')}
        onBot={() => setOverlay('bot')}
      />

      <div className="min-w-0 flex-1">
        <Tabs
          variant="line"
          label="Detail tabs"
          items={items}
          active={items.some((i) => i.id === tab) ? tab : 'activities'}
          onChange={(id) => setSearch({ tab: id }, { replace: true })}
        />
        <div className="pt-4">
          {tab === 'activities' && <ActivitiesTab leadId={lead.id} onCreate={create} />}
          {tab === 'opportunity' && <OpportunityTab leadId={lead.id} />}
          {tab === 'scoring' && <ScoringTab lead={lead} />}
          {tab === 'insights' && <InsightsTab lead={lead} />}
          {tab === 'reengaged' && <ReengagedTab lead={lead} />}
          {tab === 'costsheet' && <CostSheetTab leadId={lead.id} />}
          {tab === 'sitevisits' && (
            <SiteVisitsTab leadId={lead.id} onAdd={() => setOverlay('sitevisit')} />
          )}
          {tab === 'tasks' && <TasksTab leadId={lead.id} onAdd={() => setOverlay('task')} />}
          {tab === 'notes' && <NotesTab leadId={lead.id} onAdd={() => setOverlay('note')} />}
          {tab === 'calls' && <CallsTab leadId={lead.id} onLog={() => setOverlay('call')} />}
          {tab === 'emails' && <EmailsTab leadId={lead.id} />}
          {tab === 'profile' && <ProfileTab lead={lead} />}
          {tab === 'documents' && <DocumentsTab leadId={lead.id} />}
        </div>
      </div>

      <button
        type="button"
        title="AI Message & Email Generator"
        aria-label="AI Message & Email Generator"
        onClick={() => setOverlay('ai')}
        className="fixed right-6 bottom-6 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-brand text-white shadow-lg"
      >
        <Sparkles size={20} />
      </button>

      <LogCallDrawer
        leadId={overlay === 'call' ? lead.id : null}
        onClose={close}
        onSavedAndList={() => navigate(base)}
      />
      <ConvertModal
        leadId={overlay === 'convert' ? lead.id : null}
        onClose={close}
        onConverted={(id) => navigate(`/sales/opportunities/${id}`)}
      />
      {overlay === 'note' && <NoteDrawer entityId={lead.id} onClose={close} />}
      {overlay === 'task' && <TaskDrawer entityId={lead.id} onClose={close} />}
      {overlay === 'sitevisit' && <SiteVisitDrawer entityId={lead.id} onClose={close} />}
      {overlay === 'email' && <EmailDrawer entityId={lead.id} onClose={close} />}
      {overlay === 'costsheet' && <CostSheetDrawer entityId={lead.id} onClose={close} />}
      {overlay === 'source' && <EditSourceDrawer lead={lead} onClose={close} />}
      {overlay === 'transfer' && <TransferModal lead={lead} onClose={close} />}
      {overlay === 'ai' && <AiPanel lead={lead} onClose={close} />}
      {overlay === 'bot' && <BotConversation lead={lead} onClose={close} />}
      {overlay === 'delete' && (
        <DeleteModal
          name={leadFullName(lead)}
          onClose={close}
          onConfirm={() => {
            deleteLeads([lead.id])
            toast('Lead deleted')
            navigate('/sales/leads')
          }}
        />
      )}
      {overlay === 'booking' && opp && (
        <BookingStart
          onClose={close}
          onStart={(unit) => {
            const b = initiateBooking(CURRENT_USER_ID, opp.id, unit)
            toast('Booking initiated')
            navigate(`/sales/bookings/${b.id}`)
          }}
        />
      )}
    </div>
  )
}

/** TODO(design): not in reference — booking initiation from an opportunity. */
function BookingStart({
  onClose,
  onStart,
}: {
  onClose: () => void
  onStart: (unit: string) => void
}) {
  const [unit, setUnit] = useState('')
  return (
    <Modal
      open
      title="Initiate booking"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!unit.trim()} onClick={() => onStart(unit.trim())}>
            Initiate
          </Button>
        </>
      }
    >
      <FormField label="Unit number" required>
        <Input value={unit} onChange={(e) => setUnit(e.target.value)} />
      </FormField>
    </Modal>
  )
}
