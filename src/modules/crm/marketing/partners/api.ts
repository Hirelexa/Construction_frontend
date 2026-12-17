/**
 * The Partners screens' connection to the backend (`/partners/...` and
 * `/projects/{id}/commission-rules`, see the backend's docs/PARTNERS_REQUIREMENTS.md).
 *
 * Partners belong to the organization, not to one project. Percentages arrive as decimal strings
 * ("2.50") and are sent back as strings, so nothing is rounded on the wire. The PAN and the bank
 * account number are write-only: reads carry the last four characters, and the full value is an
 * audited `reveal` action.
 */
import { allPages } from '@shared/api/projects'
import { authedFetch } from '@shared/auth/authedFetch'

export type PartnerStatus = 'pending' | 'active' | 'suspended' | 'terminated'
export type StatusAction = 'approve' | 'suspend' | 'reactivate' | 'terminate'
export type BulkActionName =
  'add_label' | 'remove_label' | 'assign_source_manager' | 'suspend' | 'reactivate'
export type Basis = 'agreement_value' | 'base_price'
export type Trigger = 'booking' | 'agreement' | 'registration' | 'collection_percent'

export const ROWS_PER_PAGE = [20, 50, 100] as const

// --- wire shapes ------------------------------------------------------------------------------

type ApiRow = {
  id: string
  name: string
  partner_code: string
  status: PartnerStatus
  company_name: string | null
  email: string | null
  phone_e164: string | null
}
type ApiPage = { items: ApiRow[]; total: number; page: number; rows: number }
type ApiFacets = {
  labels: string[]
  source_managers: Person[]
  localities: string[]
  postal_codes: string[]
}
type ApiPartner = {
  id: string
  partner_code: string
  name: string
  company_name: string | null
  phone_e164: string | null
  email: string | null
  alternate_emails: string[]
  alternate_phones: string[]
  labels: string[]
  source_manager: Person | null
  portal_user?: Person | null
  portal_invitation?: { email: string; expires_at: string } | null
  commission_percent: string | null
  existing_cp_code: string | null
  date_of_birth: string | null
  address_line: string | null
  locality: string | null
  city: string | null
  state: string | null
  postal_code: string | null
  rera_number: string | null
  gst_number: string | null
  pan_last4: string | null
  aadhaar_last4: string | null
  tds_percent: string
  bank: {
    bank_name: string | null
    account_holder: string
    account_last4: string
    ifsc: string
  } | null
  status: PartnerStatus
  status_reason: string | null
  approved_at: string | null
  version: number
  created_at: string
  updated_at: string
  projects: { project_id: string; commission_rule_id: string | null; is_active: boolean }[]
}
type ApiRule = {
  id: string
  project_id: string
  name: string
  rate_percent: string
  basis: Basis
  gst_percent: string
  is_default: boolean
  effective_from: string
  effective_to: string | null
  tranches: {
    seq: number
    label: string
    trigger: Trigger
    trigger_value: string | null
    share_percent: string
  }[]
}

// --- app shapes -------------------------------------------------------------------------------

export type Person = { id: string; name: string }

export type PartnerRow = {
  id: string
  name: string
  code: string
  status: PartnerStatus
  company: string | null
  email: string | null
  phone: string | null
}

export type PartnerPage = { items: PartnerRow[]; total: number }

export type Facets = {
  labels: string[]
  managers: Person[]
  localities: string[]
  pincodes: string[]
}

export type Partner = {
  id: string
  code: string
  name: string
  company: string | null
  phone: string | null
  email: string | null
  alternateEmails: string[]
  alternatePhones: string[]
  labels: string[]
  manager: Person | null
  /** The login that uses the partner portal as this partner, if one is linked. */
  portalUser: Person | null
  /** A portal invitation that was sent and not yet accepted. */
  portalInvitation: { email: string; expiresAt: string } | null
  /** What the partner earns by default when no commission rule of a project says otherwise. */
  commissionPercent: string | null
  existingCpCode: string | null
  dateOfBirth: string | null
  address: string | null
  locality: string | null
  city: string | null
  state: string | null
  pincode: string | null
  rera: string | null
  gst: string | null
  panLast4: string | null
  aadhaarLast4: string | null
  tdsPercent: string
  bank: { bankName: string | null; holder: string; last4: string; ifsc: string } | null
  status: PartnerStatus
  statusReason: string | null
  approvedAt: string | null
  version: number
  createdAt: string
  updatedAt: string
  projects: Empanelment[]
}

export type Empanelment = { projectId: string; ruleId: string | null; active: boolean }

export type Tranche = {
  label: string
  trigger: Trigger
  triggerValue: string | null
  share: string
}

export type Rule = {
  id: string
  projectId: string
  name: string
  rate: string
  basis: Basis
  gst: string
  isDefault: boolean
  from: string
  /** Exclusive: the first day the rule no longer applies. Null is open ended. */
  to: string | null
  tranches: Tranche[]
}

