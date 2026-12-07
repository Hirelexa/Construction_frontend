import { useEffect, useState } from 'react'
import { ArrowLeft, Download, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, PageHeader, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { inr } from '@shared/utils/format'
import { exportPartnerAnalytics, listPartnerAnalytics } from './api'
import { STATUS_LABEL, STATUS_TONE } from './format'

const ROWS = 20

/**
 * The Partners Dashboard: each partner's leads, site visits, bookings and estimated commission,
 * with a search by name or code and a download. Opened from "View reports" on the Partner list.
 */
export default function PartnersReportPage() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [downloading, setDownloading] = useState(false)

  // The search box waits for a pause in typing before it asks the server.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const report = useAsync(`partner-report|${q}|${page}`, () => listPartnerAnalytics(q, page, ROWS))
  const data = report.data
  const pages = data ? Math.max(1, Math.ceil(data.total / ROWS)) : 1

  const download = async () => {
    setDownloading(true)
    try {
      await exportPartnerAnalytics(q)
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/crm/marketing/partners"
        className="flex w-fit items-center gap-1 text-caption text-brand"
      >
        <ArrowLeft size={14} /> Back
      </Link>
      <PageHeader
        eyebrow="Partners"
        title="Partners dashboard"
        subtitle="A complete list of partners with their leads, visits, bookings and commission."
        actions={
          <Button
            disabled={downloading || !data || data.total === 0}
            onClick={() => void download()}
          >
            <Download size={14} className="mr-2" /> {downloading ? 'Downloading…' : 'Download'}
          </Button>
        }
      />
      <label className="relative w-full max-w-[320px]">
        <Search size={14} className="absolute top-[12px] left-3 text-foreground-muted" />
        <input
          aria-label="Search by partner name or code"
          placeholder="Search by partner name/code"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-[38px] w-full rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none focus:border-brand"
        />
      </label>

      {report.error ? (
        <EmptyState title="Could not load the dashboard" description={errorMessage(report.error)} />
      ) : !data ? (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading partners…
          </p>
        </Card>
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No partners found"
          description="Partners show here with their leads, visits and commission."
        />
      ) : (
        <Card padded={false}>
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-body">
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  {[
                    'Partner',
                    'Code',
                    'Status',
                    'Leads',
                    'Site visits',
                    'Bookings',
                    'Booking value',
                    'Estimated commission',
                  ].map((h) => (
                    <th key={h} className="border-b border-line px-3 py-3 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r.id} className="border-b border-line">
                    <td className="px-3 py-3 font-semibold">
                      <Link to={`/crm/marketing/partners/${r.id}`} className="hover:text-brand">
                        {r.name}
                      </Link>
                    </td>
                    <td className="px-3 py-3">{r.code}</td>
                    <td className="px-3 py-3">
                      <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                    </td>
                    <td className="px-3 py-3">{r.leads}</td>
                    <td className="px-3 py-3">{r.siteVisits}</td>
                    <td className="px-3 py-3">{r.bookings}</td>
                    <td className="px-3 py-3">{r.bookingValue ? inr(r.bookingValue) : '—'}</td>
                    <td className="px-3 py-3">{r.commission === null ? '—' : inr(r.commission)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-3 px-3 py-3 text-caption text-foreground-muted">
            <span>
              Showing {(page - 1) * ROWS + 1} to {(page - 1) * ROWS + data.items.length} of{' '}
              {data.total}
            </span>
            <span className="flex items-center gap-2">
              <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <span>
                Page {page} of {pages}
              </span>
              <Button disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </span>
          </div>
        </Card>
      )}
    </div>
  )
}
