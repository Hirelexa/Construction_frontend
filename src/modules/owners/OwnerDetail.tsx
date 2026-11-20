import { useMemo, useState } from 'react'
import { Avatar, Badge, Card, ProgressBar, Tabs } from '@shared/components'
import { useDataset } from '@shared/data/store'
import { invoiceViews } from '@shared/data/selectors'
import { fmtDay, fmtDayYear, inr, inrShort, pct } from '@shared/utils/format'
import type { OwnerView } from './DirectoryPage'
import OwnerDocuments from './OwnerDocuments'

const TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'units', label: 'Units' },
  { id: 'payments', label: 'Payments' },
  { id: 'documents', label: 'Documents' },
] as const

const Field = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0">
    <div className="text-caption text-foreground-muted">{label}</div>
    <div className="break-words text-subheading">{value || '—'}</div>
  </div>
)

/** Owner panel: Profile, Units, Payments and Documents. Calls and WhatsApp live in AI calling. */
export default function OwnerDetail({ owner }: { owner: OwnerView }) {
  const d = useDataset()
  const [tab, setTab] = useState<string>('profile')
  const ids = new Set(owner.bookings.map((b) => b.id))
  const invoices = useMemo(() => invoiceViews(d).filter((v) => ids.has(v.bookingId)), [d, owner]) // eslint-disable-line react-hooks/exhaustive-deps
  const value = owner.bookings.reduce((s, b) => s + b.agreementValue, 0)
  const received = owner.bookings.reduce((s, b) => s + b.received, 0)
  const first = owner.bookings[0]

  return (
    <Card
      className="flex flex-col gap-4 lg:sticky lg:top-[78px]"
      aria-label={`${owner.name} details`}
    >
      <div className="flex flex-col items-center text-center">
        <Avatar name={owner.name} size={64} className="bg-pale text-brand text-[18px]" />
        <h2 className="mt-2 text-heading">{owner.name}</h2>
        <p className="text-caption text-foreground-muted">
          Owner since {fmtDayYear(owner.ownerSince)}
          {owner.coOwner ? ` · co-owner ${owner.coOwner}` : ''}
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-1">
          {owner.bookings.map((b) => (
            <Badge key={b.id} tone="info">
              {b.unitId} · {b.unit?.type}
            </Badge>
          ))}
          <Badge tone={owner.kyc === 'KYC complete' ? 'success' : 'warning'}>{owner.kyc}</Badge>
        </div>
      </div>

      <Tabs items={TABS} active={tab} onChange={setTab} label="Owner sections" variant="line" />

      {tab === 'profile' && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-card border border-line bg-canvas p-4">
            <Field label="Phone" value={owner.phone} />
            <Field
              label="PAN"
              value={owner.pan ? `${owner.pan.slice(0, 4)}••••${owner.pan.slice(-1)}` : ''}
            />
            <div className="col-span-2">
              <Field label="Email" value={owner.email} />
            </div>
            <div className="col-span-2">
              <Field
                label="Home loan"
                value={
                  first?.loanBank
                    ? `${first.loanBank} · ${inrShort(first.loanAmount ?? 0, 0)}`
                    : 'Self-funded'
                }
              />
            </div>
            <Field label="Possession" value={first?.possession ?? ''} />
            <Field label="Relationship manager" value={owner.rm} />
            <div className="col-span-2">
              <Field label="Address" value={owner.address} />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-caption">
              <span className="font-semibold">
                Paid towards {owner.bookings.map((b) => b.unitId).join(', ')}
              </span>
              <span className="text-foreground-muted">
                {inrShort(received)} of {inrShort(value)}
              </span>
            </div>
            <ProgressBar value={pct(received, value)} tone="mint" className="mt-1" label="Paid" />
          </div>
          <p className="text-caption text-foreground-muted">
            Calls and WhatsApp with owners are logged in AI calling, not here.
          </p>
        </div>
      )}

      {tab === 'units' && (
        <ul className="flex flex-col gap-2">
          {owner.bookings.map((b) => (
            <li key={b.id} className="rounded-control border border-line p-3">
              <div className="flex items-center justify-between">
                <span className="text-subheading">
                  {b.unitId} · {b.unit?.type}
                </span>
                <Badge tone="outline">{b.status}</Badge>
              </div>
              <div className="mt-1 text-caption text-foreground-muted">
                {b.id} · {inr(b.agreementValue)} · parking {b.parking ?? 'none'}
              </div>
            </li>
          ))}
        </ul>
      )}

      {tab === 'payments' && (
        <ul className="flex max-h-[420px] flex-col gap-2 overflow-y-auto">
          {invoices.map((v) => (
            <li
              key={v.id}
              className="flex items-center justify-between gap-2 rounded-control border border-line p-3"
            >
              <div className="min-w-0">
                <div className="truncate text-subheading">{v.milestone}</div>
                <div className="text-caption text-foreground-muted">
                  {v.number} · due {fmtDay(v.dueOn)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-subheading">
                  {inr(v.received)} / {inr(v.amount)}
                </div>
                <Badge
                  tone={
                    v.status === 'Paid' ? 'success' : v.status === 'Overdue' ? 'danger' : 'warning'
                  }
                >
                  {v.status}
                </Badge>
              </div>
            </li>
          ))}
          {invoices.length === 0 && (
            <li className="py-4 text-center text-body text-foreground-muted">No invoices yet</li>
          )}
        </ul>
      )}

      {tab === 'documents' && <OwnerDocuments ownerId={owner.id} />}
    </Card>
  )
}
