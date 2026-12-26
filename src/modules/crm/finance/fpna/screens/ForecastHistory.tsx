import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { Badge, Button, Checkbox, DataTable, Drawer, Segmented } from '@shared/components'
import { fpna, fromPaise, toPaise, type rc4_3 } from '@shared/api/planning'
import { QueryBoundary, displayMoney } from '@shared/planning'
import ActionDialog from '../../spcf/ActionDialog'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { usePagedList } from '../usePagedList'
import { LoadMore, Panel } from '../ui'
import {
  FINANCING_WORDS,
  differenceText,
  financingBasis,
  financingBases,
  humanKey,
  openLink,
  shortRef,
} from '../forecastHistoryModel'
import MonthlyComparison from './MonthlyComparison'

type Kind = 'planning' | 'collections'
const KIND_WORDS: Record<Kind, string> = {
  planning: 'Cash flow forecasts',
  collections: 'Sales-plan collection forecasts',
}
const when = (iso: string) => new Date(iso).toLocaleString('en-IN')

/**
 * S28 Forecast history (RC4.3). Every forecast snapshot, newest first, with how it was made. A snapshot is never
 * edited: a recalculation adds a new one beside it, with this one as its parent. A snapshot made before versions
 * were kept has no engine, scenario fingerprint or trigger, and is shown as "Version unknown", never guessed.
 * `?version=<forecast id>` (RC5 commitments bridge) opens that snapshot, when the person may read it.
 */
export default function ForecastHistory() {
  const { projectId, can } = useFpna()
  const [kind, setKind] = useState<Kind>('planning')
  const [open, setOpen] = useState<rc4_3.Rc43Version | null>(null)
  const [params] = useSearchParams()
  const linked = params.get('version')
  useEffect(() => {
    if (!linked) return
    let live = true
    fpna.versions.get(projectId, linked).then(
      (v) => {
        if (live) setOpen(v)
      },
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [projectId, linked])
  const [pick, setPick] = useState<string[]>([])
  const [comparing, setComparing] = useState<[string, string] | null>(null)
  const list = usePagedList(`fpna-versions:${projectId}:${kind}`, (cursor) =>
    fpna.versions.list(projectId, { kind, limit: 25, ...(cursor ? { cursor } : {}) }),
  )
  const toggle = (id: string) =>
    setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p.slice(-1), id]))
  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Forecast snapshots"
        actions={
          <Button
            size="sm"
            variant="primary"
            disabled={pick.length !== 2}
            onClick={() => setComparing([pick[0], pick[1]])}
          >
            Compare the two selected
          </Button>
        }
      >
        <div className="no-scroll mb-3 max-w-full overflow-x-auto">
          <Segmented
            label="Kind of forecast"
            options={(Object.keys(KIND_WORDS) as Kind[]).map((k) => ({
              id: k,
              label: KIND_WORDS[k],
            }))}
            value={kind}
            onChange={(k) => {
              setKind(k as Kind)
              setPick([])
              setComparing(null)
            }}
          />
        </div>
        <p className="mb-3 text-caption text-foreground-muted">
          Newest first. A snapshot is immutable: the server refreshes forecasts automatically when a
          source changes, and each refresh or recalculation adds a new snapshot beside the earlier
          ones. No manual run is needed. Select two of the same kind to compare them.
        </p>
        <QueryBoundary
          query={list.query}
          what="Forecast history"
          operations={['rc43ListForecastVersions']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No forecast has been calculated yet"
        >
          {() => (
            <>
              <DataTable
                embedded
                rowKey={(v) => v.forecast_id}
                rows={[...list.items].sort((a, b) =>
                  b.calculated_at.localeCompare(a.calculated_at),
                )}
                columns={[
                  {
                    id: 'c',
                    header: '',
                    render: (v: rc4_3.Rc43Version) => (
                      <Checkbox
                        aria-label={`Select ${shortRef(v.forecast_id)} to compare`}
                        checked={pick.includes(v.forecast_id)}
                        onChange={() => toggle(v.forecast_id)}
                      />
                    ),
                  },
                  {
                    id: 'r',
                    header: 'Reference',
                    render: (v: rc4_3.Rc43Version) => (
                      <button
                        className="text-left text-brand hover:underline"
                        onClick={() => setOpen(v)}
                      >
                        {shortRef(v.forecast_id)}
                      </button>
                    ),
                  },
                  {
                    id: 'e',
                    header: 'Calculation version',
                    render: (v: rc4_3.Rc43Version) =>
                      v.version_known ? (
                        (v.engine_version ?? 'Not stated')
                      ) : (
                        <Badge tone="warning">Version unknown</Badge>
                      ),
                  },
                  {
                    id: 'a',
                    header: 'As of',
                    render: (v: rc4_3.Rc43Version) => (
                      <>
                        {v.as_of}{' '}
                        {v.pinned === true ? (
                          <Badge tone="warning">Historical</Badge>
                        ) : v.pinned === false ? (
                          <Badge>Rolling</Badge>
                        ) : null}
                      </>
                    ),
                  },
                  {
                    id: 't',
                    header: 'Calculated',
                    render: (v: rc4_3.Rc43Version) => when(v.calculated_at),
                  },
                  {
                    id: 'g',
                    header: 'How it was made',
                    render: (v: rc4_3.Rc43Version) =>
                      v.trigger ? humanKey(v.trigger) : v.version_known ? 'Not stated' : 'Unknown',
                  },
                  {
                    id: 'f',
                    header: 'New financing',
                    // RC4 final.2: what the snapshot recorded (requested and applied); nothing is guessed for older ones.
                    render: (v: rc4_3.Rc43Version) => FINANCING_WORDS[financingBasis(v)],
                  },
                  {
                    id: 'p',
                    header: 'Follows',
                    render: (v: rc4_3.Rc43Version) => (v.parent_id ? shortRef(v.parent_id) : '—'),
                  },
                ]}
              />
              <LoadMore list={list} />
            </>
          )}
        </QueryBoundary>
      </Panel>
      {comparing && (
        <Comparison left={comparing[0]} right={comparing[1]} onClose={() => setComparing(null)} />
      )}
      {open && (
        <SnapshotDrawer
          version={open}
          canRun={can('fpna_forecast:run')}
          onClose={() => setOpen(null)}
          onOpenOther={(v) => setOpen(v)}
          onChanged={list.reload}
        />
      )}
    </div>
  )
}

