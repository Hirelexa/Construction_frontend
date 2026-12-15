import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Info,
  MessageCircle,
  PhoneCall,
  Plus,
  Star,
} from 'lucide-react'
import {
  Avatar,
  Badge,
  Button,
  CopyButton,
  InlineEditField,
  MenuItem,
  MultiSelect,
  Popover,
  Select,
  useToast,
} from '@shared/components'
import { useAsync } from '@shared/api/useAsync'
import { authedFetch } from '@shared/auth/authedFetch'
import { errorMessage } from '@shared/api/client'
import { findBookings, type BookingPick } from '../../finance/api'
import { isLive, liveProjectId } from '../liveLeads'
import { isServerId } from '../leadsApi'
import { inrShort, parseRupees } from '@shared/utils/format'
import {
  MAX_CITY,
  PROPERTY_TYPES,
  PURCHASE_TIMELINES,
  sortTypes,
  timelineLabel,
  timelineOf,
} from '@shared/utils/leadPreferences'
import {
  BUDGETS,
  CONFIGURATIONS,
  CURRENT_USER_ID,
  LABELS,
  QUALIFICATIONS,
  ratingChoices,
} from '../constants'
import UserPicker from '../components/UserPicker'
import ContactPreferences from './ContactPreferences'
import LeadAudiences from './LeadAudiences'
import LeadMessages from './LeadMessages'
import LeadScore from './LeadScore'
import { StatusChip } from '../components/cells'
import { isPartnerSource } from '../partnerSource'
import { daysBetween, fmtDate, fmtDateTime, nowIso } from '../format'
import { leadFullName, toggleFavourite, updateLead } from '../services/leadService'
import { updateOpportunity } from '../services/opportunityService'
import { useDb } from '../store'
import StageTracker from './StageTracker'
import type { Label, Lead, Opportunity, QualificationStatus, Rating } from '../types'

export type QuickAction =
  'sitevisit' | 'ai' | 'costsheet' | 'transfer' | 'email' | 'edit' | 'delete'

type Props = {
  lead: Lead
  opp?: Opportunity
  onBack: () => void
  onCall: () => void
  onConvert: () => void
  onQuick: (a: QuickAction) => void
  onEditSource: () => void
  onBot: () => void
  onAiCall?: () => void
  onBook?: () => void
}

const Field = ({
  label,
  info,
  children,
}: {
  label: string
  info?: string
  children: ReactNode
}) => (
  <div>
    <div className="flex items-center gap-1 text-label text-foreground-muted">
      {label}
      {info && (
        <span title={info}>
          <Info size={11} />
        </span>
      )}
    </div>
    <div className="text-body">{children}</div>
  </div>
)

