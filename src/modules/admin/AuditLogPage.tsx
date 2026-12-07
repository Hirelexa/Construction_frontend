import { useEffect, useState } from 'react'
import { Download, Search } from 'lucide-react'
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  PageHeader,
  Pagination,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { downloadBlob } from '@shared/utils/download'
import { fmtDayTime } from '@shared/utils/format'
import { auditLog, exportAuditLog, loadAuditLog, type AuditCategory } from './audit'

const CATEGORIES: readonly ('All' | AuditCategory)[] = [
  'All',
  'Roles',
  'Users',
  'Security',
  'Inventory',
  'Marketing',
  'Organization',
]
const TONE = {
  Roles: 'info',
  Users: 'neutral',
  Security: 'warning',
  Inventory: 'success',
  Marketing: 'outline',
  Organization: 'dark',
} as const
const isAlert = (action: string) => action.startsWith('Failed') || action.startsWith('Suspended')

export default function AuditLogPage() {
  const entries = auditLog.use()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All')
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState(20)
  const [total, setTotal] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const queryKey = JSON.stringify([page, rows, category, q])
  const loading = settledKey !== queryKey
  const loadError = errorKey === queryKey

  useEffect(() => {
    let cancelled = false
    loadAuditLog({
      limit: rows,
      offset: (page - 1) * rows,
      category: category === 'All' ? undefined : category,
      query: q.trim() || undefined,
    })
      .then(({ total: nextTotal, entries: nextEntries }) => {
        if (!cancelled) {
          auditLog.set(nextEntries)
          setTotal(nextTotal)
          setErrorKey(null)
          setSettledKey(queryKey)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorKey(queryKey)
          setTotal(0)
          setSettledKey(queryKey)
        }
      })
    return () => {
      cancelled = true
    }
  }, [page, rows, category, q, queryKey])

  const changeCategory = (next: (typeof CATEGORIES)[number]) => {
    setCategory(next)
    setPage(1)
  }

  const exportLog = async () => {
    setExporting(true)
    try {
      const file = await exportAuditLog({
        category: category === 'All' ? undefined : category,
        query: q.trim() || undefined,
      })
      downloadBlob('audit-log.csv', file)
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {loadError && (
        <p role="alert" className="text-body text-danger">
          Could not load the audit log. Try again.
        </p>
      )}
      <PageHeader
        eyebrow="Admin"
        title="Audit log"
        subtitle="Who changed what, and when. Role and user changes made in this portal appear here."
        actions={
          <Button disabled={exporting} onClick={() => void exportLog()}>
            <Download size={13} className="mr-2" /> {exporting ? 'Exporting…' : 'Export'}
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative">
          <Search size={14} className="absolute top-[12px] left-3 text-foreground-muted" />
          <input
            aria-label="Search audit log"
            placeholder="Actor, action or detail"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPage(1)
            }}
            className="h-[38px] w-[260px] rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none focus:border-brand"
          />
        </label>
        {CATEGORIES.map((c) => (
          <Chip key={c} active={category === c} onClick={() => changeCategory(c)}>
            {c}
          </Chip>
        ))}
      </div>

      <Card padded={false} className="overflow-hidden">
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-body">
            <thead>
              <tr className="text-label uppercase text-foreground-muted">
                {['When', 'Actor', 'Action', 'Details', 'IP address'].map((h) => (
                  <th key={h} className="border-b border-line px-4 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!loading &&
                !loadError &&
                entries.map((e) => (
                  <tr key={e.id} className="border-b border-line">
                    <td className="px-4 py-3 whitespace-nowrap text-foreground-muted">
                      {fmtDayTime(e.at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Avatar name={e.actor} size={26} className="bg-pale text-brand" />
                        <span className="whitespace-nowrap">{e.actor}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="whitespace-nowrap font-medium">{e.action}</span>
                        <Badge tone={isAlert(e.action) ? 'danger' : TONE[e.category]}>
                          {e.category}
                        </Badge>
                      </div>
                    </td>
                    <td className="px-4 py-3">{e.detail}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-foreground-muted">{e.ip}</td>
                  </tr>
                ))}
              {loading && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-foreground-muted">
                    Loading audit log…
                  </td>
                </tr>
              )}
              {!loading && loadError && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-foreground-muted">
                    Could not load the audit log.
                  </td>
                </tr>
              )}
              {!loading && !loadError && entries.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-foreground-muted">
                    No events match
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      {total > 0 && (
        <Pagination
          page={page}
          rows={rows}
          total={total}
          onPage={setPage}
          onRows={(nextRows) => {
            setRows(nextRows)
            setPage(1)
          }}
        />
      )}
    </div>
  )
}
