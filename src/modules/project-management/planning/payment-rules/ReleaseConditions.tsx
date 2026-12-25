import { useRef, useState } from 'react'
import {
  Badge,
  Button,
  Card,
  DataTable,
  FormField,
  Modal,
  Textarea,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { IntentKeys, fpna, isPending, isStaleVersion, type rc4_final_2 } from '@shared/api/planning'
import { NamedSelect, QueryBoundary, loadTowers, useRc2Query } from '@shared/planning'
import { useCan } from '@shared/auth/useCan'
import { towerTitle } from '@modules/crm/milestones/milestonesApi'
import { loadUnit } from '../property-inventory/inventoryApi'
import { useProject } from '@shared/project/project'

type Rule = rc4_final_2.Rc432ReleaseRule
const CONDITIONS: { id: Rule['condition']; label: string }[] = [
  { id: 'as_certified', label: 'As each milestone is certified' },
  { id: 'unit_certified', label: "When the unit's own milestone is certified" },
  { id: 'tower_certified', label: "When the tower's milestone is certified" },
  { id: 'all_units_certified', label: 'When every unit has certified the milestone' },
]
const label = (c: Rule['condition']) => CONDITIONS.find((x) => x.id === c)?.label ?? c
const SCOPE: Record<Rule['scope_kind'], string> = {
  project: 'Whole project',
  tower: 'One tower',
  unit: 'One unit',
}
const STALE = 'Someone changed this condition; reload.'

type UnitName = { number: string; floor: number | null; tower: string | null }

const unitText = (u: UnitName): string =>
  `Unit ${u.number}${u.floor !== null ? `, floor ${u.floor}` : ''}${u.tower ? `, ${towerTitle(u.tower)}` : ''}`

/**
 * Which units a rule's condition is checked for, in words. RC4 final.2 sends the rule's `location` (project, tower, floor, unit and
 * milestone names): for a unit rule it is that unit; for a tower or project rule it is the reference unit whose stage certificate
 * releases it. An earlier server sends no location, so the tower list and, for a unit rule, the unit's own record are used instead;
 * a name that is not available is stated as such, never guessed.
 */
function eligibility(
  r: Rule,
  projectName: string | undefined,
  towerName: string | undefined,
  unit: UnitName | undefined,
): string {
  const at = r.location
  const project = at?.project_name || projectName
  const tower = at?.tower_name || towerName
  const ref: UnitName | undefined = at?.unit_number
    ? { number: at.unit_number, floor: at.floor, tower: at.tower_name }
    : unit
  if (r.scope_kind === 'project')
    return `${project ? `Every unit of ${project}` : 'Every unit of the project'}${ref ? ` (released by the certificate of ${unitText(ref).replace(/^Unit/, 'unit')})` : ''}`
  if (r.scope_kind === 'tower')
    return `${tower ? `Units of ${towerTitle(tower)}` : 'Units of one tower'}${ref ? ` (released by the certificate of ${unitText(ref).replace(/^Unit/, 'unit')})` : ''}`
  if (ref) return `${unitText(ref)} only`
  return 'One unit (its name is not available to your role)'
}

/**
 * What each payment rule waits for before a payment becomes due: a unit's, a tower's or the project's milestone. The server states
 * whether the condition has been met (released); nothing is inferred here. Changing a condition needs a reason and is recorded.
 * After a change the list is read again, so what is shown is the version the server stored, never the local edit.
 */
export default function ReleaseConditions({ projectId }: { projectId: string }) {
  const canEdit = useCan('billing_rules:edit')
  const q = useRc2Query(`release-rules:${projectId}`, () =>
    fpna.releaseRules.list(projectId, { limit: 100 }),
  )
  const towers = useAsync(`release-towers:${projectId}`, () => loadTowers(projectId))
  const project = useProject()
  // The project chosen in the top bar is the one these rules belong to; its name is only shown when it is that project.
  const projectName = project.id === projectId ? project.name : undefined
  const towerName = (id: string | null) =>
    id ? towers.data?.find((t) => t.id === id)?.name : undefined
  const unitIds =
    q.status === 'ready'
      ? [
          ...new Set(
            q.data.items.flatMap((r) =>
              // Only an earlier server's unit rule, which carries no location, needs the unit read on its own.
              r.scope_kind === 'unit' && r.unit_id && !r.location?.unit_number ? [r.unit_id] : [],
            ),
          ),
        ]
      : []
  // Each unit is read on its own; one the person may not read (or that is gone) is simply left unnamed.
  const units = useAsync(`release-units:${projectId}:${unitIds.join(',')}`, async () => {
    const got = await Promise.allSettled(unitIds.map((id) => loadUnit(projectId, id)))
    return new Map(
      got.flatMap((g, i) =>
        g.status === 'fulfilled'
          ? [[unitIds[i], { number: g.value.number, floor: g.value.floor, tower: g.value.tower_name }] as const]
          : [],
      ),
    )
  }, { enabled: unitIds.length > 0 })
  const [editing, setEditing] = useState<Rule | null>(null)
  const [saved, setSaved] = useState<{ id: string; version: number } | null>(null)
  const stored = saved && q.status === 'ready' ? q.data.items.find((r) => r.id === saved.id) : null
  const mismatch = !!saved && !!stored && stored.version !== saved.version
  return (
    <Card>
      <h2 className="mb-1 text-heading font-semibold">Release conditions</h2>
      <p className="mb-3 text-caption text-foreground-muted">
        A payment is released when its condition is met for the unit, the tower or the whole
        project. The state shown is the server's.
      </p>
      {saved && stored && !mismatch && (
        <p role="status" className="mb-3 rounded-control bg-success-soft px-3 py-2 text-caption">
          Saved. The server now holds version {stored.version}: {label(stored.condition)}.
        </p>
      )}
      {mismatch && stored && (
        <p role="alert" className="mb-3 rounded-control bg-warning-soft px-3 py-2 text-caption">
          The change returned version {saved.version}, but the server's list reads version{' '}
          {stored.version} ({label(stored.condition)}). The list shows what the server stored.
        </p>
      )}
      <QueryBoundary
        query={q}
        what="Release conditions"
        operations={['rc432ListReleaseRules']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No payment rule has a release condition"
      >
        {(d) => (
          <DataTable
            embedded
            rowKey={(r) => r.id}
            rows={d.items}
            columns={[
              { id: 'n', header: 'Order', render: (r: Rule) => r.sequence },
              { id: 's', header: 'Applies to', render: (r: Rule) => SCOPE[r.scope_kind] },
              {
                id: 'u',
                header: 'Eligible units',
                render: (r: Rule) =>
                  eligibility(
                    r,
                    projectName,
                    towerName(r.tower_id ?? null),
                    r.unit_id ? units.data?.get(r.unit_id) : undefined,
                  ),
              },
              {
                id: 'm',
                header: 'Milestone',
                render: (r: Rule) => r.location?.milestone_name ?? (r.milestone_id ? 'Not named' : '—'),
              },
              { id: 'd', header: 'Rule', render: (r: Rule) => r.detail },
              { id: 'c', header: 'Waits for', render: (r: Rule) => label(r.condition) },
              {
                id: 'r',
                header: 'State',
                render: (r: Rule) => (
                  <Badge tone={r.released ? 'success' : 'warning'}>
                    {r.released ? 'Condition met' : 'Waiting'}
                  </Badge>
                ),
              },
              { id: 'v', header: 'Version', render: (r: Rule) => `v${r.version}` },
              {
                id: 'e',
                header: '',
                render: (r: Rule) =>
                  canEdit ? (
                    <Button size="sm" variant="outline" onClick={() => setEditing(r)}>
                      Change condition
                    </Button>
                  ) : null,
              },
            ]}
          />
        )}
      </QueryBoundary>
      {editing && (
        <ConditionDialog
          projectId={projectId}
          rule={editing}
          onClose={() => setEditing(null)}
          onStale={q.reload}
          onDone={(r) => {
            setEditing(null)
            setSaved({ id: r.id, version: r.version })
            q.reload()
          }}
        />
      )}
    </Card>
  )
}

function ConditionDialog({
  projectId,
  rule,
  onClose,
  onStale,
  onDone,
}: {
  projectId: string
  rule: Rule
  onClose: () => void
  onStale: () => void
  onDone: (saved: Rule) => void
}) {
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [condition, setCondition] = useState<Rule['condition']>(rule.condition)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stale, setStale] = useState(false)
  const body: rc4_final_2.Rc432ReleaseConditionInput = {
    condition,
    expected_version: rule.version,
    reason: reason.trim(),
  }
  const intent = `release-${rule.id}-${condition}-${rule.version}`
  const canConfirm = !stale && condition !== rule.condition && reason.trim().length >= 3
  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await fpna.releaseRules.set(
        projectId,
        keys.current.keyFor(intent, body),
        rule.id,
        body,
      )
      keys.current.settle(intent)
      toast('Release condition saved')
      onDone(r)
    } catch (e) {
      if (isStaleVersion(e)) {
        setStale(true)
        setError(STALE)
        onStale()
      } else {
        setError(isPending(e) ? 'The server has not confirmed this action yet.' : errorMessage(e))
      }
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="Change the release condition"
      subtitle={rule.detail}
      closeOnBackdrop={!busy}
      footer={
        <>
          <Button onClick={onClose}>{stale ? 'Close and reload' : 'Cancel'}</Button>
          <Button variant="primary" disabled={busy || !canConfirm} onClick={save}>
            {busy ? 'Working…' : 'Confirm'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-caption text-foreground-muted">
          Applies to: {SCOPE[rule.scope_kind]} · version {rule.version}
        </p>
        <FormField label="Waits for">
          <NamedSelect
            options={CONDITIONS}
            value={condition}
            onChange={(v) => setCondition(v as Rule['condition'])}
          />
        </FormField>
        <FormField label="Reason" required>
          <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-body text-danger">
          {error}
        </p>
      )}
    </Modal>
  )
}
