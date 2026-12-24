import { useRef, useState } from 'react'
import { newestForecasts } from '../newestForecasts'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, DataTable, FormField, Textarea, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { IntentKeys, fpna, type rc4 } from '@shared/api/planning'
import { NamedSelect, QueryBoundary, monthLabel } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { AutomationRuns, Recommendations } from '../Recommendations'
import { usePagedList } from '../usePagedList'
import { useNow } from '../useNow'
import ActionDialog from '../../spcf/ActionDialog'
import { LoadMore, Panel, SourceList, StatusBadge } from '../ui'
import {
  entityName,
  evidenceMetric,
  evidenceValue,
  insightRule,
  isProviderFallbackNote,
  maskIds,
  prose,
} from '../humanize'
import { label } from '../format'
import { SCREENS, allowed, route } from '../screens'
import { useSession } from '@shared/auth/session'
import { hasPermission } from '@shared/auth/useCan'

/**
 * S19 Financial insights. Each insight is computed from authorized data by deterministic rules (a model may
 * only restate it) and shows its evidence, assumptions and limits. Nothing here posts, pays, borrows
 * or changes a budget: review and dismiss only record a view, and a supported suggestion becomes a
 * fresh movement preview, then an ordinary draft that goes through the normal approval.
 */
export default function Insights() {
  const { projectId, scope, months, can } = useFpna()
  const list = usePagedList(`fpna-insights:${projectId}`, (cursor) =>
    fpna.insights.list(projectId, { limit: 20, cursor }),
  )
  const forecasts = useRc2Query(`fpna-ins-fc:${projectId}:${scope}`, () =>
    newestForecasts(projectId, { scope }, 20),
  )
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [f, setF] = useState({ forecast: '', month: months[0] })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async () => {
    if (!f.forecast) return
    const body: rc4.Rc4Analyse = { forecast_id: f.forecast, month: f.month }
    setBusy(true)
    setError(null)
    try {
      await fpna.insights.analyse(projectId, keys.current.keyFor('analyse', body), body)
      toast('Analysis complete')
      list.reload()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <p role="note" className="rounded-control bg-info-soft px-3 py-2 text-caption">
        Insights are calculated from your authorized figures with transparent rules. They are advice
        for a person to review: nothing is posted, paid, borrowed or changed until a human approves
        it through the normal workflow.
      </p>
      <p role="note" className="rounded-control bg-neutral-soft px-3 py-2 text-caption">
        Live AI is not activated: it is deferred until a provider is approved. Every insight here is
        rule-based (deterministic); the six rules are unused budget, spending over budget, collection
        risk, cash shortage, marketing cost per booking and dependence on new borrowing.
      </p>
      <Recommendations />
      <AutomationRuns />
      <Panel title="Run an analysis">
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="Forecast">
            <NamedSelect
              options={(forecasts.data?.items ?? []).map((x) => ({
                id: x.id,
                label: `${x.data.start} · ${x.data.months} months · ${new Date(x.generated_at).toLocaleDateString('en-IN')}`,
              }))}
              placeholder="Choose a forecast"
              value={f.forecast}
              onChange={(v) => setF({ ...f, forecast: v })}
            />
          </FormField>
          <FormField label="Month">
            <NamedSelect
              options={months.map((m) => ({ id: m, label: monthLabel(m) }))}
              value={f.month}
              onChange={(v) => setF({ ...f, month: v })}
            />
          </FormField>
          <div className="flex items-end">
            <Button
              variant="primary"
              disabled={!can('fpna_insight:run') || !f.forecast || busy}
              title={can('fpna_insight:run') ? undefined : 'Your role cannot run analyses'}
              onClick={run}
            >
              {busy ? 'Analysing…' : 'Analyse'}
            </Button>
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-danger">
            {error}
          </p>
        )}
      </Panel>
      <QueryBoundary
        query={list.query}
        what="Insights"
        operations={['rc4ListInsights']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No insights yet"
        emptyHint="Run an analysis on a forecast. When the figures support no advice, none is shown."
      >
        {() => (
          <div className="flex flex-col gap-3">
            {list.items.map((i) => (
              <InsightCard key={i.id} insight={i} onChanged={list.reload} />
            ))}
            <LoadMore list={list} />
          </div>
        )}
      </QueryBoundary>
    </div>
  )
}

