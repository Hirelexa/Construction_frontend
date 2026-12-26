import type { ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Badge, Button, Card, EmptyState } from '@shared/components'
import { ApiError, errorMessage } from '@shared/api/client'
import { isPending, isStaleVersion, type rc5 } from '@shared/api/planning'
import { PendingNotice } from '@shared/planning'
import type { Status } from './api'
import { useAccess } from './context'
import { inr, localDate, STATUS_LABEL, STATUS_TONE } from './format'
import type { P5Pages, P5State } from './query'
import { screen, type ScreenId } from './routes'

export function StatusBadge({ status }: { status: Status }) {
  // The words carry the state; colour only repeats it.
  return <Badge tone={STATUS_TONE[status] ?? 'neutral'}>{STATUS_LABEL[status] ?? status}</Badge>
}

/** INR from a decimal string. Null is "—" (not known), never ₹0; a negative is marked as such. */
export function Money({ value, strong }: { value: string | null | undefined; strong?: boolean }) {
  if (value === null || value === undefined)
    return (
      <span className="text-foreground-muted" title="Not available">
        —
      </span>
    )
  const neg = value.startsWith('-')
  return (
    <span className={`tabular-nums ${strong ? 'font-semibold' : ''} ${neg ? 'text-danger' : ''}`}>
      {inr(value)}
      {neg && <span className="sr-only"> (negative)</span>}
    </span>
  )
}

/**
 * The page frame of one P screen: breadcrumb (workspace › screen › record), the title, the project and any context chips
 * (cutoff, period, document number), then the page. The department note appears for a limited person.
 */
export function Workspace({
  id,
  record,
  chips,
  actions,
  children,
}: {
  id: ScreenId
  /** The open record's reference, when a detail is shown. */
  record?: string
  chips?: readonly (string | null | undefined | false)[]
  actions?: ReactNode
  children: ReactNode
}) {
  const s = screen(id)
  const { projectName, ctx } = useAccess()
  const [params] = useSearchParams()
  const back = params.get('from')
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-caption text-foreground-muted">
        <span>{s.group}</span>
        <ChevronRight size={12} aria-hidden="true" />
        {record ? (
          <Link className="text-brand hover:underline" to={back && back.startsWith('/') ? back : s.path}>
            {s.title}
          </Link>
        ) : (
          <span aria-current="page">{s.title}</span>
        )}
        {record && (
          <>
            <ChevronRight size={12} aria-hidden="true" />
            <span aria-current="page">{record}</span>
          </>
        )}
      </nav>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-heading font-semibold text-foreground-ink">{record ?? s.title}</h1>
          <p className="mt-1 flex flex-wrap gap-2 text-caption text-foreground-muted">
            <span>{projectName}</span>
            {ctx?.locked_through && <span>· Locked through {localDate(ctx.locked_through)}</span>}
            {chips?.filter(Boolean).map((c) => (
              <span key={String(c)}>· {c}</span>
            ))}
          </p>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  )
}

/** Every non-ready read state with one look. A route the server lacks is "not available", never an empty register. */
export function Boundary<T>({
  state,
  what,
  isEmpty,
  emptyTitle,
  emptyHint,
  children,
}: {
  state: P5State<T>
  what: string
  isEmpty?: (d: T) => boolean
  emptyTitle?: string
  emptyHint?: string
  children: (d: T) => ReactNode
}) {
  switch (state.status) {
    case 'idle':
    case 'loading':
      return state.data !== undefined ? (
        <>{children(state.data)}</>
      ) : (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading {what.toLowerCase()}…
          </p>
        </Card>
      )
    case 'pending':
      return <PendingNotice what={what} />
    case 'unavailable':
      return (
        <div role="status" className="rounded-card border border-dashed border-line-input bg-surface px-4 py-6 text-center">
          <h3 className="text-subheading text-foreground-ink">{what} is not available on this server yet</h3>
          <p className="mx-auto mt-1 max-w-[520px] text-desc text-foreground-muted">
            Nothing is shown rather than an empty list.
            {state.retryAfter ? ` Try again in ${state.retryAfter} seconds.` : ''}
          </p>
          <Button size="sm" className="mt-3" onClick={state.reload}>
            Try again
          </Button>
        </div>
      )
    case 'denied':
      return (
        <EmptyState
          title={`You cannot open ${what.toLowerCase()}`}
          description="Your role does not include this, or it is outside your project or department scope."
        />
      )
    case 'notfound':
      return <EmptyState title="Not found" description="It does not exist or is outside what you can see." />
    case 'error':
      return (
        <div role="alert" className="rounded-card border border-danger/30 bg-danger-soft px-4 py-4">
          <p className="text-body text-foreground-ink">{errorMessage(state.error)}</p>
          <RequestId error={state.error} />
          <Button size="sm" className="mt-3" onClick={state.reload}>
            Retry
          </Button>
        </div>
      )
    case 'ready':
      return isEmpty?.(state.data) ? (
        <EmptyState title={emptyTitle ?? `No ${what.toLowerCase()} yet`} description={emptyHint} />
      ) : (
        <>{children(state.data)}</>
      )
  }
}

export function RequestId({ error }: { error: unknown }) {
  return error instanceof ApiError && error.requestId ? (
    <p className="mt-1 text-caption text-foreground-muted">Request ID {error.requestId}</p>
  ) : null
}

/**
 * What a refused command means, in words. 409 is a stale version or changed state (reload and preview again); 422 keeps the
 * form as entered and lists the server's field messages; 403 names the missing permission scope; 429/503 give Retry-After.
 */
