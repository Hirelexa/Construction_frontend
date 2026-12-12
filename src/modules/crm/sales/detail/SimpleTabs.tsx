import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Check, Download, FileText, Mail, Phone, Plus, Trash2, Zap } from 'lucide-react'
import { Badge, Button, Card, EmptyState, Select, Tabs, useToast } from '@shared/components'
import { CURRENT_USER_ID, INSIGHTS_ENABLED } from '../constants'
import { fmtDateTime, fmtRupees } from '../format'
import { downloadLeadDocumentApi, isServerId } from '../leadsApi'
import { isLive, liveProjectId } from '../liveLeads'
import { userName } from '../services/activityService'
import { fetchInsights, type Insights } from '../services/insightsService'
import {
  changeVisitStatus,
  finishTask,
  keptOnServer,
  removeLeadDocument,
  uploadLeadDocument,
} from '../services/liveEntityService'
import { errorMessage } from '@shared/api/client'
import { useDb } from '../store'
import type { CallChannel, Lead, SiteVisitStatus } from '../types'

const Header = ({ title, action }: { title: string; action?: ReactNode }) => (
  <div className="mb-3 flex items-center justify-between">
    <h3 className="text-heading">{title}</h3>
    {action}
  </div>
)

export function InsightsTab({
  lead,
  enabled = INSIGHTS_ENABLED,
}: {
  lead: Lead
  enabled?: boolean
}) {
  const toast = useToast()
  const [data, setData] = useState<Insights | null>(null)
  const [loading, setLoading] = useState(false)
  return (
    <div className="flex flex-col gap-4">
      <Header title="Lead Intelligence" />
      <p className="-mt-3 text-desc text-foreground-muted">
        Derived from stored profile details, activities, and outreach history.
      </p>
      <Card className="flex flex-col items-center gap-2 text-center">
        <Zap size={28} />
        <h4 className="text-subheading">Click below to fetch insights</h4>
        <p className="text-desc text-foreground-muted">
          Summarises professional profile, conversation keywords, and outreach activity from the
          database
        </p>
        <Button
          disabled={!enabled || loading}
          onClick={async () => {
            setLoading(true)
            try {
              setData(await fetchInsights(lead))
            } catch (error) {
              toast(errorMessage(error))
            } finally {
              setLoading(false)
            }
          }}
        >
          {loading ? 'Loading…' : 'Fetch insights'}
        </Button>
        {!enabled && (
          <p className="text-caption text-danger">
            Lead insights are not enabled for your account. Please contact your admin.
          </p>
        )}
      </Card>
      {data && (
        <Card>
          <dl className="grid gap-3 text-body sm:grid-cols-3">
            <div>
              <dt className="text-label text-foreground-muted">Professional</dt>
              {data.professional.length > 0 ? (
                data.professional.map((s) => <dd key={s}>{s}</dd>)
              ) : (
                <dd className="text-foreground-muted">Not recorded</dd>
              )}
            </div>
            <div>
              <dt className="text-label text-foreground-muted">Income</dt>
              <dd>{data.salary ?? 'Not recorded'}</dd>
            </div>
            <div>
              <dt className="text-label text-foreground-muted">Recorded activities</dt>
              <dd>
                {Object.entries(data.activityCounts)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(', ') || 'None yet'}
              </dd>
            </div>
          </dl>
        </Card>
      )}
      <h4 className="text-subheading">From your conversations</h4>
      <p className="-mt-3 text-desc text-foreground-muted">What this lead has told us directly</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {data && data.keywords.length > 0 ? (
          <Card>
            <h5 className="mb-2 text-subheading">Top conversation keywords</h5>
            <div className="flex flex-wrap gap-2">
              {data.keywords.map((k) => (
                <Badge key={k.word} tone="neutral">
                  {k.word} ({k.count})
                </Badge>
              ))}
            </div>
          </Card>
        ) : (
          <EmptyState
            title="Word cloud"
            description="No conversation keywords yet — fetch insights after logging notes, calls, or emails."
          />
        )}
        {data?.botSummary ? (
          <Card>
            <h5 className="mb-2 text-subheading">Latest outreach / bot summary</h5>
            <p className="text-body whitespace-pre-line">{data.botSummary}</p>
          </Card>
        ) : (
          <EmptyState
            title="Outreach & Chatbot Summary"
            description="No outreach or chatbot summary recorded yet."
          />
        )}
      </div>
    </div>
  )
}

