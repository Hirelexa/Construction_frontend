import { ArrowLeft, FileText, Info } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useCan } from '@shared/auth/useCan'
import { isBackendId } from '@shared/planning'
import { Badge, Card, CopyButton, SectionNav, Text } from '@shared/components'
import { fmtDate, fmtRupees } from '../format'
import { userName } from '../services/activityService'
import { useDb } from '../store'

const SECTIONS = [
  { id: 'agreement', label: 'Agreement/ Registration details' },
  { id: 'joint', label: 'Joint Purchaser' },
  { id: 'bank', label: 'Bank details' },
  { id: 'unit', label: 'Unit details' },
  { id: 'cost', label: 'Cost Sheet' },
  { id: 'proof', label: 'Proof of Payment' },
  { id: 'terms', label: 'Terms and Conditions' },
  { id: 'declaration', label: 'Declaration' },
]

function Grid({ items }: { items: [string, string | number | undefined][] }) {
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="text-label text-foreground-muted">{k}</dt>
          <dd className="text-body text-foreground-ink">{v === undefined || v === '' ? '—' : v}</dd>
        </div>
      ))}
    </dl>
  )
}

function Section({
  id,
  title,
  hint,
  children,
}: {
  id: string
  title: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <section id={id} className="scroll-mt-4">
      <Card>
        <Text as="h2" variant="heading">
          {title}
        </Text>
        {hint && (
          <Text variant="desc" tone="muted" className="mb-4">
            {hint}
          </Text>
        )}
        {children}
      </Card>
    </section>
  )
}

