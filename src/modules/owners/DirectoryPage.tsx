import { useMemo, useState } from 'react'
import { Building2, Download, IdCard, Mail, Phone, Search, Send, Users } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Avatar, Badge, Button, Card, Chip, PageHeader, Segmented } from '@shared/components'
import { useDataset } from '@shared/data/store'
import { bookingViews, type BookingView } from '@shared/data/selectors'
import type { Owner } from '@shared/data/types'
import { cn } from '@shared/utils/cn'
import { downloadCsv } from '@shared/utils/download'
import { useHeaderLine } from '@shared/layout/useHeaderLine'
import OwnerDetail from './OwnerDetail'
import SendUpdateModal from './SendUpdateModal'

export type OwnerView = Owner & { bookings: BookingView[]; kyc: string; loan: string; rm: string }

const kycTone = (k: string) =>
  k === 'KYC complete' ? 'success' : k === 'PAN pending' ? 'warning' : 'danger'

export default function DirectoryPage() {
  const d = useDataset()
  const headerLine = useHeaderLine('Owners')
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [chips, setChips] = useState<string[]>([])
  const [view, setView] = useState<'cards' | 'table'>('cards')
  const [send, setSend] = useState(false)

  const owners: OwnerView[] = useMemo(() => {
    const byOwner = new Map<string, BookingView[]>()
    bookingViews(d).forEach((b) => byOwner.set(b.ownerId, [...(byOwner.get(b.ownerId) ?? []), b]))
    return d.owners
      .map((o) => {
        const bookings = byOwner.get(o.id) ?? []
        const first = bookings[0]
        const pending = bookings.find((b) => b.kyc !== 'KYC complete')
        return {
          ...o,
          bookings,
          kyc: (pending ?? first)?.kyc ?? 'KYC complete',
          loan: first?.loanBank ? `${first.loanBank} loan` : 'Self-funded',
          rm: first?.rm ?? '—',
        }
      })
      .filter((o) => o.bookings.length > 0)
  }, [d])

  const toggle = (c: string) =>
    setChips((l) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c]))
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return owners.filter((o) => {
      if (
        needle &&
        !`${o.name} ${o.phone} ${o.bookings.map((b) => b.unitId).join(' ')}`
          .toLowerCase()
          .includes(needle)
      )
        return false
      if (chips.includes('KYC pending') && o.kyc === 'KYC complete') return false
      if (chips.includes('NRI') && !o.nri) return false
      if (chips.includes('2+ units') && o.bookings.length < 2) return false
      const towers = ['Tower A', 'Tower B', 'Tower C'].filter((t) => chips.includes(t))
      if (towers.length && !o.bookings.some((b) => towers.includes(`Tower ${b.unit?.tower}`)))
        return false
      return true
    })
  }, [owners, q, chips])

  const selected = owners.find((o) => o.id === params.get('owner')) ?? filtered[0]
  const select = (id: string) => setParams({ owner: id }, { replace: true })

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={headerLine}
        title={`${owners.filter((o) => o.kyc !== 'KYC complete').length} of ${owners.length} owners still owe KYC documents`}
        subtitle="Contact details, KYC status, financing and relationship manager for every unit owner. Select an owner to see their units, payments and documents."
        kpis={[
          {
            label: 'Owners',
            icon: Users,
            tone: 'var(--color-brand)',
            value: String(owners.length),
            note: 'With at least one unit',
          },
          {
            label: 'Units held',
            icon: Building2,
            tone: 'var(--color-chart-booked)',
            value: String(owners.reduce((s, o) => s + o.bookings.length, 0)),
            note: `${owners.filter((o) => o.bookings.length > 1).length} owners with 2+ units`,
          },
          {
            label: 'KYC pending',
            icon: IdCard,
            tone: 'var(--color-chart-hold)',
            value: String(owners.filter((o) => o.kyc !== 'KYC complete').length),
            note: 'Documents outstanding',
          },
        ]}
        actions={
          <>
            <Button
              onClick={() =>
                downloadCsv(
                  'owners.csv',
                  ['Name', 'Phone', 'Email', 'Units', 'KYC', 'Loan', 'RM'],
                  filtered.map((o) => [
                    o.name,
                    o.phone,
                    o.email,
                    o.bookings.map((b) => b.unitId).join(' '),
                    o.kyc,
                    o.loan,
                    o.rm,
                  ]),
                )
              }
            >
              <Download size={13} className="mr-2" /> Export
            </Button>
            <Button variant="primary" onClick={() => setSend(true)}>
              <Send size={13} className="mr-2" /> Send owner communication
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative">
          <Search size={14} className="absolute top-[12px] left-3 text-foreground-muted" />
          <input
            aria-label="Search owners"
            placeholder="Name, phone or unit"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-[38px] w-[240px] rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none focus:border-brand"
          />
        </label>
        {['KYC pending', 'NRI', '2+ units', 'Tower A', 'Tower B', 'Tower C'].map((c) => (
          <Chip key={c} active={chips.includes(c)} onClick={() => toggle(c)}>
            {c}
          </Chip>
        ))}
        <Segmented
          className="ml-auto"
          label="Directory view"
          value={view}
          onChange={setView}
          options={[
            { id: 'cards', label: 'Cards' },
            { id: 'table', label: 'Table' },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          {view === 'cards' ? (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Owners">
              {filtered.slice(0, 30).map((o) => (
                <li key={o.id}>
                  <Card
                    className={cn(
                      'h-full cursor-pointer transition-colors hover:border-brand-light',
                      o.id === selected?.id && 'border-brand ring-1 ring-brand',
                    )}
                    onClick={() => select(o.id)}
                    role="button"
                    tabIndex={0}
                    aria-label={`Open ${o.name}`}
                    onKeyDown={(e) => e.key === 'Enter' && select(o.id)}
                  >
                    <div className="flex items-center gap-3">
                      <Avatar name={o.name} size={38} className="bg-pale text-brand" />
                      <div className="min-w-0">
                        <div className="truncate text-subheading">{o.name}</div>
                        <div className="truncate text-caption text-foreground-muted">{o.phone}</div>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1">
                      {o.bookings.map((b) => (
                        <Badge key={b.id} tone="info">
                          {b.unitId}
                        </Badge>
                      ))}
                      <Badge tone={kycTone(o.kyc)}>{o.kyc}</Badge>
                    </div>
                    <div className="mt-2 text-caption text-foreground-muted">
                      {o.loan} · RM {o.rm}
                    </div>
                    <div className="mt-3 flex gap-2">
                      <a
                        href={`tel:${o.phone}`}
                        onClick={(e) => e.stopPropagation()}
                        className="flex h-[32px] flex-1 items-center justify-center gap-2 rounded-control border border-line-button text-caption font-medium"
                      >
                        <Phone size={12} /> Call
                      </a>
                      <a
                        href={`mailto:${o.email}`}
                        onClick={(e) => e.stopPropagation()}
                        className="flex h-[32px] flex-1 items-center justify-center gap-2 rounded-control border border-line-button text-caption font-medium"
                      >
                        <Mail size={12} /> Email
                      </a>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          ) : (
            <Card padded={false} className="overflow-hidden">
              <div className="thin-scroll overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-body">
                  <thead>
                    <tr className="bg-canvas text-label uppercase text-foreground-muted">
                      {['Owner', 'Phone', 'Units', 'KYC', 'Loan', 'RM'].map((h) => (
                        <th key={h} className="border-b border-line px-4 py-3 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.slice(0, 50).map((o) => (
                      <tr
                        key={o.id}
                        onClick={() => select(o.id)}
                        className={cn(
                          'cursor-pointer border-b border-line hover:bg-hover',
                          o.id === selected?.id && 'bg-pale',
                        )}
                      >
                        <td className="px-4 py-3 font-semibold">{o.name}</td>
                        <td className="px-4 py-3">{o.phone}</td>
                        <td className="px-4 py-3">{o.bookings.map((b) => b.unitId).join(', ')}</td>
                        <td className="px-4 py-3">
                          <Badge tone={kycTone(o.kyc)}>{o.kyc}</Badge>
                        </td>
                        <td className="px-4 py-3">{o.loan}</td>
                        <td className="px-4 py-3">{o.rm}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
          {filtered.length === 0 && (
            <Card className="py-10 text-center text-body text-foreground-muted">
              No owners match
            </Card>
          )}
          <p className="mt-3 text-caption text-foreground-muted">
            {Math.min(filtered.length, view === 'cards' ? 30 : 50)} of {filtered.length} owners
          </p>
        </div>
        {selected && <OwnerDetail owner={selected} />}
      </div>

      <SendUpdateModal open={send} onClose={() => setSend(false)} owners={owners} />
    </div>
  )
}