export function ReengagedTab({ lead }: { lead: Lead }) {
  const db = useDb()
  const items = db.activities.filter((a) => a.entityId === lead.id && a.type === 'Re-engaged')
  if (lead.reEngagedCount === 0 && items.length === 0) {
    return (
      <EmptyState
        title="No re-engaged leads"
        description="When this lead comes back through another enquiry, every return and what changed will show here."
      />
    )
  }
  return (
    <div>
      <Header title="Re-engaged" />
      <ul className="flex flex-col gap-2">
        {items.length === 0 && (
          <li className="text-body">
            Re-engaged {lead.reEngagedCount} time(s) via {lead.source}.
          </li>
        )}
        {items.map((a) => (
          <li key={a.id} className="rounded-card border border-line p-3 text-body">
            {a.title} · {fmtDateTime(a.createdAt)}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function CostSheetTab({ leadId, onAdd }: { leadId: string; onAdd?: () => void }) {
  const sheets = useDb().costSheets.filter((c) => c.entityId === leadId)
  const add = onAdd ? (
    <Button variant="primary" onClick={onAdd}>
      <Plus size={14} className="mr-1" /> Create cost sheet
    </Button>
  ) : undefined
  if (sheets.length === 0)
    return <EmptyState icon={<FileText size={28} />} title="No cost sheet found" action={add} />
  return (
    <div>
      <Header title="Cost Sheet" action={add} />
      <ul className="flex flex-col gap-2">
        {sheets.map((c) => {
          const amount = c.total ?? c.baseRate * c.area + c.charges - c.discount
          return (
            <li key={c.id} className="rounded-card border border-line p-3 text-body">
              {c.sheetNumber ? <strong className="mr-2">{c.sheetNumber}</strong> : null}
              Unit {c.unit} ·{' '}
              {c.area > 0
                ? `${c.area} sq ft @ ₹${c.baseRate} · charges ${fmtRupees(c.charges)} · discount ${fmtRupees(c.discount)} · `
                : `${fmtDateTime(c.createdAt)} · `}
              <strong>{fmtRupees(amount)}</strong>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const VISIT_TABS: ('All Site Visits' | SiteVisitStatus)[] = [
  'All Site Visits',
  'Completed',
  'Scheduled',
  'Overdue',
  'No show',
  'Cancelled',
]

export function SiteVisitsTab({ leadId, onAdd }: { leadId: string; onAdd: () => void }) {
  const db = useDb()
  const toast = useToast()
  const [tab, setTab] = useState('All Site Visits')
  const all = db.siteVisits.filter((s) => s.entityId === leadId)
  const shown = all.filter((s) => tab === 'All Site Visits' || s.status === tab)
  const add = (
    <Button variant="primary" onClick={onAdd}>
      <Plus size={14} className="mr-1" /> Add site visit
    </Button>
  )
  return (
    <div>
      <Header title="Site Visit" action={all.length > 0 ? add : undefined} />
      <Tabs
        label="Site visit status"
        items={VISIT_TABS.map((t) => ({
          id: t,
          label: t,
          count: t === 'All Site Visits' ? all.length : all.filter((s) => s.status === t).length,
        }))}
        active={tab}
        onChange={setTab}
      />
      <div className="mt-3">
        {all.length === 0 ? (
          <EmptyState
            title="No site visits yet"
            description="Add the first site visit for this lead."
            action={add}
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {shown.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line p-3 text-body"
              >
                <span>
                  {fmtDateTime(s.scheduledAt)} · {userName(db, s.assignedToId)}
                  {s.notes ? ` · ${s.notes}` : ''}
                </span>
                <span className="flex items-center gap-2">
                  <Badge>{s.status}</Badge>
                  {!keptOnServer(leadId) ? (
                    <Select
                      aria-label="Change site visit status"
                      className="w-[130px]"
                      options={['Completed', 'Scheduled', 'Overdue', 'Cancelled']}
                      value={s.status}
                      onChange={(e) =>
                        void changeVisitStatus(
                          CURRENT_USER_ID,
                          s,
                          e.target.value as SiteVisitStatus,
                        )
                      }
                    />
                  ) : s.status === 'Scheduled' || s.status === 'Overdue' ? (
                    <Select
                      aria-label="Record the outcome"
                      className="w-[150px]"
                      placeholder="Record outcome"
                      options={['Completed', 'No show', 'Cancelled']}
                      value=""
                      onChange={(e) =>
                        void changeVisitStatus(
                          CURRENT_USER_ID,
                          s,
                          e.target.value as SiteVisitStatus,
                        ).catch((error: unknown) => toast(errorMessage(error)))
                      }
                    />
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export function TasksTab({ leadId, onAdd }: { leadId: string; onAdd: () => void }) {
  const db = useDb()
  const toast = useToast()
  const tasks = db.tasks.filter((t) => t.entityId === leadId)
  const add = (
    <Button variant="primary" onClick={onAdd}>
      <Plus size={14} className="mr-1" /> Create task
    </Button>
  )
  if (tasks.length === 0)
    return (
      <EmptyState
        title="No tasks available"
        description="Get started by creating a new task"
        action={add}
      />
    )
  return (
    <div>
      <Header title="Tasks" action={add} />
      <ul className="flex flex-col gap-2">
        {tasks.map((t) => (
          <li
            key={t.id}
            className="flex items-center justify-between rounded-card border border-line p-3 text-body"
          >
            <span>
              <span className={t.completedAt ? 'font-medium line-through' : 'font-medium'}>
                {t.title}
              </span>
              <span className="block text-caption text-foreground-muted">
                Due {fmtDateTime(t.dueAt)}
                {t.createdBy ? ` · ${t.createdBy}` : ''}
              </span>
            </span>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                className="accent-brand"
                checked={!!t.completedAt}
                disabled={!!t.completedAt}
                onChange={() =>
                  void finishTask(CURRENT_USER_ID, t.id).catch((error: unknown) =>
                    toast(errorMessage(error)),
                  )
                }
              />
              <Check size={12} /> Done
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function NotesTab({ leadId, onAdd }: { leadId: string; onAdd: () => void }) {
  const db = useDb()
  const notes = db.notes
    .filter((n) => n.entityId === leadId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const add = (
    <Button variant="primary" onClick={onAdd}>
      <Plus size={14} className="mr-1" /> Create notes
    </Button>
  )
  if (notes.length === 0) return <EmptyState title="No notes available" action={add} />
  return (
    <div>
      <Header title="Notes" action={add} />
      <ul className="flex flex-col gap-2">
        {notes.map((n) => (
          <li key={n.id} className="rounded-card border border-line p-3 text-body">
            <p>{n.text}</p>
            <p className="text-caption text-foreground-muted">
              {n.createdBy ?? userName(db, n.createdById)} · {fmtDateTime(n.createdAt)}
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}

const CALL_TABS: ('All' | CallChannel)[] = [
  'All',
  'Logs',
  'IVR Recording',
  'Auris Dialer Calls',
  'Auris Connect',
]

export function CallsTab({ leadId, onLog }: { leadId: string; onLog: () => void }) {
  const db = useDb()
  const [tab, setTab] = useState('All')
  const calls = db.calls.filter((c) => c.entityId === leadId)
  const shown = calls
    .filter((c) => tab === 'All' || c.channel === tab)
    .sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))
  return (
    <div>
      <Header
        title="Calls"
        action={
          <Button variant="primary" onClick={onLog}>
            <Plus size={14} className="mr-1" /> Log a call
          </Button>
        }
      />
      <Tabs
        label="Call channels"
        items={CALL_TABS.map((t) => ({
          id: t,
          label: t,
          count: t === 'All' ? calls.length : calls.filter((c) => c.channel === t).length,
        }))}
        active={tab}
        onChange={setTab}
      />
      <ul className="mt-3 flex flex-col gap-2">
        {shown.length === 0 && (
          <li>
            <EmptyState title="No calls yet" />
          </li>
        )}
        {shown.map((c) => (
          <li key={c.id} className="flex gap-3 rounded-card border border-line bg-surface p-3">
            <Phone size={16} className="mt-1 text-foreground-muted" />
            <div>
              <p className="text-body font-semibold">Conversation logged</p>
              <p className="text-caption text-foreground-muted">
                {c.loggedBy ?? userName(db, c.loggedById)} • {fmtDateTime(c.loggedAt)}{' '}
                <Badge>Call Log</Badge>
              </p>
              <p className="mt-1 text-body">{c.summary}</p>
              <p className="text-caption text-foreground-muted">
                Call Duration: {c.durationSec}s · Logged on {fmtDateTime(c.loggedAt)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function EmailsTab({ leadId, onAdd }: { leadId: string; onAdd?: () => void }) {
  const emails = useDb().emails.filter((e) => e.entityId === leadId)
  const add = onAdd ? (
    <Button variant="primary" onClick={onAdd}>
      <Plus size={14} className="mr-1" /> Send email
    </Button>
  ) : undefined
  if (emails.length === 0) {
    return (
      <EmptyState
        icon={<Mail size={28} />}
        title="No email conversations yet"
        description="Send an email to this lead to start a conversation."
        action={add}
      />
    )
  }
  return (
    <div>
      <Header title="Email Activity" action={add} />
      <ul className="flex flex-col gap-2">
        {emails.map((e) => (
          <li key={e.id} className="rounded-card border border-line p-3 text-body">
            <p className="font-semibold">{e.subject}</p>
            <p className="text-caption text-foreground-muted">{fmtDateTime(e.sentAt)}</p>
            <p className="mt-1 whitespace-pre-line">{e.body}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function DocumentsTab({ leadId }: { leadId: string }) {
  const db = useDb()
  const toast = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [who, setWho] = useState('Users')
  const [busy, setBusy] = useState(false)
  const projectId = isLive() && isServerId(leadId) ? liveProjectId() : null
  const docs = db.leadDocuments.filter(
    (d) =>
      d.entityId === leadId &&
      (who === 'Users' || (d.uploadedBy ?? userName(db, d.uploadedById)) === who),
  )

  const handleUpload = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      await uploadLeadDocument(leadId, file)
      toast('Document uploaded')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const add = (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg"
        className="hidden"
        onChange={(e) => void handleUpload(e.target.files?.[0])}
      />
      <Button
        variant="primary"
        disabled={!projectId || busy}
        title={projectId ? undefined : 'Connect to a backend project to upload documents.'}
        onClick={() => inputRef.current?.click()}
      >
        <Plus size={14} className="mr-1" /> {busy ? 'Uploading…' : 'Add documents'}
      </Button>
    </>
  )
  return (
    <div>
      <Header
        title="Documents"
        action={
          <div className="flex gap-2">
            <Select
              aria-label="Users"
              className="w-[160px]"
              options={['Users', ...db.users.map((u) => u.name)]}
              value={who}
              onChange={(e) => setWho(e.target.value)}
            />
            {add}
          </div>
        }
      />
      {docs.length === 0 ? (
        <EmptyState
          title="No documents available"
          description="Upload PDF, PNG, or JPEG documents (max 10 MB) for this lead."
          action={add}
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {docs.map((d) => (
            <li
              key={d.id}
              className="flex items-center gap-2 rounded-card border border-line p-3 text-body"
            >
              <FileText size={16} />
              <span className="truncate">{d.fileName}</span>
              <span className="ml-auto text-caption text-foreground-muted">
                {d.uploadedBy ?? userName(db, d.uploadedById)} · {fmtDateTime(d.uploadedAt)}
              </span>
              {projectId && (
                <>
                  <Button
                    aria-label={`Download ${d.fileName}`}
                    onClick={() =>
                      void downloadLeadDocumentApi(projectId, leadId, d.id, d.fileName).catch(
                        (e: unknown) => toast(errorMessage(e)),
                      )
                    }
                  >
                    <Download size={14} />
                  </Button>
                  <Button
                    aria-label={`Delete ${d.fileName}`}
                    onClick={() =>
                      void removeLeadDocument(leadId, d.id)
                        .then(() => toast('Document deleted'))
                        .catch((e: unknown) => toast(errorMessage(e)))
                    }
                  >
                    <Trash2 size={14} />
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function OpportunityTab({ leadId }: { leadId: string }) {
  const db = useDb()
  const opps = db.opportunities.filter((o) => o.leadId === leadId)
  if (opps.length === 0)
    return <EmptyState title="No opportunities" description="Convert this lead to create one." />
  return (
    <ul className="flex flex-col gap-2">
      {opps.map((o) => (
        <li
          key={o.id}
          className="flex items-center justify-between rounded-card border border-line p-3 text-body"
        >
          <Link to={`/crm/sales/opportunities/${o.id}`} className="font-medium text-info">
            {o.opportunityId}
          </Link>
          <span>
            {o.stage} · {o.configuration} · {o.preferredBudget}
          </span>
          <Badge>{o.status}</Badge>
        </li>
      ))}
    </ul>
  )
}
