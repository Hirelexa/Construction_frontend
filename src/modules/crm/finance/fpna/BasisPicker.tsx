import { useMemo } from 'react'
import { FormField } from '@shared/components'
import { fpna, marketingPlans, salesPlans, type rc4 } from '@shared/api/planning'
import { NamedSelect } from '@shared/planning'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import { BASIS_NAME, type Method } from './gridModel'
import { monthLabel } from '@shared/planning'

type Candidate = { id: string; label: string; source: rc4.Rc4Source }

/**
 * The record a basis-driven line rests on: a budget of this project (seasonal, history), a sales
 * plan (sales target), a marketing plan (seasonal) or a reviewed AI insight (recommendation). Every
 * choice comes from the server's own lists; the server confirms that the record exists and belongs
 * to this project. Milestone allocation has no list to choose from yet, and says so.
 */
export function BasisPicker({
  method,
  value,
  disabled,
  fiscalStart,
  onChange,
}: {
  method: Method
  value: rc4.Rc4Source | undefined
  disabled?: boolean
  /** First day of the year being planned: the snapshots are for that year. */
  fiscalStart: string
  /** `weights` is set when the server's snapshot supplied the twelve month weights. */
  onChange: (source: rc4.Rc4Source | undefined, weights?: string[]) => void
}) {
  const { projectId, fy, ctx } = useFpna()
  const start = (y: number) => `${y}-${String(ctx.fiscal_start_month).padStart(2, '0')}-01`
  const snapshotMethod = ['seasonal', 'sales', 'milestone', 'history'].includes(method)
  const snaps = useRc2Query(
    `fpna-basis-snap:${projectId}:${method}:${fiscalStart}`,
    () => fpna.setup.basis(projectId, { method, fiscal_start: fiscalStart }),
    snapshotMethod,
  )
  const snapshots = snaps.status === 'ready' ? snaps.data.items : []
  const budgets = useRc2Query(
    `fpna-basis-budgets:${projectId}:${fy}`,
    async () => [
      ...(await fpna.budgets.list(projectId, { fiscal_start: start(fy - 1), limit: 50 })).items,
      ...(await fpna.budgets.list(projectId, { fiscal_start: start(fy), limit: 50 })).items,
    ],
    method === 'seasonal' || method === 'history',
  )
  const sales = useRc2Query(
    `fpna-basis-sales:${projectId}`,
    () => salesPlans.list(projectId, {}),
    method === 'sales',
  )
  const marketing = useRc2Query(
    `fpna-basis-marketing:${projectId}`,
    () => marketingPlans.list(projectId, {}),
    method === 'seasonal',
  )
  const insights = useRc2Query(
    `fpna-basis-insights:${projectId}`,
    () => fpna.insights.list(projectId, { limit: 50 }),
    method === 'recommendation',
  )
  const candidates = useMemo<Candidate[]>(() => {
    const out: Candidate[] = []
    if (budgets.status === 'ready')
      for (const b of budgets.data)
        out.push({
          id: b.id,
          label: `Budget · ${b.data.name} · ${monthLabel(b.data.fiscal_start)} · ${b.status}`,
          source: {
            module: 'fpna',
            entity_type: 'budget',
            entity_id: b.id,
            project_id: b.project_id,
            version: b.version,
            reference: b.data.name,
          },
        })
    if (sales.status === 'ready')
      for (const p of sales.data.items)
        out.push({
          id: p.id,
          label: `Sales plan · ${p.name} · ${p.date_from} to ${p.date_to} · ${p.status}`,
          source: {
            module: 'sales',
            entity_type: 'sales_plan',
            entity_id: p.id,
            project_id: p.project_id,
            version: p.version,
            reference: p.name,
          },
        })
    if (marketing.status === 'ready')
      for (const p of marketing.data.items)
        out.push({
          id: p.id,
          label: `Marketing plan · ${p.status} · version ${p.version}`,
          source: {
            module: 'marketing',
            entity_type: 'marketing_plan',
            entity_id: p.id,
            project_id: p.project_id,
            version: p.version,
            reference: `Marketing plan v${p.version}`,
          },
        })
    if (insights.status === 'ready')
      for (const i of insights.data.items.filter((x) => x.status === 'reviewed'))
        out.push({
          id: i.id,
          label: `Reviewed insight · ${i.title}`,
          source: {
            module: 'fpna',
            entity_type: 'insight',
            entity_id: i.id,
            project_id: projectId,
            version: i.version,
            reference: i.title.slice(0, 200),
          },
        })
    return out
  }, [budgets, sales, marketing, insights, projectId])
  if (snapshots.length > 0)
    return (
      <div className="flex flex-col gap-1">
        <FormField label={`Based on (${BASIS_NAME[method]}, from the server)`} required>
          <NamedSelect
            options={snapshots.map((b, n) => ({
              id: String(n),
              label: `${b.source.reference} · as of ${b.as_of.slice(0, 10)}`,
            }))}
            placeholder="Choose a snapshot"
            value={
              value
                ? String(snapshots.findIndex((b) => b.source.entity_id === value.entity_id))
                : ''
            }
            disabled={disabled}
            onChange={(id) => {
              const b = snapshots[Number(id)]
              onChange(b?.source, b ? b.weights.map((w) => w.weight) : undefined)
            }}
          />
        </FormField>
        <p className="text-caption text-foreground-muted">
          The server supplies the dated month weights; they are filled in below and you can still
          check them before previewing. {snapshots[0]?.note}
        </p>
      </div>
    )
  if (method === 'milestone')
    return (
      <p role="note" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
        Milestone-based allocation needs a construction milestone snapshot, and the server returned
        none for this project and year. Nothing is invented here: it becomes available when the
        project has milestones the server can turn into dated weights.
      </p>
    )
  const pending = [budgets, sales, marketing, insights].some((q) => q.status === 'pending')
  return (
    <div className="flex flex-col gap-1">
      <FormField label={`Based on (${BASIS_NAME[method]})`} required>
        <NamedSelect
          options={candidates.map((c) => ({ id: c.id, label: c.label }))}
          placeholder={pending ? 'Loading…' : 'Choose a record'}
          value={value?.entity_id ?? ''}
          disabled={disabled}
          onChange={(id) => onChange(candidates.find((c) => c.id === id)?.source)}
        />
      </FormField>
      {!pending && candidates.length === 0 && (
        <p className="text-caption text-foreground-muted">
          {method === 'recommendation'
            ? 'No reviewed insight exists. Review an insight first: a recommendation is only used after a person has reviewed it.'
            : 'There is no record of this kind to base the allocation on.'}
        </p>
      )}
      {method === 'recommendation' && (
        <p className="text-caption text-foreground-muted">
          An AI recommendation is a suggestion. The weights below are yours to set; the plan still
          needs the normal approval before it is spending authority.
        </p>
      )}
    </div>
  )
}