export default function BookingDetailPage() {
  const { bookingId } = useParams()
  const db = useDb()
  const canViewFinance = useCan('finance:view')
  const b = db.bookings.find((x) => x.id === bookingId)
  if (!b) {
    return (
      <div>
        <Link to="/crm/sales/bookings">Back to bookings</Link>
        <Text as="h1" variant="heading">
          Booking not found
        </Text>
      </div>
    )
  }
  const f = b.form

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/crm/sales/bookings"
        className="inline-flex items-center gap-1 text-body text-foreground-muted"
      >
        <ArrowLeft size={14} /> Back
      </Link>
      {/* Only a booking that came from the server has a database ID; a seeded or local one has not. */}
      {canViewFinance && isBackendId(b.id) && (
        <Link
          to={`/crm/finance/statements/${b.id}`}
          className="inline-flex w-fit items-center gap-1 text-body font-medium text-brand hover:underline"
        >
          Customer payment statement
        </Link>
      )}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Text as="h1" variant="title">
              {b.unitNumber} • {b.tower}
            </Text>
            <Badge tone="dark">Booked</Badge>
          </div>
          <Text variant="body" tone="muted">
            Initiated By: {userName(db, b.initiatedById)} (Sales)
          </Text>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['Owner', b.ownerName],
            ['Configuration', b.configuration],
            ['TSC', fmtRupees(b.tsc)],
            ['Amount Paid', fmtRupees(b.amountPaid)],
            ['Area', `${b.areaSqft.toLocaleString('en-IN')} sq ft`],
            ['Booking Date', fmtDate(b.bookingDate)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="flex items-center gap-1 text-label text-foreground-muted">
                {k}
                {k === 'TSC' && (
                  <span title="Total Sale Consideration">
                    <Info size={12} />
                  </span>
                )}
              </dt>
              <dd className="text-body">{v}</dd>
            </div>
          ))}
          <div>
            <dt className="text-label text-foreground-muted">Booking ID</dt>
            <dd className="flex items-center gap-1 text-body">
              {b.bookingId} <CopyButton value={b.bookingId} label="Copy booking ID" />
            </dd>
          </div>
        </dl>
      </Card>

      <div role="tablist" className="border-b border-line">
        <button
          type="button"
          role="tab"
          aria-selected
          className="inline-flex h-10 items-center gap-2 border-b-2 border-brand px-3 font-semibold"
        >
          <FileText size={14} /> Form
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <SectionNav sections={SECTIONS} />
        <div className="flex min-w-0 flex-col gap-4">
          <Section
            id="agreement"
            title="Agreement/ Registration details"
            hint="Provide the necessary details for agreement/registration"
          >
            <Grid
              items={[
                ['Type', f.type],
                ['Prefix', 'Mr.'],
                ['Full Name', f.fullName],
                ['Relation', 'S/O'],
                ['Guardian Name', ''],
                ['Date of Birth', f.dob],
                ['Email Address', f.email],
                ['Alternate Email Address', ''],
                ['Mobile Number', f.mobile],
                ['PAN', ''],
                ['Aadhaar', ''],
                ['Address', ''],
              ]}
            />
          </Section>
          <Section id="joint" title="Joint Purchaser">
            {f.jointPurchasers.length === 0 ? (
              <Text variant="body" tone="muted">
                No joint purchaser added.
              </Text>
            ) : (
              f.jointPurchasers.map((j, i) => (
                <div key={j.email} className="mb-4 last:mb-0">
                  <Text variant="subheading" className="mb-2">
                    Joint Purchaser {i + 1}
                  </Text>
                  <Grid
                    items={[
                      ['Full Name', j.fullName],
                      ['Relation', j.relation],
                      ['Email Address', j.email],
                      ['Mobile Number', j.mobile],
                    ]}
                  />
                </div>
              ))
            )}
          </Section>
          <Section id="bank" title="Bank details">
            <Grid
              items={[
                ['Bank name', f.bank.bankName],
                ['Loan amount', f.bank.loanAmount ? fmtRupees(f.bank.loanAmount) : ''],
                ['Account no.', f.bank.accountNo],
                ['IFSC', f.bank.ifsc],
                ['Sanction letter', f.bank.sanctionLetter],
              ]}
            />
          </Section>
          <Section id="unit" title="Unit details" hint="Review the details of the selected unit">
            <Grid
              items={[
                ['Tower Name', b.tower],
                ['Floor No', b.floorNo],
                ['Flat No', b.unitNumber],
                ['BHK', b.configuration],
                ['Facing', f.facing],
                ['Total Area (Sq.Ft)', b.areaSqft],
                ['Corpus Fund', fmtRupees(f.corpusFund)],
                ['Maintenance Deposit', fmtRupees(f.maintenanceDeposit)],
              ]}
            />
          </Section>
          <Section id="cost" title="Cost Sheet">
            {f.costItems.length === 0 ? (
              <Text variant="body" tone="muted">
                Cost sheet not generated yet.
              </Text>
            ) : (
              <table className="w-full text-body">
                <tbody>
                  {[...f.costItems, ['Total', b.tsc] as [string, number]].map(([k, v]) => (
                    <tr key={k} className="border-b border-line last:border-0">
                      <td className={k === 'Total' ? 'py-2 font-semibold' : 'py-2'}>{k}</td>
                      <td className="py-2 text-right">{fmtRupees(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>
          <Section id="proof" title="Proof of Payment">
            {f.payments.length === 0 ? (
              <Text variant="body" tone="muted">
                {b.amountPaid > 0
                  ? `Amount paid: ${fmtRupees(b.amountPaid)}. Each payment is listed in Finance, under `
                  : 'No payments recorded. Payments are listed in Finance, under '}
                {canViewFinance ? (
                  <Link
                    to="/crm/finance/invoices"
                    className="font-medium text-brand hover:underline"
                  >
                    Invoices &amp; payments
                  </Link>
                ) : (
                  'Invoices & payments'
                )}
                .
              </Text>
            ) : (
              f.payments.map((p) => (
                <div key={p.reference} className="mb-4 last:mb-0">
                  <Grid
                    items={[
                      ['Date', fmtDate(p.date)],
                      ['Mode', p.mode],
                      ['Reference', p.reference],
                      ['Amount', fmtRupees(p.amount)],
                      ['Attachment', p.attachment],
                    ]}
                  />
                </div>
              ))
            )}
          </Section>
          <Section id="terms" title="Terms and Conditions">
            <Text variant="body" tone="body">
              Payments are subject to the schedule agreed in the agreement of sale. Cancellation
              charges apply as per the project policy.
            </Text>
          </Section>
          <Section id="declaration" title="Declaration">
            <Text variant="desc" tone="muted" className="mb-3">
              By declaring you are agreeing to the terms and conditions mentioned above.
            </Text>
            <label className="mb-4 flex items-center gap-2 text-body">
              <input type="checkbox" checked readOnly className="accent-brand" /> I hereby declare
              that the details furnished above are true and correct.
            </label>
            <Grid
              items={[
                ['First Applicant Signature', f.fullName],
                ['Date', fmtDate(f.declarationDate)],
                ['Place', f.place],
              ]}
            />
          </Section>
        </div>
      </div>
    </div>
  )
}