export type Project = { id: string; name: string; code: string; city: string | null }

const toRow = (r: ApiRow): PartnerRow => ({
  id: r.id,
  name: r.name,
  code: r.partner_code,
  status: r.status,
  company: r.company_name,
  email: r.email,
  phone: r.phone_e164,
})

const toPartner = (p: ApiPartner): Partner => ({
  id: p.id,
  code: p.partner_code,
  name: p.name,
  company: p.company_name,
  phone: p.phone_e164,
  email: p.email,
  alternateEmails: p.alternate_emails ?? [],
  alternatePhones: p.alternate_phones ?? [],
  labels: p.labels,
  manager: p.source_manager,
  portalUser: p.portal_user ?? null,
  portalInvitation: p.portal_invitation
    ? { email: p.portal_invitation.email, expiresAt: p.portal_invitation.expires_at }
    : null,
  commissionPercent: p.commission_percent ?? null,
  existingCpCode: p.existing_cp_code ?? null,
  dateOfBirth: p.date_of_birth ?? null,
  address: p.address_line,
  locality: p.locality,
  city: p.city,
  state: p.state,
  pincode: p.postal_code,
  rera: p.rera_number,
  gst: p.gst_number,
  panLast4: p.pan_last4,
  aadhaarLast4: p.aadhaar_last4 ?? null,
  tdsPercent: p.tds_percent,
  bank: p.bank && {
    bankName: p.bank.bank_name,
    holder: p.bank.account_holder,
    last4: p.bank.account_last4,
    ifsc: p.bank.ifsc,
  },
  status: p.status,
  statusReason: p.status_reason,
  approvedAt: p.approved_at,
  version: p.version,
  createdAt: p.created_at,
  updatedAt: p.updated_at,
  projects: p.projects.map((e) => ({
    projectId: e.project_id,
    ruleId: e.commission_rule_id,
    active: e.is_active,
  })),
})

const toRule = (r: ApiRule): Rule => ({
  id: r.id,
  projectId: r.project_id,
  name: r.name,
  rate: r.rate_percent,
  basis: r.basis,
  gst: r.gst_percent,
  isDefault: r.is_default,
  from: r.effective_from,
  to: r.effective_to,
  tranches: [...r.tranches]
    .sort((a, b) => a.seq - b.seq)
    .map((t) => ({
      label: t.label,
      trigger: t.trigger,
      triggerValue: t.trigger_value,
      share: t.share_percent,
    })),
})

// --- the Partner List -------------------------------------------------------------------------

export type PartnerFilter = {
  q: string
  status: PartnerStatus[]
  label: string[]
  manager: string[]
  locality: string[]
  pincode: string[]
}

/** The list's filters as the API's query string (repeated keys for several values). */
export function filterQuery(f: PartnerFilter): URLSearchParams {
  const params = new URLSearchParams()
  const q = f.q.trim()
  if (q) params.set('q', q)
  f.status.forEach((v) => params.append('status', v))
  f.label.forEach((v) => params.append('label', v))
  f.manager.forEach((v) => params.append('source_manager_id', v))
  f.locality.forEach((v) => params.append('locality', v))
  f.pincode.forEach((v) => params.append('postal_code', v))
  return params
}

/** The same filters as a request body, for bulk actions on "everything matching". */
const filterBody = (f: PartnerFilter) => ({
  status: f.status,
  label: f.label,
  source_manager_id: f.manager,
  locality: f.locality,
  postal_code: f.pincode,
  q: f.q.trim() || null,
})

export async function listPartners(
  filter: PartnerFilter,
  page: number,
  rows: number,
): Promise<PartnerPage> {
  const params = filterQuery(filter)
  params.set('page', String(page))
  params.set('rows', String(rows))
  const data = await authedFetch<ApiPage>(`/partners?${params}`)
  return { items: data.items.map(toRow), total: data.total }
}

let facetsInFlight: Promise<Facets> | null = null

/** The filter choices. Callers asking at the same time share one request; nothing is kept after. */
export function loadFacets(): Promise<Facets> {
  facetsInFlight ??= authedFetch<ApiFacets>('/partners/facets')
    .then((f) => ({
      labels: f.labels,
      managers: f.source_managers,
      localities: f.localities,
      pincodes: f.postal_codes,
    }))
    .finally(() => {
      facetsInFlight = null
    })
  return facetsInFlight
}

/** Download: the list's filters and columns as CSV. The server audits it. */
export async function exportPartners(filter: PartnerFilter): Promise<void> {
  const query = filterQuery(filter).toString()
  const blob = await authedFetch<Blob>(`/partners/export${query ? `?${query}` : ''}`, {
    responseAs: 'blob',
  })
  if (typeof URL.createObjectURL !== 'function') return
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'partners.csv'
  link.click()
  URL.revokeObjectURL(url)
}

