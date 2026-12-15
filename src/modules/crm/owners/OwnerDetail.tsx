import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Avatar, Badge, Button, Card, Modal, Tabs, Textarea, useToast } from '@shared/components'
import { ApiError } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { fmtDay, fmtDayYear, inr, towerLabel } from '@shared/utils/format'
import { loadBookingFinance, type BookingFinance } from '../finance/api'
import {
  customerAction,
  errorMessage,
  getCustomer,
  isApiError,
  money,
  PERM,
  type Customer,
  type CustomerAction,
  type CustomerDetail,
} from './api'
import { Fact } from './controls'
import CustomerForm from './CustomerForm'
import { useDocuments, useLoad } from './hooks'
import {
  BOOKING_STATUS_LABEL,
  BOOKING_STATUS_TONE,
  bookingRef,
  KYC_LABEL,
  KYC_TONE,
  RELATION_LABEL,
  ROLE_LABEL,
} from './labels'
import OwnerDocuments from './OwnerDocuments'

const TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'units', label: 'Units' },
  { id: 'payments', label: 'Payments' },
  { id: 'documents', label: 'Documents' },
] as const

/** How long a revealed PAN stays on screen. It is never kept anywhere else. */
const PAN_VISIBLE_MS = 30_000
/** The name the server gives an erased customer, shown even if an older copy is on screen. */
const ERASED = 'Erased customer'

type Props = {
  customerId: string
  projectId: string
  /** The customer changed (KYC, archive, edit): the directory updates its card. */
  onCustomer: (customer: Customer) => void
}

/** Owner panel: profile and KYC, units owned, payments note and documents. */
export default function OwnerDetail({ customerId, projectId, onCustomer }: Props) {
  const { state, reload, set } = useLoad(useCallback(() => getCustomer(customerId), [customerId]))
  const [tab, setTab] = useState<string>('profile')

  if (state.status !== 'ready') {
    return (
      <Card className="lg:sticky lg:top-[78px]">
        <p
          role={state.status === 'loading' ? 'status' : 'alert'}
          className="text-body text-foreground-muted"
        >
          {state.status === 'loading' ? 'Loading owner…' : state.message}
        </p>
      </Card>
    )
  }

  const owner = state.data
  const changed = (customer: Customer) => {
    set({ ...owner, ...customer })
    onCustomer(customer)
  }
  const name = owner.erased ? ERASED : owner.full_name
  const live = owner.units.filter((u) => u.booking_status !== 'cancelled')

  return (
    <Card className="flex flex-col gap-4 lg:sticky lg:top-[78px]" aria-label={`${name} details`}>
      <div className="flex flex-col items-center text-center">
        <Avatar name={name} size={64} className="bg-pale text-brand text-[18px]" />
        <h2 className="mt-2 text-heading">{name}</h2>
        <p className="text-caption text-foreground-muted">
          Added {fmtDayYear(owner.created_at)}
          {owner.is_nri ? ' · NRI' : ''}
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-1">
          {live.map((u) => (
            <Badge key={u.booking_id} tone="info">
              {u.unit_number} · {u.unit_type}
            </Badge>
          ))}
          <Badge tone={KYC_TONE[owner.kyc_status]}>{KYC_LABEL[owner.kyc_status]}</Badge>
          {owner.erased ? (
            <Badge tone="dark">Erased</Badge>
          ) : (
            owner.archived && <Badge tone="dark">Archived</Badge>
          )}
        </div>
      </div>

      <Tabs
        items={TABS.map((t) =>
          t.id === 'documents' ? { ...t, count: owner.documents.length } : t,
        )}
        active={tab}
        onChange={setTab}
        label="Owner sections"
      />

      {tab === 'profile' && (
        <Profile
          key={owner.id}
          owner={owner}
          onChanged={changed}
          onErased={(customer) => {
            changed(customer)
            reload() // the documents were deleted with the personal data
          }}
        />
      )}

      {tab === 'units' && (
        <ul className="flex flex-col gap-2">
          {owner.units.map((u) => (
            <li key={u.booking_id} className="rounded-control border border-line p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-subheading">
                  {u.unit_number} · {u.unit_type}
                </span>
                <Badge tone={BOOKING_STATUS_TONE[u.booking_status]}>
                  {BOOKING_STATUS_LABEL[u.booking_status]}
                </Badge>
              </div>
              <div className="mt-1 text-caption text-foreground-muted">
                Booking {bookingRef(u.booking_number)} · {towerLabel(u.tower)} · floor {u.floor} ·{' '}
                {ROLE_LABEL[u.role]}
                {u.share_percent ? ` (${Number(u.share_percent)}%)` : ''} ·{' '}
                {inr(money(u.agreement_value) ?? 0)} · booked {fmtDayYear(u.booked_on)}
              </div>
              {u.project_id === projectId ? (
                <Link
                  to={`/crm/owners/bookings?booking=${u.booking_id}`}
                  className="mt-1 inline-block text-caption font-medium text-brand"
                >
                  Open booking
                </Link>
              ) : (
                <p className="mt-1 text-caption text-foreground-muted">In another project</p>
              )}
            </li>
          ))}
          {owner.units.length === 0 && (
            <li className="py-4 text-center text-body text-foreground-muted">
              Not a buyer on any booking yet
            </li>
          )}
        </ul>
      )}

      {tab === 'payments' && <OwnerPayments owner={owner} />}

      {tab === 'documents' && (
        <CustomerDocuments customerId={owner.id} readOnly={owner.erased} onChanged={reload} />
      )}
    </Card>
  )
}