function SnapshotDrawer({
  version: v,
  canRun,
  onClose,
  onOpenOther,
  onChanged,
}: {
  version: rc4_3.Rc43Version
  canRun: boolean
  onClose: () => void
  onOpenOther: (v: rc4_3.Rc43Version) => void
  onChanged: () => void
}) {
  const { projectId } = useFpna()
  const [recalc, setRecalc] = useState(false)
  const [asked, setAsked] = useState<string | null>(null)
  // After a recalculation the new snapshot appears after the next worker pass: look for one that follows this one.
  const children = useRc2Query(
    `fpna-version-children:${projectId}:${v.forecast_id}:${asked ?? ''}`,
    async () => {
      const page = await fpna.versions.list(projectId, { kind: v.kind, limit: 50 })
      return page.items.filter((x) => x.parent_id === v.forecast_id)
    },
  )
  const reloadChildren = children.reload
  useEffect(() => {
    if (!asked) return
    const t = setInterval(reloadChildren, 6000)
    return () => clearInterval(t)
  }, [asked, reloadChildren])
  // Opening and closing cash exist for cash flow forecasts; they are read from the forecast itself.
  const balances = useRc2Query(
    `fpna-version-balances:${projectId}:${v.forecast_id}`,
    async () => {
      const f = await fpna.forecasts.get(projectId, v.forecast_id)
      return {
        opening: f.periods[0]?.opening ?? null,
        closing: f.periods.at(-1)?.closing ?? null,
        complete: f.complete,
      }
    },
    v.kind === 'planning',
  )
  const parent = v.parent_id
  return (
    <Drawer open title="Forecast snapshot" subtitle={shortRef(v.forecast_id)} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p className="text-body">
          {v.version_known ? (
            <>
              Made by calculation version{' '}
              <span className="font-medium">{v.engine_version ?? 'not stated'}</span>.
            </>
          ) : (
            <>
              <Badge tone="warning">Version unknown</Badge> This snapshot was made before versions
              were kept, so its calculation version, source fingerprint and assumptions are not
              recorded. Nothing is guessed.
            </>
          )}
        </p>
        <p className="text-body">
          {FINANCING_WORDS[financingBasis(v)]}
          {financingBases(v) ? ` · calculation basis: ${financingBases(v)}` : ''}.
        </p>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-body">
          <Item label="As of">
            {v.as_of}{' '}
            {v.pinned === true
              ? '(historical: the date is kept)'
              : v.pinned === false
                ? '(rolling: follows the day)'
                : ''}
          </Item>
          <Item label="Calculated">{when(v.calculated_at)}</Item>
          <Item label="How it was made">{v.trigger ? humanKey(v.trigger) : 'Not recorded'}</Item>
          <Item label="Scenario">
            {v.scenario_id ? 'A scenario was applied' : 'Baseline, no scenario'}
          </Item>
          <Item label="Opening cash">
            {v.kind !== 'planning'
              ? 'Shown on the collection matrix'
              : balances.status === 'ready' && balances.data.opening !== null
                ? displayMoney(balances.data.opening)
                : '—'}
          </Item>
          <Item label="Closing cash">
            {v.kind !== 'planning'
              ? 'Shown on the collection matrix'
              : balances.status === 'ready' && balances.data.closing !== null
                ? balances.data.complete
                  ? displayMoney(balances.data.closing)
                  : `${displayMoney(balances.data.closing)} (incomplete sources)`
                : '—'}
          </Item>
          <Item label="Source fingerprint">
            <span className="break-all text-caption">{v.source_fingerprint ?? 'Not recorded'}</span>
          </Item>
          <Item label="Follows">
            {parent ? (
              <ParentLink kind={v.kind} id={parent} onOpen={onOpenOther} />
            ) : (
              'It is an original calculation'
            )}
          </Item>
        </dl>
        <Link className="text-brand hover:underline" to={openLink(v)}>
          Open this snapshot exactly as it was calculated
        </Link>
        {v.assumptions && Object.keys(v.assumptions).length > 0 && (
          <div>
            <h3 className="text-label font-medium">Assumptions</h3>
            <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1 text-body">
              {Object.entries(v.assumptions).map(([k, val]) => (
                <Item key={k} label={humanKey(k)}>
                  {typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean'
                    ? String(val)
                    : 'Several values'}
                </Item>
              ))}
            </dl>
          </div>
        )}
        {v.source_versions && Object.keys(v.source_versions).length > 0 && (
          <div>
            <h3 className="text-label font-medium">Source records read</h3>
            <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1 text-body">
              {Object.entries(v.source_versions).map(([k, val]) => (
                <Item key={k} label={humanKey(k)}>
                  <span className="break-all">
                    {typeof val === 'object' ? 'Several' : String(val)}
                  </span>
                </Item>
              ))}
            </dl>
          </div>
        )}
        {v.note && <p className="text-caption text-foreground-muted">{v.note}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="primary"
            disabled={!canRun}
            title={canRun ? undefined : 'Your role cannot recalculate forecasts'}
            onClick={() => setRecalc(true)}
          >
            <RefreshCw size={14} aria-hidden="true" /> Recalculate
          </Button>
          <span className="text-caption text-foreground-muted">
            Adds a new snapshot with the same cutoff, scenario and settings. This one stays as it
            is.
          </span>
        </div>
        {asked && (
          <p role="status" className="rounded-control bg-pale px-3 py-2 text-body">
            {children.status === 'ready' && children.data.length > 0 ? (
              <>
                A new snapshot follows this one:{' '}
                {children.data.map((c) => (
                  <button
                    key={c.forecast_id}
                    className="mr-2 text-brand hover:underline"
                    onClick={() => {
                      onChanged()
                      onOpenOther(c)
                    }}
                  >
                    {shortRef(c.forecast_id)}
                  </button>
                ))}
                This snapshot is unchanged.
              </>
            ) : (
              <>
                Recalculation requested. The new snapshot appears after the server's next pass; this
                page looks again every few seconds.
              </>
            )}
          </p>
        )}
        {!asked && children.status === 'ready' && children.data.length > 0 && (
          <div>
            <h3 className="text-label font-medium">Recalculated from this snapshot</h3>
            <ul className="mt-1 text-body">
              {children.data.map((c) => (
                <li key={c.forecast_id}>
                  <button className="text-brand hover:underline" onClick={() => onOpenOther(c)}>
                    {shortRef(c.forecast_id)}
                  </button>{' '}
                  · {when(c.calculated_at)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {recalc && (
        <ActionDialog
          title="Recalculate this forecast"
          subtitle="A new snapshot is made with the same cutoff, scenario and settings, from the records as they are now."
          intent={`recalc-${v.forecast_id}`}
          body={{ id: v.forecast_id }}
          confirmLabel="Recalculate"
          run={(key) => fpna.versions.recalculate(projectId, key, v.forecast_id)}
          onClose={() => setRecalc(false)}
          onDone={() => {
            setRecalc(false)
            setAsked(String(Date.now()))
            onChanged()
          }}
        >
          <p className="text-body">
            The original snapshot is not changed or replaced; you can come back to it from the new
            one. The new snapshot appears after the server's next pass.
          </p>
        </ActionDialog>
      )}
    </Drawer>
  )
}

function ParentLink({
  kind,
  id,
  onOpen,
}: {
  kind: Kind
  id: string
  onOpen: (v: rc4_3.Rc43Version) => void
}) {
  const { projectId } = useFpna()
  const q = useRc2Query(`fpna-version:${projectId}:${id}`, () => fpna.versions.get(projectId, id))
  return (
    <button
      className="text-brand hover:underline"
      disabled={q.status !== 'ready'}
      onClick={() => q.status === 'ready' && onOpen(q.data)}
      aria-label={`Open the ${kind} snapshot this one follows`}
    >
      {shortRef(id)}
    </button>
  )
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-caption text-foreground-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function Comparison({
  left,
  right,
  onClose,
}: {
  left: string
  right: string
  onClose: () => void
}) {
  const { projectId } = useFpna()
  const q = useRc2Query(`fpna-version-compare:${projectId}:${left}:${right}`, () =>
    fpna.versions.compare(projectId, left, right),
  )
  const yes = (b: boolean | null) => (b === null ? 'Unknown (an older snapshot)' : b ? 'Yes' : 'No')
  return (
    <Panel
      title="Comparison"
      actions={
        <Button size="sm" onClick={onClose}>
          Close
        </Button>
      }
    >
      <QueryBoundary query={q} what="The comparison" operations={['rc43CompareForecasts']}>
        {(c) => (
          <div className="flex flex-col gap-3">
            <p className="text-body">
              {shortRef(c.left.forecast_id)} (calculated {when(c.left.calculated_at)}) against{' '}
              {shortRef(c.right.forecast_id)} (calculated {when(c.right.calculated_at)}).{' '}
              {c.identical ? (
                <Badge tone="success">Identical</Badge>
              ) : (
                <Badge tone="warning">They differ</Badge>
              )}
            </p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-body md:grid-cols-4">
              <Item label="Same cutoff">{yes(c.same_cutoff)}</Item>
              <Item label="Same scenario">{yes(c.same_scenario)}</Item>
              <Item label="Same source records">{yes(c.same_source_fingerprint)}</Item>
              <Item label="Same calculation version">{yes(c.same_engine)}</Item>
            </dl>
            {c.differences.length === 0 ? (
              <p className="text-body">No figure differs.</p>
            ) : (
              <DataTable
                embedded
                rowKey={(d) => d.key}
                rows={c.differences}
                columns={[
                  {
                    id: 'k',
                    header: 'What differs',
                    render: (d: rc4_3.Rc43Difference) => humanKey(d.key),
                  },
                  { id: 'l', header: 'Earlier snapshot', render: (d) => d.left },
                  { id: 'r', header: 'Later snapshot', render: (d) => d.right },
                  {
                    id: 'd',
                    header: 'Difference',
                    render: (d) => differenceText(d.left, d.right, toPaise, fromPaise),
                  },
                ]}
              />
            )}
            <p className="text-caption text-foreground-muted">
              Only what the server reports as different is listed; a percentage is shown only where
              both figures are amounts and the earlier one is not zero.
            </p>
            <MonthlyComparison
              kind={c.kind}
              earlier={c.left.forecast_id}
              later={c.right.forecast_id}
            />
          </div>
        )}
      </QueryBoundary>
    </Panel>
  )
}