export type BulkRequest = {
  action: BulkActionName
  /** The selected rows, or null for every partner matching `filter`. */
  ids: string[] | null
  filter: PartnerFilter
  label?: string
  /** For `assign_source_manager`: null unassigns. */
  managerId?: string | null
  reason?: string
}

export type BulkResult = {
  changed: number
  skipped: number
  skippedPartners: { id: string; code: string | null; reason: string }[]
}

export async function bulkAction(req: BulkRequest): Promise<BulkResult> {
  const body: Record<string, unknown> = { action: req.action }
  if (req.ids) body.partner_ids = req.ids
  else body.filters = filterBody(req.filter)
  if (req.label !== undefined) body.label = req.label
  if (req.action === 'assign_source_manager') body.source_manager_id = req.managerId ?? null
  if (req.reason !== undefined) body.reason = req.reason
  const r = await authedFetch<{
    changed: number
    skipped: number
    skipped_partners: { id: string; partner_code: string | null; reason: string }[]
  }>('/partners/actions', { method: 'POST', body })
  return {
    changed: r.changed,
    skipped: r.skipped,
    skippedPartners: r.skipped_partners.map((s) => ({
      id: s.id,
      code: s.partner_code,
      reason: s.reason,
    })),
  }
}

// --- one partner ------------------------------------------------------------------------------

export async function getPartner(id: string): Promise<Partner> {
  return toPartner(await authedFetch<ApiPartner>(`/partners/${id}`))
}

/**
 * The fields of the create and edit bodies, in the API's names. On edit, only changed fields are
 * sent; `null` clears a field. `pan` and `bank` are write-only.
 */
export type PartnerPayload = {
  name?: string
  company_name?: string | null
  phone_e164?: string | null
  email?: string | null
  alternate_emails?: string[]
  alternate_phones?: string[]
  labels?: string[]
  source_manager_id?: string | null
  commission_percent?: string | null
  existing_cp_code?: string | null
  date_of_birth?: string | null
  aadhaar?: string | null
  address_line?: string | null
  locality?: string | null
  city?: string | null
  state?: string | null
  postal_code?: string | null
  rera_number?: string | null
  gst_number?: string | null
  pan?: string | null
  tds_percent?: string
  bank?: {
    account_holder: string
    account_number: string
    ifsc: string
    bank_name: string | null
  } | null
}

// --- the Partners Dashboard -------------------------------------------------------------------

type ApiAnalyticsRow = {
  id: string
  partner_code: string
  name: string
  status: PartnerStatus
  company_name: string | null
  leads: number
  site_visit_leads: number
  booked_leads: number
  bookings: number
  booking_value: string
  commission_estimate: string | null
}

export type PartnerAnalyticsRow = {
  id: string
  code: string
  name: string
  status: PartnerStatus
  company: string | null
  leads: number
  siteVisits: number
  bookings: number
  bookingValue: number
  /** An estimate from the commission rules; null when no rate applies. */
  commission: number | null
}

export async function listPartnerAnalytics(
  q: string,
  page: number,
  rows: number,
): Promise<{ items: PartnerAnalyticsRow[]; total: number }> {
  const params = new URLSearchParams({ page: String(page), rows: String(rows) })
  if (q.trim()) params.set('q', q.trim())
  const data = await authedFetch<{ items: ApiAnalyticsRow[]; total: number }>(
    `/partners/analytics?${params}`,
  )
  return {
    total: data.total,
    items: data.items.map((r) => ({
      id: r.id,
      code: r.partner_code,
      name: r.name,
      status: r.status,
      company: r.company_name,
      leads: r.leads,
      siteVisits: r.site_visit_leads,
      bookings: r.bookings,
      bookingValue: Number(r.booking_value),
      commission: r.commission_estimate === null ? null : Number(r.commission_estimate),
    })),
  }
}