function InsightCard({
  insight: i,
  onChanged,
}: {
  insight: rc4.Rc4Insight
  onChanged: () => void
}) {
  const { projectId, can } = useFpna()
  const drill = useDrillDown()
  const [act, setAct] = useState<rc4.Rc4Review['action'] | null>(null)
  const [reason, setReason] = useState('')
  const [converting, setConverting] = useState(false)
  const now = useNow()
  const expired = new Date(i.expires_at).getTime() < now
  const body: rc4.Rc4Review = {
    expected_version: i.version,
    action: act ?? 'review',
    reason: reason.trim(),
  }
  const fallback = i.limitations.some(isProviderFallbackNote)
  const limits = i.limitations.filter((l) => !isProviderFallbackNote(l))
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="info">{insightRule(i.kind)}</Badge>
        <StatusBadge status={i.status} />
        <Badge tone="neutral">{producedBy(i)}</Badge>
        {expired && <Badge tone="warning">Expired</Badge>}
      </div>
      <h3 className="mt-2 text-subheading">{prose(i.title)}</h3>
      <p className="text-body">{prose(i.rationale)}</p>
      {fallback && (
        <p role="note" className="mt-1 rounded-control bg-warning-soft px-3 py-2 text-caption">
          The AI provider was unavailable, so this was produced by the rules.
        </p>
      )}
      <p className="mt-1 text-caption text-foreground-muted">
        Generated {new Date(i.generated_at).toLocaleString('en-IN')} · valid until{' '}
        {new Date(i.expires_at).toLocaleString('en-IN')} · confidence {i.confidence ?? 'not stated'}
      </p>
      <div className="mt-3">
        <DataTable
          embedded
          rowKey={(e) => `${e.metric}${e.as_of}`}
          rows={i.evidence}
          emptyMessage="No evidence was returned."
          columns={[
            { id: 'm', header: 'Evidence', render: (e) => evidenceMetric(e.metric) },
            {
              id: 'v',
              header: 'Value',
              render: (e) => evidenceValue(e.value, e.unit),
            },
            {
              id: 'a',
              header: 'As of',
              render: (e) => new Date(e.as_of).toLocaleDateString('en-IN'),
            },
            {
              id: 's',
              header: 'Source',
              render: (e) => {
                const href = drill(e.source)
                return href ? (
                  <Link className="text-caption text-brand hover:underline" to={href}>
                    {entityName(e.source.entity_type)} · {maskIds(e.source.reference)}
                  </Link>
                ) : (
                  <SourceList sources={[e.source]} />
                )
              },
            },
          ]}
        />
      </div>
      {limits.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-caption text-foreground-muted">
          {limits.map((l) => (
            <li key={l}>{prose(l)}</li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {i.status !== 'converted' &&
          i.status !== 'dismissed' &&
          (['review', 'dismiss'] as const).map((a) => (
            <Button
              key={a}
              size="sm"
              disabled={!can('fpna_insight:review') || expired}
              title={expired ? 'Expired suggestions are blocked' : undefined}
              onClick={() => {
                setReason('')
                setAct(a)
              }}
            >
              {a === 'review' ? 'Mark reviewed' : 'Dismiss'}
            </Button>
          ))}
        {i.suggested &&
          i.status !== 'dismissed' &&
          (i.linked_request_id ? (
            <Link className="text-brand hover:underline" to={route('transfers')}>
              A draft already exists for this insight
            </Link>
          ) : (
            <Button
              size="sm"
              variant="primary"
              disabled={expired || !can('fpna_transfer:create')}
              title={expired ? 'Expired suggestions are blocked' : undefined}
              onClick={() => setConverting(true)}
            >
              Create a budget proposal
            </Button>
          ))}
      </div>
      {act && (
        <ActionDialog
          title={act === 'review' ? 'Mark as reviewed' : 'Dismiss this insight'}
          subtitle="This records a view only. It posts and changes nothing."
          intent={`insight:${i.id}:${act}`}
          body={body}
          run={(key) => fpna.insights.review(projectId, key, i.id, body)}
          canConfirm={reason.trim().length >= 3}
          onClose={() => setAct(null)}
          onDone={() => {
            setAct(null)
            onChanged()
          }}
        >
          <FormField label="Reason" required>
            <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
          </FormField>
        </ActionDialog>
      )}
      {converting && i.suggested && (
        <Convert
          insight={i}
          suggested={i.suggested}
          onClose={() => setConverting(false)}
          onDone={() => {
            setConverting(false)
            onChanged()
          }}
        />
      )}
    </Card>
  )
}

/**
 * Who produced an insight, as the server labels it (F18). Only `model` with the provider's own version is model
 * output; everything else is the deterministic rules. Nothing is ever presented as live AI.
 */
function producedBy(i: rc4.Rc4Insight): string {
  if (i.generated_by === 'model' && i.model_version && i.model_version !== 'rules-1')
    return `Reworded by model ${i.model_version} (figures from the rules)`
  return 'Rule-based (deterministic)'
}

/**
 * Where an evidence figure's source record can be opened, only when this person may open that screen. A source
 * with no screen, or one the role cannot open, is named but not linked.
 */
function useDrillDown(): (s: rc4.Rc4Source) => string | null {
  const { can, limit } = useFpna()
  const user = useSession()
  const screen = (id: string, query = ''): string | null => {
    const s = SCREENS.find((x) => x.id === id)
    return s && allowed(s, can, limit.limited) ? `${route(id)}${query}` : null
  }
  return (s) => {
    switch (s.entity_type) {
      case 'forecast':
        return screen('forecast', `?forecast=${encodeURIComponent(s.entity_id)}`)
      case 'budget_use':
        return screen('utilization')
      case 'receivables':
        return hasPermission(user, 'finance:view') ? '/crm/finance/invoices' : null
      case 'marketing':
        return hasPermission(user, 'marketing_planning:view') ? '/crm/marketing/projections' : null
      case 'sales':
        return hasPermission(user, 'postsales:view') ? '/crm/bookings' : null
      default:
        return null
    }
  }
}

function Convert({
  insight,
  suggested,
  onClose,
  onDone,
}: {
  insight: rc4.Rc4Insight
  suggested: rc4.Rc4MoveInput
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useFpna()
  const keys = useRef(new IntentKeys())
  const input: rc4.Rc4MoveInput = { ...suggested, insight_id: insight.id }
  const preview = useRc2Query(`fpna-convert:${insight.id}`, () =>
    fpna.adjustments.preview(projectId, keys.current.keyFor('preview', input), input),
  )
  return (
    <ActionDialog
      title="Create a budget proposal"
      subtitle="A fresh preview is taken first. The draft then needs ordinary approval; nothing changes before that."
      intent={`convert:${insight.id}`}
      body={{ preview: preview.data?.digest }}
      run={(key) =>
        fpna.adjustments.create(projectId, key, {
          data: preview.data!.data,
          digest: preview.data!.digest,
        })
      }
      canConfirm={preview.status === 'ready'}
      confirmLabel="Save as draft"
      doneMessage="Draft proposal created"
      onClose={onClose}
      onDone={onDone}
    >
      <QueryBoundary query={preview} what="Preview" operations={['rc4PreviewAdjustment']}>
        {(p) => (
          <ul className="list-disc pl-5 text-body">
            <li>
              {label(p.data.kind)}: {p.data.legs.length} line change(s)
            </li>
            {p.warnings.map((w) => (
              <li key={w} className="text-warning">
                {w}
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
    </ActionDialog>
  )
}
