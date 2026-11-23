import { useEffect, useMemo, useState } from 'react'
import { Download, Search } from 'lucide-react'
import { Avatar, Badge, Button, Card, Chip, PageHeader } from '@shared/components'
import { downloadCsv } from '@shared/utils/download'
import { fmtDayTime } from '@shared/utils/format'
import { auditLog, loadAuditLog, type AuditCategory } from './audit'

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
  const [loadError, setLoadError] = useState(false)
  useEffect(() => {
    loadAuditLog().catch(() => setLoadError(true))
  }, [])
  const [q, setQ] = useState('')
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All')

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return entries.filter(
      (e) =>
        (category === 'All' || e.category === category) &&
        (!needle || `${e.actor} ${e.action} ${e.detail}`.toLowerCase().includes(needle)),
    )
  }, [entries, q, category])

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
          <Button
            onClick={() =>
              downloadCsv(
                'audit-log.csv',
                ['When', 'Actor', 'Category', 'Action', 'Details', 'IP address'],
                filtered.map((e) => [
                  e.at.replace('T', ' '),
                  e.actor,
                  e.category,
                  e.action,
                  e.detail,
                  e.ip,
                ]),
              )
            }
          >
            <Download size={13} className="mr-2" /> Export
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
            onChange={(e) => setQ(e.target.value)}
            className="h-[38px] w-[260px] rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none focus:border-brand"
          />
        </label>
        {CATEGORIES.map((c) => (
          <Chip key={c} active={category === c} onClick={() => setCategory(c)}>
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
              {filtered.slice(0, 50).map((e) => (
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
              {filtered.length === 0 && (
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
      <p className="text-caption text-foreground-muted">
        {Math.min(filtered.length, 50)} of {filtered.length} events
      </p>
    </div>
  )
}