export async function exportPartnerAnalytics(q: string): Promise<void> {
  const params = new URLSearchParams()
  if (q.trim()) params.set('q', q.trim())
  const blob = await authedFetch<Blob>(`/partners/analytics/export?${params}`, {
    responseAs: 'blob',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'partner-analytics.csv'
  link.click()
  URL.revokeObjectURL(url)
}

export async function createPartner(body: PartnerPayload): Promise<Partner> {
  return toPartner(await authedFetch<ApiPartner>('/partners', { method: 'POST', body }))
}

/** `version` is the one read last: someone else's change in between is refused with a 409. */
export async function updatePartner(
  id: string,
  version: number,
  changes: PartnerPayload,
): Promise<Partner> {
  return toPartner(
    await authedFetch<ApiPartner>(`/partners/${id}`, {
      method: 'PATCH',
      body: { version, ...changes },
    }),
  )
}

export async function runStatusAction(
  id: string,
  action: StatusAction,
  reason?: string,
): Promise<Partner> {
  const body: Record<string, unknown> = { action }
  if (reason) body.reason = reason.trim()
  return toPartner(
    await authedFetch<ApiPartner>(`/partners/${id}/actions`, { method: 'POST', body }),
  )
}

/** The full PAN or bank account number. Each reveal is written to the audit log. */
export async function reveal(id: string, what: 'pan' | 'bank'): Promise<string> {
  const out = await authedFetch<{ value: string }>(`/partners/${id}/actions`, {
    method: 'POST',
    body: { action: what === 'pan' ? 'reveal_pan' : 'reveal_bank' },
  })
  return out.value
}

/** Replace the projects the partner is empanelled for; projects left out are removed. */
export async function setProjects(id: string, projects: Empanelment[]): Promise<Partner> {
  return toPartner(
    await authedFetch<ApiPartner>(`/partners/${id}/projects`, {
      method: 'PUT',
      body: {
        projects: projects.map((p) => ({
          project_id: p.projectId,
          commission_rule_id: p.ruleId,
          is_active: p.active,
        })),
      },
    }),
  )
}

// --- projects, people and commission rules ----------------------------------------------------

export async function listProjects(): Promise<Project[]> {
  const items = await allPages<Project>('/projects', 100)
  return items.map((p) => ({ id: p.id, name: p.name, code: p.code, city: p.city }))
}

export async function listRules(projectId: string): Promise<Rule[]> {
  const items = await allPages<ApiRule>(`/projects/${projectId}/commission-rules`, 100)
  return items.map(toRule)
}

export type RulePayload = {
  name?: string
  rate_percent?: string
  basis?: Basis
  gst_percent?: string
  is_default?: boolean
  effective_from?: string
  effective_to?: string | null
  tranches?: {
    label: string
    trigger: Trigger
    trigger_value: string | null
    share_percent: string
  }[]
}

export const tranchePayload = (t: Tranche) => ({
  label: t.label.trim(),
  trigger: t.trigger,
  trigger_value: t.trigger === 'collection_percent' ? t.triggerValue : null,
  share_percent: t.share,
})

export async function createRule(projectId: string, body: RulePayload): Promise<Rule> {
  return toRule(
    await authedFetch<ApiRule>(`/projects/${projectId}/commission-rules`, {
      method: 'POST',
      body,
    }),
  )
}

export async function updateRule(
  projectId: string,
  ruleId: string,
  changes: RulePayload,
): Promise<Rule> {
  return toRule(
    await authedFetch<ApiRule>(`/projects/${projectId}/commission-rules/${ruleId}`, {
      method: 'PATCH',
      body: changes,
    }),
  )
}

type ApiMember = {
  kind: 'user' | 'invitation'
  id: string
  name: string
  email: string
  status: string
}

/**
 * The people who can be a source manager. Everyone with users access is listed; otherwise the
 * managers already in use and the signed-in person. The server checks the choice either way.
 */
export async function listPeople(self: Person, canListUsers: boolean): Promise<Person[]> {
  const found = new Map<string, string>([[self.id, self.name]])
  const facets = await loadFacets()
  facets.managers.forEach((m) => found.set(m.id, m.name))
  if (canListUsers) {
    try {
      const members = await allPages<ApiMember>('/admin/users?module=crm', 20)
      members
        .filter((m) => m.kind === 'user' && m.status === 'active')
        .forEach((m) => found.set(m.id, m.name || m.email))
    } catch {
      /* the short list above still works */
    }
  }
  return [...found].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))
}

/** Link the partner to the login that uses the partner portal as them, or clear it with null. */
export async function setPortalUser(id: string, userId: string | null): Promise<Partner> {
  return toPartner(
    await authedFetch<ApiPartner>(`/partners/${id}/portal-user`, {
      method: 'PUT',
      body: { user_id: userId },
    }),
  )
}

/** Active people with CRM access, for choosing the partner's portal login. */
export async function listPortalCandidates(): Promise<(Person & { email: string })[]> {
  const members = await allPages<ApiMember>('/admin/users?module=crm', 20)
  return members
    .filter((m) => m.kind === 'user' && m.status === 'active')
    .map((m) => ({ id: m.id, name: m.name || m.email, email: m.email }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Email the partner a link to set a password and open the portal. The new login is linked to this
 * partner when they accept, so there is no second step. Sending again replaces the earlier link.
 */
export async function invitePartnerToPortal(
  partnerId: string,
  email: string,
  name: string,
): Promise<void> {
  await authedFetch('/admin/invitations', {
    method: 'POST',
    body: {
      email,
      name,
      target_type: 'module',
      target_module_id: 'crm',
      partner_id: partnerId,
    },
  })
}
