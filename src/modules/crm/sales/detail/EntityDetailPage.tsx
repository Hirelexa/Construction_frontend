import { useState, useEffect } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { ApiError } from '@shared/api/client'
import { Button, FormField, Input, Modal, Tabs, Text, useToast } from '@shared/components'
import ConvertModal from '../components/ConvertModal'
import LogCallDrawer from '../components/LogCallDrawer'
import NewBookingModal from '../../owners/NewBookingModal'
import { hydrateLead } from '../services/liveEntityService'
import { isLive, liveProjectId } from '../liveLeads'
import { isServerId, startAiCallApi } from '../leadsApi'
import { CURRENT_USER_ID } from '../constants'
import { entityCounts } from '../services/entityService'
import { deactivateLeads, leadFullName } from '../services/leadService'
import EditLeadDrawer from '../components/EditLeadDrawer'
import { initiateBooking } from '../services/bookingService'
import { useDb } from '../store'
import ActivitiesTab, { type CreateKind } from './ActivitiesTab'
import AvailableFlatsTab from './AvailableFlatsTab'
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
import AiCallHistory from './AiCallHistory'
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

type Overlay = CreateKind | QuickAction | 'convert' | 'source' | 'bot' | 'booking' | 'aiCall' | null

/** Shared by lead and opportunity detail: left panel + tabbed content. */
export default function EntityDetailPage({ kind }: { kind: 'lead' | 'opportunity' }) {
  const params = useParams()
  const db = useDb()
  const navigate = useNavigate()
  const toast = useToast()
  const [search, setSearch] = useSearchParams()
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [bookingUnit, setBookingUnit] = useState<{ id: string; number: string } | undefined>()
  const [aiCallConsent, setAiCallConsent] = useState(false)
  const [aiCallLoading, setAiCallLoading] = useState(false)
  const [aiCallRefreshKey, setAiCallRefreshKey] = useState(0)

  const opp =
    kind === 'opportunity' ? db.opportunities.find((o) => o.id === params.oppId) : undefined
  const lead = db.leads.find((l) => l.id === (kind === 'lead' ? params.leadId : opp?.leadId))
  const base = kind === 'lead' ? '/crm/sales/leads' : '/crm/sales/opportunities'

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
    { id: 'flats', label: 'Available Flats' },
    { id: 'sitevisits', label: 'Site Visits', count: c.sitevisits },
    { id: 'tasks', label: 'Tasks', count: c.tasks },
    { id: 'notes', label: 'Notes', count: c.notes },
    { id: 'calls', label: 'Calls', count: c.calls },
    { id: 'emails', label: 'Emails', count: c.emails },
    { id: 'profile', label: 'Profile' },
    { id: 'documents', label: 'Documents', count: c.documents },
  ]
  const close = () => {
    setOverlay(null)
    setBookingUnit(undefined)
    setAiCallConsent(false)
  }
  const create = (k: CreateKind) => setOverlay(k)
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate(base))
  const canAiCall = kind === 'lead' && isLive() && isServerId(lead.id)
  const projectId = canAiCall ? liveProjectId() : null
  const startAiCall = async () => {
    if (!projectId || !aiCallConsent) return
    setAiCallLoading(true)
    try {
      await startAiCallApi(projectId, lead.id, window.crypto.randomUUID())
      close()
      setAiCallRefreshKey((key) => key + 1)
      toast('AI call started')
      try {
        await hydrateLead(lead.id)
      } catch {
        toast('AI call started, but the lead timeline could not be refreshed.')
      }
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'Could not start the AI call.')
    } finally {
      setAiCallLoading(false)
    }
  }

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
        onAiCall={canAiCall ? () => setOverlay('aiCall') : undefined}
        onBook={() => setOverlay('booking')}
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
          {tab === 'costsheet' && (
            <CostSheetTab leadId={lead.id} onAdd={() => setOverlay('costsheet')} />
          )}
          {tab === 'flats' && (
            <AvailableFlatsTab
              projectId={isLive() ? liveProjectId() : null}
              lead={lead}
              onBookUnit={(u) => {
                setBookingUnit(u)
                setOverlay('booking')
              }}
            />
          )}
          {tab === 'sitevisits' && (
            <SiteVisitsTab leadId={lead.id} onAdd={() => setOverlay('sitevisit')} />
          )}
          {tab === 'tasks' && <TasksTab leadId={lead.id} onAdd={() => setOverlay('task')} />}
          {tab === 'notes' && <NotesTab leadId={lead.id} onAdd={() => setOverlay('note')} />}
          {tab === 'calls' && (
            <div className="flex flex-col gap-4">
              {canAiCall && projectId && (
                <AiCallHistory
                  projectId={projectId}
                  leadId={lead.id}
                  refreshKey={aiCallRefreshKey}
                />
              )}
              <CallsTab leadId={lead.id} onLog={() => setOverlay('call')} />
            </div>
          )}
          {tab === 'emails' && <EmailsTab leadId={lead.id} onAdd={() => setOverlay('email')} />}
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
      <Modal
        open={overlay === 'aiCall'}
        title="Start an AI voice call"
        subtitle="Call this lead using the project's configured Sarvam agent."
        onClose={close}
        footer={
          <>
            <Button onClick={close} disabled={aiCallLoading}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void startAiCall()}
              disabled={!aiCallConsent || aiCallLoading}
            >
              {aiCallLoading ? 'Starting...' : 'Start AI call'}
            </Button>
          </>
        }
      >
        <p className="text-body">
          Only proceed if the lead has already agreed to receive an AI voice call. The AI agent may
          use the project's name and location; it will not change the lead's original acquisition
          source.
        </p>
        <label className="mt-4 flex items-start gap-2 text-body">
          <input
            type="checkbox"
            checked={aiCallConsent}
            disabled={aiCallLoading}
            onChange={(event) => setAiCallConsent(event.target.checked)}
            className="mt-1"
          />
          <span>I confirm this lead consented to an AI voice call.</span>
        </label>
      </Modal>
      <ConvertModal
        leadId={overlay === 'convert' ? lead.id : null}
        onClose={close}
        onConverted={(id) => navigate(`/crm/sales/opportunities/${id}`)}
      />
      {overlay === 'edit' && <EditLeadDrawer leadId={lead.id} onClose={close} />}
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
            deactivateLeads([lead.id])
            toast('Lead deactivated')
            navigate('/crm/sales/leads')
          }}
        />
      )}
      {overlay === 'booking' &&
        (isLive() && liveProjectId() ? (
          <NewBookingModal
            open
            projectId={liveProjectId()!}
            startUnit={bookingUnit}
            startLeadId={lead.id}
            startLead={{
              id: lead.id,
              lead_number: lead.leadId,
              first_name: lead.firstName,
              last_name: lead.lastName,
              phone: lead.mobile ? `${lead.countryCode}${lead.mobile}` : null,
              email: lead.email || null,
            }}
            onClose={close}
            onCreated={(bookingId) => {
              close()
              navigate(`/crm/bookings?booking=${bookingId}`)
            }}
          />
        ) : opp ? (
          <BookingStart
            onClose={close}
            onStart={(unit) => {
              const b = initiateBooking(CURRENT_USER_ID, opp.id, unit)
              toast('Booking initiated')
              navigate(`/crm/sales/bookings/${b.id}`)
            }}
          />
        ) : null)}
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
