import { useState, type ReactNode } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { Handshake } from 'lucide-react'
import { forgetAsync, useAsync, type Async } from '@shared/api/useAsync'
import { ApiError, errorMessage } from '@shared/api/client'
import { useSession } from '@shared/auth/session'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  FormField,
  Input,
  Modal,
  Pagination,
  Select,
  Textarea,
  useToast,
  StatTile,
  Text,
  type BadgeTone,
  type Column,
} from '@shared/components'
import { fmtDayYear, inr } from '@shared/utils/format'
import {
  PORTAL_ROWS,
  loadPortalCommissions,
  loadPortalLeads,
  downloadStatement,
  loadPortalMe,
  loadPortalProjects,
  loadPortalSummary,
  registerPortalLead,
  type PortalCommission,
  type PortalLead,
  type PortalPage,
  type PortalProjectAvailability,
} from './partnerPortalApi'

const money = (value: string) => inr(Number(value))
const titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)

const COMMISSION_TONE: Record<string, BadgeTone> = {
  accrued: 'info',
  approved: 'warning',
  paid: 'success',
}

const STAGE_TONE: Record<PortalLead['stage'], BadgeTone> = {
  Submitted: 'neutral',
  Visited: 'info',
  Booked: 'success',
  Rejected: 'danger',
}

const NAV = [
  { to: '/crm/partner/home', label: 'Home' },
  { to: '/crm/partner/leads', label: 'My leads' },
  { to: '/crm/partner/projects', label: 'Projects' },
  { to: '/crm/partner/commissions', label: 'Commissions' },
  { to: '/crm/partner/profile', label: 'Profile' },
] as const

/** What to show in place of a page whose data has not arrived: loading, or why it cannot. */
function Waiting({ result }: { result: Async<unknown> }) {
  if (result.error) {
    const unlinked = result.error instanceof ApiError && result.error.status === 403
    return (
      <EmptyState
        title={unlinked ? 'Your login is not linked to a partner yet' : 'Could not load this page'}
        description={
          unlinked
            ? 'Ask the company to link your login to your partner record.'
            : result.error instanceof Error
              ? result.error.message
              : 'Try again in a moment.'
        }
      />
    )
  }
  return (
    <Text variant="body" tone="muted">
      Loading…
    </Text>
  )
}

function HomePage() {
  const session = useSession()
  const me = useAsync('partner-portal:me', loadPortalMe)
  const summary = useAsync('partner-portal:summary', loadPortalSummary)

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pale text-brand">
              <Handshake size={18} aria-hidden="true" />
            </span>
            <div>
              <Text variant="caption" tone="muted">
                Channel Partner Portal
              </Text>
              <Text as="h1" variant="heading">
                Welcome
                {(me.data?.name ?? session?.name) ? `, ${me.data?.name ?? session?.name}` : ''}
              </Text>
            </div>
          </div>
          {me.data && (
            <Badge tone={me.data.status === 'active' ? 'success' : 'warning'}>
              {me.data.partner_code} · {titleCase(me.data.status)}
            </Badge>
          )}
        </div>
      </Card>
      {summary.data ? (
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line md:grid-cols-4">
          <StatTile label="Leads" value={String(summary.data.leads)} note="Registered by you" />
          <StatTile
            label="Site visits"
            value={String(summary.data.site_visit_leads)}
            note="Leads that visited"
          />
          <StatTile
            label="Bookings"
            value={String(summary.data.bookings)}
            note={money(summary.data.booking_value)}
          />
          <StatTile
            label="Commission paid"
            value={money(summary.data.paid_net)}
            note={`${money(summary.data.outstanding_net)} still to be paid`}
          />
        </div>
      ) : (
        <Waiting result={summary} />
      )}
    </div>
  )
}

/** A paged list the portal shows: leads or commissions. */
function usePortalPage<T>(
  name: string,
  load: (page: number) => Promise<PortalPage<T>>,
  revision = 0,
) {
  const [page, setPage] = useState(1)
  const result = useAsync(`partner-portal:${name}:${page}:${revision}`, () => load(page))
  return { page, setPage, result }
}