export default function DetailPanel({
  lead,
  opp,
  onBack,
  onCall,
  onConvert,
  onQuick,
  onEditSource,
  onBot,
  onAiCall,
  onBook,
}: Props) {
  const db = useDb()
  const [more, setMore] = useState(false)
  const [phone, setPhone] = useState<string | null>(null)
  const name = leadFullName(lead)
  const set = (patch: Parameters<typeof updateLead>[2]) =>
    updateLead(CURRENT_USER_ID, lead.id, patch)
  const waNumber = `${lead.countryCode}${lead.mobile}`.replace(/\D/g, '')
  const projectId = isLive() && isServerId(lead.id) ? liveProjectId() : null
  const bookingSearch = (lead.mobile || name).trim()
  const bookingsRes = useAsync<BookingPick[]>(
    projectId && bookingSearch ? `detail-booking:${projectId}:${lead.id}:${bookingSearch}` : 'detail-booking:none',
    () =>
      projectId && bookingSearch
        ? findBookings(projectId, bookingSearch).catch(() => [])
        : Promise.resolve([]),
  )
  const booked =
    bookingsRes.data?.find((b) => b.buyer.toLowerCase() === name.toLowerCase()) ??
    bookingsRes.data?.[0]

  return (
    <aside className="thin-scroll flex w-full shrink-0 flex-col gap-4 overflow-y-auto rounded-card border border-line bg-surface p-card lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:w-[320px]">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-body text-foreground-muted"
        >
          <ArrowLeft size={14} /> Back
        </button>
        {!opp && onAiCall && (
          <Button
            className="shrink-0"
            variant="outline"
            disabled={!lead.mobile}
            title={lead.mobile ? 'Start an AI voice call' : 'Add a phone number before calling'}
            onClick={onAiCall}
          >
            <PhoneCall size={14} className="mr-1" /> AI call
          </Button>
        )}
      </div>

      <div className="flex items-start gap-3">
        <Avatar name={name} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <h2 className="truncate text-heading">{name}</h2>
            <button
              type="button"
              aria-label={lead.isFavourite ? 'Remove from favourites' : 'Add to favourites'}
              aria-pressed={lead.isFavourite}
              onClick={() => toggleFavourite(lead.id)}
            >
              <Star size={16} className={lead.isFavourite ? 'fill-current text-warning' : ''} />
            </button>
          </div>
          {opp ? (
            <p className="text-caption text-foreground-muted">
              {opp.configuration.replace(' ', '')} · {opp.preferredBudget.replace(/[₹ ]/g, '')} · •{' '}
              {opp.stage}
            </p>
          ) : (
            <StatusChip status={lead.status} />
          )}
          <p className="mt-1 flex items-center gap-1 text-caption text-foreground-muted">
            {opp ? opp.opportunityId : lead.leadId}{' '}
            <CopyButton value={opp ? opp.opportunityId : lead.leadId} label="Copy ID" />
          </p>
        </div>
        <Popover
          align="right"
          trigger={({ toggle }) => (
            <button type="button" aria-label="WhatsApp" title="WhatsApp" onClick={toggle}>
              <MessageCircle size={18} className="text-brand" />
            </button>
          )}
        >
          {(close) => (
            <>
              <MenuItem
                onClick={() => (
                  close(),
                  window.open(`https://wa.me/${waNumber}`, '_blank', 'noopener')
                )}
              >
                Chat via Personal WhatsApp
              </MenuItem>
              <MenuItem onClick={() => (close(), onBot())}>View Chatbot Conversation</MenuItem>
            </>
          )}
        </Popover>
      </div>

      {booked && (
        <div className="rounded-control border border-line bg-canvas p-3 text-caption">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-foreground-ink">
              Booking #{booked.number} · Flat {booked.unit}
            </span>
            <Badge tone="success">{booked.status}</Badge>
          </div>
          <div className="mt-1.5 flex items-center gap-3">
            <Link to={`/crm/bookings?booking=${booked.id}`} className="font-medium text-brand hover:underline">
              Open booking
            </Link>
            <Link to="/crm/finance/invoices" className="text-foreground-muted hover:text-brand hover:underline">
              View in Finance
            </Link>
          </div>
        </div>
      )}

      <div className="flex gap-2">
        {booked ? (
          <Link to={`/crm/bookings?booking=${booked.id}`} className="flex-1">
            <Button className="w-full" variant="primary">
              View booking <ArrowRight size={14} className="ml-1" />
            </Button>
          </Link>
        ) : opp ? (
          <Button className="flex-1" variant="primary" onClick={onCall}>
            Log a call <ArrowRight size={14} className="ml-1" />
          </Button>
        ) : (
          <>
            <Button className="flex-1" variant="outline" onClick={onConvert}>
              Convert <ArrowRight size={14} className="ml-1" />
            </Button>
            <Button className="flex-1" variant="primary" onClick={onCall}>
              Log a call <ArrowRight size={14} className="ml-1" />
            </Button>
          </>
        )}
      </div>
      {!booked && (lead.siteVisitCompletedCount > 0 || opp) && (
        <div className="flex flex-col gap-1.5 rounded-control border border-line bg-canvas p-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-foreground-muted">
            Next step
          </div>
          <div className="flex gap-2">
            <Link to="/crm/sales/negotiations" className="flex-1">
              <Button size="sm" variant="outline" className="w-full">
                Negotiate <ArrowRight size={13} className="ml-1" />
              </Button>
            </Link>
            {onBook && (
              <Button size="sm" variant="primary" className="flex-1" onClick={onBook}>
                Book flat <ArrowRight size={13} className="ml-1" />
              </Button>
            )}
          </div>
        </div>
      )}

      <Popover
        className="w-[220px]"
        trigger={({ toggle }) => (
          <Button onClick={toggle} className="w-full">
            Quick actions <ChevronDown size={14} className="ml-2" />
          </Button>
        )}
      >
        {(close) => (
          <>
            {(
              [
                ['edit', 'Edit lead'],
                ['sitevisit', 'Site visit'],
                ['ai', 'AI content generator'],
                ['costsheet', 'Cost sheet generator'],
                ['transfer', 'Transfer lead'],
                ['email', 'Send email'],
              ] as const
            ).map(([k, l]) => (
              <MenuItem key={k} onClick={() => (close(), onQuick(k))}>
                {l}
              </MenuItem>
            ))}
            <MenuItem danger onClick={() => (close(), onQuick('delete'))}>
              Deactivate lead
            </MenuItem>
          </>
        )}
      </Popover>

      <section className="flex flex-col gap-2">
        <h3 className="text-subheading">Stage</h3>
        <StageTracker lead={lead} opp={opp} booked={Boolean(booked)} />
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-subheading">Details</h3>
        <InlineEditField
          label="Email Address"
          value={lead.email}
          onSave={(email) => set({ email })}
        />

        <div>
          <div className="text-label text-foreground-muted">Contact Number</div>
          {phone === null ? (
            <div className="flex items-center gap-2 text-body">
              🇮🇳 {lead.countryCode} {lead.mobile}
              <button
                type="button"
                aria-label="Edit Contact Number"
                onClick={() => setPhone(lead.mobile)}
              >
                ✎
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              <Select
                aria-label="Country code"
                className="w-[84px]"
                options={['+91', '+1', '+44', '+971']}
                value={lead.countryCode}
                onChange={(e) => set({ countryCode: e.target.value })}
              />
              <input
                aria-label="Contact Number"
                className="h-[38px] min-w-0 flex-1 rounded-control border border-line-input px-2 text-input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <button
                type="button"
                aria-label="Save Contact Number"
                onClick={() => (set({ mobile: phone }), setPhone(null))}
              >
                ✓
              </button>
              <button
                type="button"
                aria-label="Cancel Contact Number"
                onClick={() => setPhone(null)}
              >
                ✕
              </button>
            </div>
          )}
        </div>

        <Field label="Secondary Number">
          {lead.secondaryNumbers.map((n) => (
            <div key={n}>{n}</div>
          ))}
          <button
            type="button"
            className="flex items-center gap-1 text-brand"
            onClick={() => {
              const n = window.prompt('Secondary number')
              if (n) set({ secondaryNumbers: [...lead.secondaryNumbers, n] })
            }}
          >
            <Plus size={12} /> Add secondary
          </button>
        </Field>

        <Field label="Pre-Sales Owner (Lead Owner)">
          <UserPicker value={lead.leadOwnerId} onChange={(id) => set({ leadOwnerId: id })} />
        </Field>

        {!opp && (
          <>
            <BudgetField value={lead.budget} onSave={(budget) => set({ budget })} />
            <Field label="Property type">
              <Popover
                className="w-[220px]"
                trigger={({ toggle }) => (
                  <button
                    type="button"
                    onClick={toggle}
                    className="flex flex-wrap items-center gap-1"
                    aria-label="Select Property type"
                  >
                    {lead.propertyTypes?.length ? (
                      lead.propertyTypes.map((t) => <Badge key={t}>{t}</Badge>)
                    ) : (
                      <span className="text-brand">Add property type</span>
                    )}
                    <ChevronDown size={14} />
                  </button>
                )}
              >
                {() => (
                  <MultiSelect
                    options={PROPERTY_TYPES}
                    value={lead.propertyTypes ?? []}
                    onChange={(v) => set({ propertyTypes: sortTypes(v) })}
                    showSelectAll={false}
                  />
                )}
              </Popover>
            </Field>
            <Field label="Buying timeline">
              <Select
                aria-label="Buying timeline"
                options={PURCHASE_TIMELINES.map((t) => t.label)}
                placeholder="Not known"
                value={timelineLabel(lead.purchaseTimeline)}
                onChange={(e) => set({ purchaseTimeline: timelineOf(e.target.value) })}
              />
            </Field>
            <InlineEditField
              label="City"
              value={lead.city ?? ''}
              display={lead.city || <span className="text-brand">Add city</span>}
              onSave={(city) => set({ city: city.trim().slice(0, MAX_CITY) || undefined })}
            />
            <Field label="NRI">
              <Select
                aria-label="NRI"
                options={['No', 'Yes']}
                value={lead.nri ? 'Yes' : 'No'}
                onChange={(e) => set({ nri: e.target.value === 'Yes' })}
              />
            </Field>
          </>
        )}

        {opp && (
          <>
            <Field label="Opportunity Owner">
              <span className="flex items-center gap-2">
                <Avatar name={db.users.find((u) => u.id === opp.ownerId)?.name ?? ''} size={20} />
                <UserPicker
                  value={opp.ownerId}
                  onChange={(id) => updateOpportunity(CURRENT_USER_ID, opp.id, { ownerId: id })}
                />
              </span>
            </Field>
            <Field label="Configuration">
              <Select
                aria-label="Configuration"
                options={CONFIGURATIONS}
                value={opp.configuration}
                onChange={(e) =>
                  updateOpportunity(CURRENT_USER_ID, opp.id, { configuration: e.target.value })
                }
              />
            </Field>
            <Field label="Budget">
              <Select
                aria-label="Budget"
                options={BUDGETS}
                value={opp.preferredBudget}
                onChange={(e) =>
                  updateOpportunity(CURRENT_USER_ID, opp.id, { preferredBudget: e.target.value })
                }
              />
            </Field>
            <InlineEditField
              label="Preferred Location"
              value={opp.preferredLocation ?? ''}
              display={
                opp.preferredLocation || <span className="text-brand">Add preferred location</span>
              }
              onSave={(v) => updateOpportunity(CURRENT_USER_ID, opp.id, { preferredLocation: v })}
            />
            <BookingRequestAction oppId={opp.id} />
          </>
        )}

        <Field label="Qualification Status">
          <Select
            aria-label="Qualification Status"
            options={QUALIFICATIONS}
            value={lead.qualificationStatus}
            onChange={(e) => set({ qualificationStatus: e.target.value as QualificationStatus })}
          />
        </Field>

        <Field label="Labels">
          <Popover
            className="w-[260px]"
            trigger={({ toggle }) => (
              <button
                type="button"
                onClick={toggle}
                className="flex flex-wrap items-center gap-1"
                aria-label="Select Labels"
              >
                {lead.labels.length ? (
                  lead.labels.map((l) => <Badge key={l}>{l}</Badge>)
                ) : (
                  <span className="text-foreground-muted">Select Labels</span>
                )}
                <ChevronDown size={14} />
              </button>
            )}
          >
            {() => (
              <MultiSelect
                options={LABELS}
                value={lead.labels}
                onChange={(v) => set({ labels: v as Label[] })}
                showSelectAll={false}
              />
            )}
          </Popover>
        </Field>

        <Field label="Rating">
          <Select
            aria-label="Rating"
            options={ratingChoices(lead.rating)}
            disabled={lead.rating === 'Booked'}
            title={
              lead.rating === 'Booked' ? 'This lead has a booking. Cancel it to rate it.' : undefined
            }
            placeholder="Select Rating"
            value={lead.rating ?? ''}
            onChange={(e) => e.target.value && set({ rating: e.target.value as Rating })}
          />
        </Field>

        {!opp && <LeadScore lead={lead} />}

        <Field label="Lead Age" info="Days since the lead was created">
          {fmtDate(lead.createdAt)} · {daysBetween(lead.createdAt, nowIso())} days
        </Field>

        <div>
          <div className="text-label text-foreground-muted">Lead Source &amp; Subsource</div>
          <div className="flex items-center gap-2 text-body">
            {lead.source} - {lead.subSource}
            <button type="button" aria-label="Edit Source" onClick={onEditSource}>
              ✎
            </button>
          </div>
        </div>
        {(lead.partnerId || isPartnerSource(lead.source)) && (
          <Field label="Channel Partner" info="The partner who brought this lead">
            {lead.partnerId ? (
              <Link to={`/crm/marketing/partners/${lead.partnerId}`} className="text-info">
                {lead.partnerName || 'View partner'}
              </Link>
            ) : (
              '—'
            )}
          </Field>
        )}
        <Field label="Campaign">{lead.campaign || '—'}</Field>
        <Field label="Source Updated" info="When the source was last changed">
          {fmtDateTime(lead.sourceUpdatedAt)}
        </Field>

        <ContactPreferences lead={lead} />
        <LeadMessages lead={lead} />
        <LeadAudiences lead={lead} />

        <button
          type="button"
          aria-expanded={more}
          onClick={() => setMore(!more)}
          className="flex items-center gap-1 text-subheading"
        >
          Additional Fields <ChevronDown size={14} />
        </button>
        {more && (
          <div className="flex flex-col gap-3">
            <InlineEditField
              label="Age"
              type="number"
              value={lead.age ? String(lead.age) : ''}
              onSave={(v) => set({ age: Number(v) || undefined })}
            />
            <InlineEditField
              label="Annual Income"
              value={lead.annualIncome ?? ''}
              onSave={(annualIncome) => set({ annualIncome })}
            />
            <InlineEditField
              label="Company"
              value={lead.company ?? ''}
              onSave={(company) => set({ company })}
            />
            <InlineEditField
              label="Designation"
              value={lead.designation ?? ''}
              onSave={(designation) => set({ designation })}
            />
            <InlineEditField
              label="Referral Name"
              value={lead.referralName ?? ''}
              onSave={(referralName) => set({ referralName })}
            />
            <InlineEditField
              label="CP Accompanied Customer"
              value={lead.cpAccompaniedCustomer ?? ''}
              onSave={(cpAccompaniedCustomer) => set({ cpAccompaniedCustomer })}
            />
            <Field label="Ad ID">{lead.ad.adId || '—'}</Field>
            <Field label="Ad Name">{lead.ad.adName || '—'}</Field>
          </div>
        )}
      </section>
    </aside>
  )
}