function OwnerPayments({ owner }: { owner: CustomerDetail }) {
  const res = useAsync<
    (BookingFinance & { bookingId: string; unitNumber: string; bookingNumber: number })[]
  >(
    `owner-payments:${owner.id}:${owner.units.map((u) => u.booking_id).join(',')}`,
    async () => {
      if (owner.units.length === 0) return []
      const settled = await Promise.all(
        owner.units.map(async (u) => {
          const fin = await loadBookingFinance(u.project_id, u.booking_id)
          return {
            ...fin,
            bookingId: u.booking_id,
            unitNumber: u.unit_number,
            bookingNumber: u.booking_number,
          }
        }),
      )
      return settled
    },
  )

  if (owner.units.length === 0) {
    return (
      <p className="py-4 text-center text-body text-foreground-muted">
        Not a buyer on any booking yet
      </p>
    )
  }
  if (res.loading) {
    return (
      <p role="status" className="py-4 text-center text-body text-foreground-muted">
        Loading payments…
      </p>
    )
  }
  if (res.error) {
    return (
      <p role="alert" className="py-4 text-center text-body text-danger">
        {errorMessage(res.error)}
      </p>
    )
  }

  const list = res.data ?? []
  return (
    <div className="flex flex-col gap-3">
      {list.map((fin) => {
        const balanceLeft = Math.max(0, fin.agreementValue - fin.received)
        return (
          <div key={fin.bookingId} className="rounded-control border border-line bg-canvas p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-subheading font-semibold">
                {bookingRef(fin.bookingNumber)} · {fin.unitNumber}
              </span>
              <Link
                to="/crm/finance/invoices"
                className="text-caption font-medium text-brand hover:underline"
              >
                Open in Finance
              </Link>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-caption">
              <div>
                <div className="text-foreground-muted">Agreement</div>
                <div className="font-semibold tabular-nums">{inr(fin.agreementValue)}</div>
              </div>
              <div>
                <div className="text-foreground-muted">Total paid</div>
                <div className="font-semibold text-success tabular-nums">{inr(fin.received)}</div>
              </div>
              <div>
                <div className="text-foreground-muted">Balance left</div>
                <div className="font-semibold tabular-nums">{inr(balanceLeft)}</div>
              </div>
            </div>
            <div className="mt-2 border-t border-line/60 pt-2">
              <div className="mb-1 text-caption font-medium text-foreground-muted">
                Transactions ({fin.payments.length})
              </div>
              {fin.payments.length === 0 ? (
                <p className="text-caption text-foreground-muted">No payments recorded yet.</p>
              ) : (
                <ul className="flex flex-col gap-1 text-caption">
                  {fin.payments.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">
                        <span className="font-mono font-medium">{p.receiptNumber}</span> ·{' '}
                        {fmtDay(p.receivedOn)} · {p.mode.toUpperCase()}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">{inr(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** The documents tab loads its own pages, so it only asks the server when it is opened. */
function CustomerDocuments(props: {
  customerId: string
  readOnly: boolean
  onChanged: () => void
}) {
  const docs = useDocuments({ customerId: props.customerId })
  return (
    <OwnerDocuments
      owner={{ customerId: props.customerId }}
      docs={docs}
      readOnly={props.readOnly}
      onChanged={props.onChanged}
    />
  )
}

function Profile({
  owner,
  onChanged,
  onErased,
}: {
  owner: CustomerDetail
  onChanged: (customer: Customer) => void
  onErased: (customer: Customer) => void
}) {
  const canEdit = useCan(PERM.edit)
  const canErase = useCan(PERM.erase)
  const [editing, setEditing] = useState(false)
  const [erasing, setErasing] = useState(false)

  if (owner.erased) {
    return (
      <p className="rounded-card border border-line bg-canvas p-3 text-body text-foreground-muted">
        This customer's personal data was erased on request. The record stays, read-only, because
        bookings and the audit log point at it.
      </p>
    )
  }

  if (editing) {
    return (
      <CustomerForm
        mode={{ kind: 'edit', customer: owner }}
        onCancel={() => setEditing(false)}
        onSaved={(customer) => {
          setEditing(false)
          onChanged(customer)
        }}
      />
    )
  }

  const address = [owner.address_line, owner.city, owner.state, owner.postal_code]
    .filter(Boolean)
    .join(', ')
  const relation = owner.relation_type
    ? [RELATION_LABEL[owner.relation_type], owner.relative_name].filter(Boolean).join(' ')
    : (owner.relative_name ?? '')

  return (
    <div className="flex flex-col gap-3">
      <Kyc owner={owner} onChanged={onChanged} />
      <dl className="grid grid-cols-2 gap-3 rounded-card border border-line bg-canvas p-3">
        <Fact label="Salutation" value={owner.salutation} />
        <Fact label="Relation" value={relation} />
        <Fact label="Phone" value={owner.phone} />
        <Fact label="Email" value={owner.email} />
        <Fact label="Alternate phone" value={owner.alternate_phone} />
        <Fact
          label="Date of birth"
          value={owner.date_of_birth ? fmtDayYear(owner.date_of_birth) : ''}
        />
        <PanFact owner={owner} />
        <Fact label="Aadhaar" value={owner.aadhaar_last4 ? `••••${owner.aadhaar_last4}` : ''} />
        <div className="col-span-2">
          <Fact label="Address" value={address} />
        </div>
        <Fact label="Landmark" value={owner.landmark} />
      </dl>
      {(canEdit || (canErase && owner.archived)) && (
        <div className="flex flex-wrap gap-2">
          {canEdit && !owner.archived && (
            <Button onClick={() => setEditing(true)}>Edit profile</Button>
          )}
          {canEdit && <ArchiveButton owner={owner} onChanged={onChanged} />}
          {canErase && owner.archived && (
            <Button onClick={() => setErasing(true)}>Erase personal data</Button>
          )}
        </div>
      )}
      {erasing && (
        <EraseDialog
          owner={owner}
          onClose={() => setErasing(false)}
          onErased={(customer) => {
            setErasing(false)
            onErased(customer)
          }}
        />
      )}
      <p className="text-caption text-foreground-muted">
        Calls and WhatsApp with owners are logged in AI calling, not here.
      </p>
    </div>
  )
}

function Kyc({ owner, onChanged }: { owner: Customer; onChanged: (c: Customer) => void }) {
  const toast = useToast()
  const canEdit = useCan(PERM.edit)
  const canVerify = useCan(PERM.verifyKyc)
  const [busy, setBusy] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')
  const status = owner.kyc_status
  const live = !owner.archived && !owner.erased

  const act = async (action: CustomerAction, done: string, withNote?: string) => {
    setBusy(true)
    try {
      const result = await customerAction(owner.id, action, {
        version: owner.version,
        note: withNote,
      })
      toast(done)
      setRejecting(false)
      setNote('')
      onChanged(result.customer)
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-card border border-line p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-subheading">KYC</span>
        <Badge tone={KYC_TONE[status]}>{KYC_LABEL[status]}</Badge>
      </div>
      {owner.kyc_reviewed_at && (
        <p className="mt-1 text-caption text-foreground-muted">
          Reviewed {fmtDayYear(owner.kyc_reviewed_at)}
        </p>
      )}
      {owner.kyc_note && (
        <p className="mt-1 text-caption text-foreground-body">Note: {owner.kyc_note}</p>
      )}
      {live && (
        <div className="mt-2 flex flex-wrap gap-2">
          {canEdit && (status === 'pending' || status === 'rejected') && (
            <Button
              disabled={busy}
              onClick={() => void act('submit_kyc', 'KYC submitted for review')}
            >
              Submit KYC for review
            </Button>
          )}
          {canVerify && status === 'submitted' && !rejecting && (
            <>
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => void act('verify_kyc', 'KYC verified')}
              >
                Verify KYC
              </Button>
              <Button disabled={busy} onClick={() => setRejecting(true)}>
                Reject KYC
              </Button>
            </>
          )}
        </div>
      )}
      {rejecting && (
        <div className="mt-2 flex flex-col gap-2">
          <Textarea
            aria-label="Reason for rejecting"
            placeholder="What is wrong or missing? The owner's team will see this note."
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button onClick={() => setRejecting(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !note.trim()}
              onClick={() => void act('reject_kyc', 'KYC rejected', note.trim())}
            >
              Reject with this note
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

/** The last four of the PAN; the full PAN only on an audited, rate-limited reveal, for 30 s. */
function PanFact({ owner }: { owner: Customer }) {
  const canReveal = useCan(PERM.revealPan)
  const [pan, setPan] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!pan) return
    const timer = setTimeout(() => setPan(null), PAN_VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [pan])

  const reveal = async () => {
    setBusy(true)
    setProblem(null)
    try {
      const result = await customerAction(owner.id, 'reveal_pan')
      setPan(result.pan ?? null)
    } catch (error) {
      if (error instanceof ApiError && error.status === 429) {
        const minutes = error.retryAfter ? Math.ceil(error.retryAfter / 60) : null
        setProblem(
          `You have revealed too many PANs.${minutes ? ` Try again in ${minutes} min.` : ''}`,
        )
      } else {
        setProblem(errorMessage(error))
      }
    } finally {
      setBusy(false)
    }
  }

  const masked = owner.pan_last4 ? `••••••${owner.pan_last4}` : ''
  return (
    <div className="min-w-0">
      <dt className="text-caption text-foreground-muted">PAN</dt>
      <dd className="flex flex-wrap items-center gap-2 text-subheading">
        <span aria-live="polite">{pan ?? (masked || '—')}</span>
        {owner.has_pan && canReveal && !pan && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void reveal()}
            className="text-caption font-medium text-brand"
          >
            Reveal
          </button>
        )}
        {pan && (
          <button
            type="button"
            onClick={() => setPan(null)}
            className="text-caption font-medium text-brand"
          >
            Hide
          </button>
        )}
      </dd>
      {problem && <p className="text-caption text-danger">{problem}</p>}
    </div>
  )
}

function ArchiveButton({
  owner,
  onChanged,
}: {
  owner: Customer
  onChanged: (c: Customer) => void
}) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const action: CustomerAction = owner.archived ? 'restore' : 'archive'
  const run = async () => {
    setBusy(true)
    try {
      const result = await customerAction(owner.id, action, { version: owner.version })
      toast(owner.archived ? 'Owner restored' : 'Owner archived')
      onChanged(result.customer)
    } catch (error) {
      toast(
        isApiError(error, 'stale_version')
          ? 'Someone else changed this owner. Reopen it and try again.'
          : errorMessage(error),
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button disabled={busy} onClick={() => void run()}>
      {owner.archived ? 'Restore' : 'Archive'}
    </Button>
  )
}

/**
 * Erasure blanks the personal data and deletes the documents; it cannot be undone. The server
 * allows it only for an archived customer after the retention period, and says when otherwise.
 */
function EraseDialog({
  owner,
  onClose,
  onErased,
}: {
  owner: Customer
  onClose: () => void
  onErased: (customer: Customer) => void
}) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const erase = async () => {
    setBusy(true)
    setProblem(null)
    try {
      const result = await customerAction(owner.id, 'erase', { version: owner.version })
      toast('Personal data erased')
      onErased(result.customer)
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      closeOnBackdrop={false}
      open
      onClose={onClose}
      title="Erase personal data"
      subtitle={`${owner.full_name} · this cannot be undone`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => void erase()}>
            Erase personal data
          </Button>
        </>
      }
    >
      <p className="text-body text-foreground-body">
        The name, phone numbers, email, address, date of birth, PAN and Aadhaar digits are blanked
        and the customer's documents are deleted. The record stays as "Erased customer" for the
        cancelled bookings and the audit log, and can no longer be edited or restored.
      </p>
      {problem && (
        <p role="alert" className="mt-3 text-body text-danger">
          {problem}
        </p>
      )}
    </Modal>
  )
}
