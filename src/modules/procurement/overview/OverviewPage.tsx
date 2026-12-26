import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, FormField, Input } from '@shared/components'
import type { rc5 } from '@shared/api/planning'
import {
  Boundary,
  DepartmentScopeNote,
  FeedStrip,
  Money,
  OptionSelect,
  Workspace,
  dashboard,
  localDate,
  screen,
  today,
  useAccess,
  useP5Query,
  type ScreenId,
} from '../core'

type Tile = {
  key: keyof Pick<
    rc5.Rc5Dashboard,
    'requested' | 'committed' | 'received_unbilled' | 'outstanding' | 'overdue' | 'advances' | 'retention'
  >
  label: string
  hint: string
  to: ScreenId
  query?: string
}
const MONEY: readonly Tile[] = [
  { key: 'requested', label: 'Requested', hint: 'Approved requisitions not yet ordered', to: 'P05', query: 'status=approved' },
  { key: 'committed', label: 'Committed', hint: 'Open order value not yet billed', to: 'P29' },
  { key: 'received_unbilled', label: 'Received, not billed', hint: 'Part of the commitment, not extra cash', to: 'P29' },
  { key: 'outstanding', label: 'Outstanding to suppliers', hint: 'Including recorded payments pending bank', to: 'P21' },
  { key: 'overdue', label: 'Overdue', hint: 'Past due date at the cutoff', to: 'P21', query: 'overdue=1' },
  { key: 'advances', label: 'Advances', hint: 'Supplier advances not yet recovered', to: 'P20' },
  { key: 'retention', label: 'Retention held', hint: 'Retained from invoices until release', to: 'P19' },
]

/**
 * P01. The project's procurement and payables position at a cutoff, from the server's dashboard (rc5GetDashboard): every figure
 * is the server's for the person's scope, never added up from a page of documents. A missing figure is "—"; ₹0 is shown as ₹0;
 * a negative keeps its sign. Each card opens the register it summarises, filtered, when the person can open it. Feeds that are
 * partial, stale or unavailable are named first, because the figures that depend on them may be understated.
 */
export function OverviewPage() {
  const { projectId, ctx, canAny } = useAccess()
  const [asOf, setAsOf] = useState(() => today(ctx?.timezone))
  const [vendor, setVendor] = useState('')
  const q = useP5Query(`dash:${projectId}:${asOf}:${vendor}`, (signal) =>
    dashboard(projectId, { as_of: asOf, vendor_id: vendor || undefined }, { signal }),
  )
  const link = (id: ScreenId, query?: string) => {
    const s = screen(id)
    if (!canAny(s.view)) return null
    return `${s.path}${query ? `?${query}` : ''}${vendor ? `${query ? '&' : '?'}vendor=${vendor}` : ''}`
  }
  return (
    <Workspace id="P01" chips={[`Cutoff ${localDate(asOf)}`]}>
      <DepartmentScopeNote />
      <Card>
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="Cutoff date">
            <Input type="date" value={asOf} onChange={(e) => e.target.value && setAsOf(e.target.value)} />
          </FormField>
          <FormField label="Supplier">
            <OptionSelect kind="vendor" value={vendor} onChange={setVendor} placeholder="Every supplier" />
          </FormField>
        </div>
      </Card>
      <Boundary state={q} what="The procurement overview">
        {(d) => (
          <div className="flex flex-col gap-4">
            <FeedStrip feeds={[...(ctx?.feeds ?? []), ...d.feeds.filter((f) => !ctx?.feeds.some((c) => c.name === f.name))]} />
            {d.as_of !== asOf && (
              <p role="note" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
                The server answered as of {localDate(d.as_of)}, not the requested {localDate(asOf)}.
              </p>
            )}
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {MONEY.map((c) => {
                const to = link(c.to, c.query)
                const body = (
                  <>
                    <p className="text-caption text-foreground-muted">{c.label}</p>
                    <p className="mt-1 text-heading">
                      <Money value={d[c.key]} strong />
                    </p>
                    <p className="mt-1 text-caption text-foreground-muted">{c.hint}</p>
                  </>
                )
                return (
                  <li key={c.key} className="rounded-card border border-line bg-surface p-card">
                    {to ? (
                      <Link to={to} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                        {body}
                        <span className="mt-2 inline-block text-caption text-brand">Open {screen(c.to).title.toLowerCase()}</span>
                      </Link>
                    ) : (
                      body
                    )}
                  </li>
                )
              })}
              <CountCard label="Pending decisions" value={d.pending_approvals} to={link('P27', 'mine=1')} hint="Reviews waiting in your queue" />
              <CountCard label="Open exceptions" value={d.exceptions} to={link('P28', 'status=open')} hint="Issues that need an owner or a fix" />
            </ul>
            <p className="text-caption text-foreground-muted">
              Committed, received-but-unbilled and outstanding are stages of the same obligations: they are not added together.
              Expected supplier cash is on the commitments bridge.
            </p>
          </div>
        )}
      </Boundary>
    </Workspace>
  )
}

function CountCard({ label, value, to, hint }: { label: string; value: number; to: string | null; hint: string }) {
  const body = (
    <>
      <p className="text-caption text-foreground-muted">{label}</p>
      <p className="mt-1 text-heading font-semibold tabular-nums">{new Intl.NumberFormat('en-IN').format(value)}</p>
      <p className="mt-1 text-caption text-foreground-muted">{hint}</p>
    </>
  )
  return (
    <li className="rounded-card border border-line bg-surface p-card">
      {to ? (
        <Link to={to} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-brand">
          {body}
        </Link>
      ) : (
        body
      )}
    </li>
  )
}