function ListPage<T>({
  title,
  actions,
  empty,
  columns,
  rowKey,
  paged,
}: {
  title: string
  actions?: ReactNode
  empty: string
  columns: readonly Column<T>[]
  rowKey: (row: T) => string
  paged: ReturnType<typeof usePortalPage<T>>
}) {
  const { result, page, setPage } = paged
  const data = result.data
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Text as="h1" variant="heading">
          {title}
        </Text>
        {actions}
      </div>
      {data ? (
        <Card padded={false}>
          <DataTable columns={columns} rows={data.items} rowKey={rowKey} emptyMessage={empty} />
          <Pagination
            page={page}
            rows={PORTAL_ROWS}
            total={data.total}
            onPage={setPage}
            onRows={() => undefined}
            rowOptions={[PORTAL_ROWS]}
          />
        </Card>
      ) : (
        <Waiting result={result} />
      )}
    </div>
  )
}

const LEAD_COLUMNS: readonly Column<PortalLead>[] = [
  { id: 'name', header: 'Lead', render: (r) => r.name },
  { id: 'phone', header: 'Phone', render: (r) => r.phone_masked ?? '—' },
  { id: 'project', header: 'Project', render: (r) => r.project_name ?? '—' },
  {
    id: 'stage',
    header: 'Stage',
    render: (r) => <Badge tone={STAGE_TONE[r.stage]}>{r.stage}</Badge>,
  },
  { id: 'visits', header: 'Site visits', render: (r) => r.site_visit_count },
  {
    id: 'booked',
    header: 'Booked',
    render: (r) => <Badge tone={r.booked ? 'success' : 'neutral'}>{r.booked ? 'Yes' : 'No'}</Badge>,
  },
  { id: 'created', header: 'Added', render: (r) => fmtDayYear(r.created_at) },
]

function LeadsPage() {
  const [revision, setRevision] = useState(0)
  const [registering, setRegistering] = useState(false)
  const paged = usePortalPage('leads', loadPortalLeads, revision)
  return (
    <>
      <ListPage
        title="My leads"
        actions={<Button onClick={() => setRegistering(true)}>Register a lead</Button>}
        empty="No leads registered under you yet."
        columns={LEAD_COLUMNS}
        rowKey={(r) => r.id}
        paged={paged}
      />
      {registering && (
        <RegisterLeadModal
          onClose={() => setRegistering(false)}
          onDone={() => {
            forgetAsync('partner-portal:summary')
            setRevision((n) => n + 1)
            setRegistering(false)
          }}
        />
      )}
    </>
  )
}