/** The lead's budget: shown as ₹1.40 Cr, typed the way people say it (95 L, 1.4 Cr). */
function BudgetField({
  value,
  onSave,
}: {
  value: number | undefined
  onSave: (budget: number | undefined) => void
}) {
  const [error, setError] = useState('')
  return (
    <div>
      <InlineEditField
        label="Budget"
        value={value ? inrShort(value).replace('₹', '') : ''}
        display={value ? inrShort(value) : <span className="text-brand">Add budget</span>}
        onSave={(text) => {
          const parsed = parseRupees(text)
          if (Number.isNaN(parsed)) return setError('Write it like 95 L, 1.4 Cr or 9500000')
          setError('')
          onSave(parsed ?? undefined)
        }}
      />
      {error && (
        <p role="alert" className="mt-1 text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

function BookingRequestAction({ oppId }: { oppId: string }) {
  const toast = useToast()
  const projectId = liveProjectId()
  const [sending, setSending] = useState(false)
  if (!projectId) return null
  return (
    <div className="pt-1">
      <Button
        size="sm"
        variant="primary"
        disabled={sending}
        onClick={async () => {
          setSending(true)
          try {
            await authedFetch(`/projects/${projectId}/opportunities/${oppId}/booking-request`, {
              method: 'POST',
              body: {},
            })
            toast('Booking request submitted to Post-Sales CRM')
          } catch (e) {
            toast(errorMessage(e))
          } finally {
            setSending(false)
          }
        }}
      >
        {sending ? 'Submitting…' : 'Initiate Booking Request'}
      </Button>
    </div>
  )
}
