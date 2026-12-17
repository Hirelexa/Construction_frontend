import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Eye, EyeOff, Pencil, Phone, Plus, X } from 'lucide-react'
import { ApiError, errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { Avatar, Badge, Button, Card, EmptyState, useToast } from '@shared/components'
import { cn } from '@shared/utils/cn'
import { fmtDayTime, fmtDayYear, toLocalMinute } from '@shared/utils/format'
import { getPartner, reveal, type Partner, type StatusAction } from './api'
import { StatusActionModal } from './actions'
import EmpanelmentCard from './EmpanelmentCard'
import PortalAccessCard from './PortalAccessCard'
import { Field } from './fields'
import { ACTION_LABEL, NEXT_ACTIONS, STATUS_LABEL, STATUS_TONE, phoneText, pctText } from './format'
import PartnerFormDrawer from './PartnerFormDrawer'
import PartnerLeads from './PartnerLeads'
import { PartnerCommissionsCard } from './PartnerCommissionsPage'
import { AddLeadDrawer } from '../../sales/components/LeadFormDrawers'
import { useLiveProject } from '../../sales/liveLeads'

const when = (iso: string | null) => (iso ? fmtDayTime(toLocalMinute(iso)) : '')

/**
 * The Add lead form saves through the project's live leads, which nothing else on this page loads.
 * Without them it would offer demo sources and save nothing, so it opens once they are there.
 */
function PartnerLeadDrawer({ partner, onClose }: { partner: Partner; onClose: () => void }) {
  const { state } = useLiveProject()
  const toast = useToast()
  const failed = state === 'error' || state === 'no-project'
  useEffect(() => {
    if (!failed) return
    toast('The project could not be loaded, so a lead cannot be added now. Try again.')
    onClose()
    // Once, when loading fails: the callbacks are new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed])
  return (
    <AddLeadDrawer
      open={state === 'live'}
      defaultSource="Channel Partner"
      defaultPartner={{ id: partner.id, name: `${partner.name} (${partner.code})` }}
      onClose={onClose}
    />
  )
}

/** A last-four value with an audited "reveal" for people allowed to see the whole of it. */
function Secret({
  partnerId,
  what,
  last4,
}: {
  partnerId: string
  what: 'pan' | 'bank'
  last4: string | null
}) {
  const canReveal = useCan('partners:reveal_bank')
  const toast = useToast()
  const [value, setValue] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (!last4) return null
  const label = what === 'pan' ? 'PAN' : 'account number'
  return (
    <span className="inline-flex items-center gap-2">
      <span className="font-mono tracking-wide">{value ?? `••••${last4}`}</span>
      {canReveal &&
        (value ? (
          <button
            type="button"
            aria-label={`Hide ${label}`}
            title="Hide"
            onClick={() => setValue(null)}
            className="text-foreground-muted hover:text-brand"
          >
            <EyeOff size={14} />
          </button>
        ) : (
          <button
            type="button"
            aria-label={`Reveal ${label}`}
            title="Reveal (recorded in the audit log)"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              reveal(partnerId, what)
                .then(setValue, (e: unknown) => toast(errorMessage(e)))
                .finally(() => setBusy(false))
            }}
            className="text-foreground-muted hover:text-brand"
          >
            <Eye size={14} />
          </button>
        ))}
    </span>
  )
}

/** What approval still needs, for a pending partner. RERA is required by default (server setting). */
function ApprovalChecklist({ partner }: { partner: Partner }) {
  const items: [string, boolean][] = [
    ['PAN', partner.panLast4 !== null],
    ['Bank details', partner.bank !== null],
    ['RERA number', partner.rera !== null],
  ]
  const ready = items.every(([, ok]) => ok)
  return (
    <Card className={cn('flex flex-col gap-2', ready ? 'border-success' : 'border-warning')}>
      <h2 className="text-subheading">
        {ready ? 'Ready for approval' : 'Before approval, add the missing details'}
      </h2>
      <ul className="flex flex-wrap gap-x-5 gap-y-1">
        {items.map(([label, ok]) => (
          <li key={label} className="flex items-center gap-1 text-body">
            {ok ? (
              <Check size={14} className="text-success" />
            ) : (
              <X size={14} className="text-danger" />
            )}
            {label}
          </li>
        ))}
      </ul>
    </Card>
  )
}

export default function PartnerDetailPage() {
  const { partnerId = '' } = useParams()
  const toast = useToast()
  const canManage = useCan('partners:manage')
  const canApprove = useCan('partners:approve')
  const canSalesEdit = useCan('sales:edit')
  const canPresalesEdit = useCan('presales:edit')
  const canAddLead = canSalesEdit || canPresalesEdit
  const [version, setVersion] = useState(0)
  const loaded = useAsync(`partner|${partnerId}|${version}`, () => getPartner(partnerId))
  // The latest copy the server sent back after a change, until the next load catches up.
  const [fresh, setFresh] = useState<Partner | null>(null)
  const [editing, setEditing] = useState(false)
  const [addingLead, setAddingLead] = useState(false)
  const [leadRev, setLeadRev] = useState(0)
  const [action, setAction] = useState<StatusAction | null>(null)

  const partner =
    fresh?.id === partnerId && (!loaded.data || fresh.version >= loaded.data.version)
      ? fresh
      : loaded.data?.id === partnerId
        ? loaded.data
        : undefined
  /** Every change answers with the whole partner, so the page shows that without asking again. */
  const saved = (p: Partner) => setFresh(p)

  const back = (
    <Link
      to="/crm/partners"
      className="flex w-fit items-center gap-1 text-caption font-medium text-foreground-body"
    >
      <ArrowLeft size={14} /> Partner list
    </Link>
  )

  if (loaded.error && !partner) {
    const missing = loaded.error instanceof ApiError && loaded.error.status === 404
    return (
      <div className="flex flex-col gap-4">
        {back}
        <EmptyState
          title={missing ? 'Partner not found' : 'Could not load this partner'}
          description={
            missing ? 'It may have been removed, or the link is wrong.' : errorMessage(loaded.error)
          }
          action={
            missing ? undefined : (
              <Button onClick={() => setVersion((v) => v + 1)}>Try again</Button>
            )
          }
        />
      </div>
    )
  }
  if (!partner) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <p className="text-body text-foreground-muted">Loading partner…</p>
      </div>
    )
  }

  const p = partner
  const actions = canApprove ? NEXT_ACTIONS[p.status] : []
  const editable = canManage && p.status !== 'terminated'

  return (
    <div className="flex flex-col gap-4">
      {back}

      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Avatar name={p.name} size={56} className="text-[16px]" />
          <div className="min-w-0">
            <div className="text-eyebrow uppercase text-foreground-muted">Partner · {p.code}</div>
            <h1 className="text-title text-foreground-ink">{p.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-1">
              <Badge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Badge>
              {p.company && <span className="text-body text-foreground-muted">{p.company}</span>}
              {p.labels.map((l) => (
                <Badge key={l} tone="outline">
                  {l}
                </Badge>
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {p.phone && (
            <a
              href={`tel:${p.phone}`}
              className="inline-flex h-[38px] items-center rounded-control border border-line-button bg-surface px-[17px] text-button text-foreground-ink"
            >
              <Phone size={14} className="mr-2" /> Call
            </a>
          )}
          {canAddLead && p.status === 'active' && (
            <Button variant="primary" onClick={() => setAddingLead(true)}>
              <Plus size={14} className="mr-1.5" /> Add lead
            </Button>
          )}
          {editable && (
            <Button onClick={() => setEditing(true)}>
              <Pencil size={14} className="mr-2" /> Edit
            </Button>
          )}
          {actions.map((a) => (
            <Button
              key={a}
              variant={a === 'approve' || a === 'reactivate' ? 'primary' : 'outline'}
              className={a === 'terminate' ? 'text-danger' : undefined}
              onClick={() => setAction(a)}
            >
              {ACTION_LABEL[a]}
            </Button>
          ))}
        </div>
      </Card>

      {p.statusReason && (p.status === 'suspended' || p.status === 'terminated') && (
        <div
          role="status"
          className="rounded-control bg-warning-soft px-3 py-2 text-body text-warning"
        >
          {STATUS_LABEL[p.status]}: {p.statusReason}
        </div>
      )}
      {p.status === 'pending' && <ApprovalChecklist partner={p} />}

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3">
            <h2 className="text-heading">Contact</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Mobile">{phoneText(p.phone)}</Field>
              <Field label="Email">{p.email}</Field>
              <Field label="Source manager">{p.manager?.name}</Field>
              <Field label="Company or firm">{p.company}</Field>
            </div>
          </Card>

          <Card className="flex flex-col gap-3">
            <h2 className="text-heading">Address</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label="Address">{p.address}</Field>
              </div>
              <Field label="Locality">{p.locality}</Field>
              <Field label="City">{p.city}</Field>
              <Field label="State">{p.state}</Field>
              <Field label="Pincode">{p.pincode}</Field>
            </div>
          </Card>

          <Card className="flex flex-col gap-3">
            <h2 className="text-heading">Tax and compliance</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="RERA number">{p.rera}</Field>
              <Field label="GSTIN">{p.gst}</Field>
              <Field label="PAN">
                <Secret partnerId={p.id} what="pan" last4={p.panLast4} />
              </Field>
              <Field label="TDS">{pctText(p.tdsPercent)}</Field>
            </div>
          </Card>

          <Card className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-heading">Bank account</h2>
              <span className="text-caption text-foreground-muted">Stored encrypted</span>
            </div>
            {p.bank ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Account holder">{p.bank.holder}</Field>
                <Field label="Bank">{p.bank.bankName}</Field>
                <Field label="Account number">
                  <Secret partnerId={p.id} what="bank" last4={p.bank.last4} />
                </Field>
                <Field label="IFSC">{p.bank.ifsc}</Field>
              </div>
            ) : (
              <p className="text-body text-foreground-muted">No bank details on record.</p>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <EmpanelmentCard partner={p} onSaved={saved} />
          <PortalAccessCard partner={p} onSaved={saved} />
          <PartnerLeads key={leadRev} partnerId={p.id} />
          <PartnerCommissionsCard partnerId={p.id} title="Commissions" />
          <Card className="flex flex-col gap-3">
            <h2 className="text-heading">Record</h2>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Partner code">{p.code}</Field>
              <Field label="Status">{STATUS_LABEL[p.status]}</Field>
              <Field label="Approved">{when(p.approvedAt)}</Field>
              <Field label="Added">{fmtDayYear(toLocalMinute(p.createdAt))}</Field>
              <div className="col-span-2">
                <Field label="Last changed">{when(p.updatedAt)}</Field>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <PartnerFormDrawer
        open={editing}
        partner={p}
        onClose={() => setEditing(false)}
        onSaved={(next) => {
          setEditing(false)
          saved(next)
          toast('Partner saved')
        }}
      />
      {action && (
        <StatusActionModal
          partner={p}
          action={action}
          onClose={() => setAction(null)}
          onDone={(next) => {
            setAction(null)
            saved(next)
            toast(`${next.code} is now ${STATUS_LABEL[next.status].toLowerCase()}`)
          }}
        />
      )}
      {addingLead && (
        <PartnerLeadDrawer
          partner={p}
          onClose={() => {
            setAddingLead(false)
            setLeadRev((r) => r + 1)
          }}
        />
      )}
    </div>
  )
}