/** A customer the partner brings. The server credits the signed-in partner and checks the rest. */
function RegisterLeadModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const me = useAsync('partner-portal:me', loadPortalMe)
  const projects = (me.data?.projects ?? []).filter((p) => p.is_active)
  const [projectId, setProjectId] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const chosen = projectId || (projects.length === 1 ? projects[0].project_id : '')
  const ready = chosen !== '' && name.trim() !== '' && phone.trim().length >= 7

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      const made = await registerPortalLead({
        project_id: chosen,
        name: name.trim(),
        phone: phone.trim(),
        ...(note.trim() ? { note: note.trim() } : {}),
      })
      toast(`Lead ${made.lead_number} registered`)
      onDone()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title="Register a lead"
      subtitle="Add a customer you are bringing to one of your projects."
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!ready || busy} onClick={() => void submit()}>
            {busy ? 'Registering…' : 'Register'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Project" required>
          <Select
            aria-label="Project"
            placeholder="Choose a project…"
            options={projects.map((p) => p.project_name)}
            value={projects.find((p) => p.project_id === chosen)?.project_name ?? ''}
            onChange={(e) =>
              setProjectId(
                projects.find((p) => p.project_name === e.target.value)?.project_id ?? '',
              )
            }
          />
        </FormField>
        <FormField label="Customer name" required>
          <Input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <FormField label="Phone number" required>
          <Input
            value={phone}
            inputMode="tel"
            maxLength={20}
            placeholder="+91 98123 45678"
            onChange={(e) => setPhone(e.target.value)}
          />
        </FormField>
        <FormField label="Note">
          <Textarea value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </FormField>
        {error && (
          <p role="alert" className="text-body text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}

const COMMISSION_COLUMNS: readonly Column<PortalCommission>[] = [
  { id: 'project', header: 'Project', render: (r) => r.project_name ?? '—' },
  {
    id: 'booking',
    header: 'Booking',
    render: (r) =>
      r.booking_number === null
        ? '—'
        : `#${r.booking_number}${r.unit_number ? ` · ${r.unit_number}` : ''}`,
  },
  { id: 'buyer', header: 'Buyer', render: (r) => r.buyer_name ?? '—' },
  { id: 'gross', header: 'Gross', render: (r) => money(r.gross_amount) },
  {
    id: 'tax',
    header: 'GST / TDS',
    render: (r) => `${money(r.gst_amount)} / ${money(r.tds_amount)}`,
  },
  { id: 'net', header: 'Net payable', render: (r) => money(r.net_payable) },
  {
    id: 'status',
    header: 'Status',
    render: (r) => (
      <Badge tone={COMMISSION_TONE[r.status] ?? 'neutral'}>{titleCase(r.status)}</Badge>
    ),
  },
  { id: 'paid', header: 'Paid on', render: (r) => (r.paid_at ? fmtDayYear(r.paid_at) : '—') },
]

function CommissionsPage() {
  const toast = useToast()
  const paged = usePortalPage('commissions', loadPortalCommissions)
  const [busy, setBusy] = useState(false)

  async function download() {
    setBusy(true)
    try {
      await downloadStatement()
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ListPage
      title="Commissions"
      actions={
        <Button disabled={busy} onClick={() => void download()}>
          {busy ? 'Preparing…' : 'Download statement'}
        </Button>
      }
      empty="No commission yet. It appears here once a booking you brought qualifies."
      columns={COMMISSION_COLUMNS}
      rowKey={(r) => r.id}
      paged={paged}
    />
  )
}

function ProjectsPage() {
  const projects = useAsync('partner-portal:projects', loadPortalProjects)
  if (!projects.data) return <Waiting result={projects} />
  return (
    <div className="flex flex-col gap-4">
      <Text as="h1" variant="heading">
        Projects
      </Text>
      {projects.data.length === 0 ? (
        <EmptyState
          title="No projects yet"
          description="You are not empanelled for any project. Ask the company to add you."
        />
      ) : (
        projects.data.map((p: PortalProjectAvailability) => (
          <Card key={p.project_id} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Text as="h2" variant="subheading">
                {p.project_name}
              </Text>
              <Badge tone={p.available > 0 ? 'success' : 'neutral'}>
                {p.available} of {p.released} units open to book
              </Badge>
            </div>
            {p.unit_types.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {p.unit_types.map((t) => (
                  <li key={t.unit_type}>
                    <Badge tone="outline">
                      {t.unit_type}: {t.available} open
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))
      )}
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-[2px] sm:flex-row sm:gap-4">
      <Text variant="caption" tone="muted" className="sm:w-40">
        {label}
      </Text>
      <Text variant="body">{children}</Text>
    </div>
  )
}

function ProfilePage() {
  const me = useAsync('partner-portal:me', loadPortalMe)
  if (!me.data) return <Waiting result={me} />
  const p = me.data
  return (
    <div className="flex flex-col gap-4">
      <Text as="h1" variant="heading">
        Profile
      </Text>
      <Card>
        <div className="flex flex-col gap-3">
          <Row label="Name">{p.name}</Row>
          <Row label="Company">{p.company_name ?? '—'}</Row>
          <Row label="Partner code">{p.partner_code}</Row>
          <Row label="Email">{p.email ?? '—'}</Row>
          <Row label="Phone">{p.phone_e164 ?? '—'}</Row>
          <Row label="PAN">{p.pan_last4 ? `•••••${p.pan_last4}` : '—'}</Row>
          <Row label="Bank account">
            {p.bank
              ? `${p.bank.account_holder} · •••• ${p.bank.account_last4} · ${p.bank.ifsc}`
              : '—'}
          </Row>
        </div>
      </Card>
      <Card>
        <Text as="h2" variant="subheading">
          Projects you are empanelled for
        </Text>
        {p.projects.length === 0 ? (
          <Text variant="body" tone="muted" className="mt-2">
            None yet.
          </Text>
        ) : (
          <ul className="mt-2 flex flex-col gap-1">
            {p.projects.map((project) => (
              <li key={project.project_id} className="flex items-center gap-2">
                <Text variant="body">{project.project_name}</Text>
                {project.rate_percent !== null && (
                  <Badge tone="info">{Number(project.rate_percent)}%</Badge>
                )}
                {!project.is_active && <Badge tone="warning">Inactive</Badge>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

export default function ChannelPartnerPortal() {
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Partner portal" className="flex flex-wrap gap-2">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `rounded-control px-3 py-2 text-body ${
                isActive
                  ? 'bg-pale font-semibold text-brand'
                  : 'text-foreground-body hover:bg-hover'
              }`
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
      <Routes>
        <Route index element={<Navigate to="/crm/partner/home" replace />} />
        <Route path="home" element={<HomePage />} />
        <Route path="leads" element={<LeadsPage />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="commissions" element={<CommissionsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/crm/partner/home" replace />} />
      </Routes>
    </div>
  )
}
