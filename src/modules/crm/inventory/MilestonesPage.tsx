import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Badge, Button, Card, EmptyState, Input, PageHeader, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { fmtDayYear } from '@shared/utils/format'
import { OptionSelect } from '../owners/controls'
import {
  addMilestone,
  listMilestones,
  loadStructure,
  moveMilestone,
  type MilestoneReport,
  type MilestoneStatus,
} from './extension'

const LABEL: Record<MilestoneStatus, string> = {
  yet_to_start: 'Yet to start',
  in_progress: 'In progress',
  completed: 'Completed',
}

/** Where a milestone can go from its status. */
const NEXT: Record<MilestoneStatus, MilestoneStatus[]> = {
  yet_to_start: ['in_progress'],
  in_progress: ['completed', 'yet_to_start'],
  completed: ['in_progress'],
}

/** Construction milestones of a tower: the progress, and the steps in order. */
export default function MilestonesPage({ projectId }: { projectId: string }) {
  const toast = useToast()
  const canManage = useCan('inventory:manage')
  const structure = useAsync(`structure:${projectId}`, () => loadStructure(projectId))
  const [picked, setPicked] = useState('')
  const towers = structure.data?.towers ?? []
  const towerId = picked || towers[0]?.id || ''
  const [name, setName] = useState('')
  const [override, setOverride] = useState<{ key: string; report: MilestoneReport } | null>(null)

  const loaded = useAsync(`milestones:${projectId}:${towerId}`, () =>
    towerId ? listMilestones(projectId, towerId) : Promise.resolve(null),
  )
  // What a write returned is shown at once, until the next load.
  const overrideKey = towerId
  const report = override?.key === overrideKey ? override.report : loaded.data
  const show = (next: MilestoneReport) => setOverride({ key: overrideKey, report: next })

  const move = async (id: string, status: MilestoneStatus) => {
    try {
      show(await moveMilestone(projectId, id, status))
    } catch (error) {
      toast(errorMessage(error))
    }
  }
  const add = async () => {
    try {
      show(await addMilestone(projectId, towerId, name.trim()))
      setName('')
    } catch (error) {
      toast(errorMessage(error))
    }
  }

  const p = report?.progress

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Inventory"
        title="Milestone completion"
        subtitle="Track and manage construction milestones."
      />
      <div className="flex items-center gap-3">
        <span className="text-body text-foreground-muted">Tower name</span>
        <div className="w-[200px]">
          <OptionSelect
            label="Tower name"
            value={towerId}
            onChange={(v) => (setPicked(v), setOverride(null))}
            options={towers.map((t) => ({ id: t.id, label: t.name }))}
          />
        </div>
      </div>

      {!!structure.error && (
        <EmptyState title="Could not load the towers" description={errorMessage(structure.error)} />
      )}
      {!!loaded.error && (
        <EmptyState
          title="Could not load the milestones"
          description={errorMessage(loaded.error)}
        />
      )}
      {p && (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-heading">Milestone progress</h2>
            <span className="text-subheading">{p.percent}% complete</span>
          </div>
          <div
            role="progressbar"
            aria-label="Milestone progress"
            aria-valuenow={p.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-3 h-[8px] overflow-hidden rounded-full bg-line"
          >
            <div className="h-full bg-brand" style={{ width: `${p.percent}%` }} />
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-caption text-foreground-muted">
            <span>Completed {p.completed}</span>
            <span>In progress {p.in_progress}</span>
            <span>Yet to start {p.yet_to_start}</span>
          </div>
          <dl className="mt-4 grid gap-4 sm:grid-cols-3">
            {[
              ['Last completed', p.last_completed],
              ['In progress', p.in_progress_name],
              ['Up next', p.up_next],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-caption text-foreground-muted">{label}</dt>
                <dd className="text-subheading">{value ?? '—'}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}

      <h2 className="text-heading">Construction milestones</h2>
      {report && report.items.length === 0 && (
        <EmptyState
          title="No milestones yet"
          description={
            canManage
              ? 'Add the first milestone of this tower below.'
              : 'Milestones show here once they are added.'
          }
        />
      )}
      {report?.items.map((m) => (
        <Card key={m.id} className="flex flex-wrap items-center justify-between gap-3">
          <div className={m.locked ? 'text-foreground-muted' : undefined}>
            <div className="text-subheading">{m.name}</div>
            {m.locked && m.opens_after && (
              <div className="text-caption">
                Opens once &ldquo;{m.opens_after}&rdquo; is completed.
              </div>
            )}
            {m.completed_at && (
              <div className="text-caption text-foreground-muted">
                Completed {fmtDayYear(m.completed_at)}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Badge
              tone={
                m.status === 'completed'
                  ? 'success'
                  : m.status === 'in_progress'
                    ? 'warning'
                    : 'neutral'
              }
            >
              {LABEL[m.status]}
            </Badge>
            {canManage &&
              !m.locked &&
              NEXT[m.status].map((s) => (
                <Button key={s} onClick={() => void move(m.id, s)}>
                  {s === 'in_progress' && m.status === 'yet_to_start'
                    ? 'Start'
                    : s === 'completed'
                      ? 'Mark completed'
                      : s === 'yet_to_start'
                        ? 'Back to yet to start'
                        : 'Reopen'}
                </Button>
              ))}
            <ChevronDown size={16} className="text-foreground-muted" aria-hidden="true" />
          </div>
        </Card>
      ))}
      {canManage && towerId && (
        <Card className="flex flex-wrap items-center gap-3">
          <div className="min-w-[260px] flex-1">
            <Input
              aria-label="New milestone name"
              placeholder="Name of the next milestone"
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <Button variant="primary" disabled={!name.trim()} onClick={() => void add()}>
            Add milestone
          </Button>
        </Card>
      )}
    </div>
  )
}