export function describeError(e: unknown): string {
  if (isPending(e)) return 'The server has not confirmed this operation yet.'
  if (isStaleVersion(e)) return 'Someone changed this on the server. Reload and preview again before saving.'
  if (e instanceof ApiError) {
    if (e.status === 409) return `${e.message} Reload, check the current version and preview again.`
    if (e.status === 403) return `You are not allowed to do this here: ${e.message}`
    if (e.status === 404) return e.code === 'http_error' ? 'This operation is not available on this server yet.' : 'Not found, or outside what you can see.'
    if (e.status === 429 || e.status === 503)
      return `${e.message}${e.retryAfter ? ` Try again in ${e.retryAfter} seconds.` : ''}`
  }
  return errorMessage(e)
}

/** Field messages of a 422 keyed by the field path the server named (`data.lines.0.quantity`), for inline errors. */
export function fieldErrors(e: unknown): Record<string, string> {
  if (!(e instanceof ApiError) || e.status !== 422) return {}
  const out: Record<string, string> = {}
  for (const d of e.rawDetails) {
    const f = typeof d.field === 'string' ? d.field : typeof d.loc === 'string' ? d.loc : null
    if (f && typeof d.message === 'string') out[f.replace(/^body\./, '')] = d.message
  }
  return out
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <div role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
      {describeError(error)}
      <RequestId error={error} />
    </div>
  )
}

/** Hard blockers and review flags, apart: a blocker cannot be waived, a review flag needs a reviewer's decision. */
export function IssueList({ issues }: { issues: readonly rc5.Rc5Variance[] }) {
  if (issues.length === 0) return null
  const blocks = issues.filter((i) => i.severity === 'block')
  const reviews = issues.filter((i) => i.severity === 'review')
  const row = (i: rc5.Rc5Variance) => (
    <li key={`${i.code}:${i.line_key ?? ''}:${i.message}`}>
      {i.message}
      {(i.expected || i.observed) && (
        <span className="text-foreground-muted">
          {' '}
          (expected {i.expected ?? '—'}, found {i.observed ?? '—'})
        </span>
      )}
    </li>
  )
  return (
    <div className="flex flex-col gap-2">
      {blocks.length > 0 && (
        <div role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption">
          <p className="font-semibold text-danger">Blocking ({blocks.length}): cannot proceed until fixed</p>
          <ul className="ml-4 list-disc">{blocks.map(row)}</ul>
        </div>
      )}
      {reviews.length > 0 && (
        <div role="note" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
          <p className="font-semibold">For review ({reviews.length})</p>
          <ul className="ml-4 list-disc">{reviews.map(row)}</ul>
        </div>
      )}
    </div>
  )
}

/** Server amounts of a record or preview. Labels follow the contract; nothing is computed here. */
export function AmountsGrid({ amounts, only }: { amounts: rc5.Rc5Amounts | null; only?: readonly (keyof rc5.Rc5Amounts)[] }) {
  if (!amounts) return <p className="text-caption text-foreground-muted">The server has not calculated amounts for this.</p>
  const LABEL: Record<keyof rc5.Rc5Amounts, string> = {
    base: 'Base',
    tax: 'Tax',
    charges: 'Freight and charges',
    gross: 'Gross',
    retention: 'Retention',
    withheld: 'Withholding',
    advance_used: 'Advance offset',
    net: 'Net payable',
    committed: 'Committed',
    consumed: 'Consumed',
    cleared: 'Cleared',
    open: 'Open',
  }
  const keys = only ?? (Object.keys(LABEL) as (keyof rc5.Rc5Amounts)[])
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
      {keys.map((k) => (
        <div key={k}>
          <dt className="text-caption text-foreground-muted">{LABEL[k]}</dt>
          <dd className="text-body">
            <Money value={amounts[k]} strong={k === 'net' || k === 'gross'} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function LoadMore<T>({ pages }: { pages: P5Pages<T> }) {
  if (!pages.hasMore && !pages.moreError) return null
  return (
    <div className="flex flex-col items-center gap-2 border-t border-line px-4 py-3">
      {pages.moreError ? <ErrorNote error={pages.moreError} /> : null}
      {pages.hasMore && (
        <Button size="sm" disabled={pages.busy} onClick={() => void pages.more()}>
          {pages.busy ? 'Loading…' : 'Load more'}
        </Button>
      )}
    </div>
  )
}

/** Feed badges: complete, partial, stale or unavailable, with the server's reason. A partial source is shown prominently. */
export function FeedStrip({ feeds }: { feeds: readonly rc5.Rc5Feed[] }) {
  if (feeds.length === 0) return null
  const TONE = { complete: 'success', partial: 'warning', stale: 'warning', unavailable: 'danger' } as const
  const WORD = { complete: 'Complete', partial: 'Partial', stale: 'Stale', unavailable: 'Unavailable' } as const
  const bad = feeds.filter((f) => f.state !== 'complete')
  return (
    <div className="flex flex-col gap-2">
      {bad.length > 0 && (
        <p role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
          Some sources are incomplete, so figures that depend on them may be understated:{' '}
          {bad.map((f) => `${f.name} (${WORD[f.state].toLowerCase()}${f.reason ? `: ${f.reason}` : ''})`).join('; ')}.
        </p>
      )}
      <ul className="flex flex-wrap gap-2" aria-label="Data sources">
        {feeds.map((f) => (
          <li key={f.name}>
            <Badge tone={TONE[f.state]} title={f.updated_at ? `Updated ${new Date(f.updated_at).toLocaleString('en-IN')}` : 'Never updated'}>
              {f.name}: {WORD[f.state]}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The current URL (path and query) to come back to from a detail: filters are restored on return. */
export function useHere(): string {
  const { pathname, search } = useLocation()
  return `${pathname}${search}`
}
