import { useState } from 'react'
import { Badge, Button, Card, DataTable, FormField, Textarea } from '@shared/components'
import { fpna, type rc4_3_2 } from '@shared/api/planning'
import { NamedSelect, QueryBoundary, useRc2Query } from '@shared/planning'
import { useCan } from '@shared/auth/useCan'
import ActionDialog from '@modules/crm/finance/spcf/ActionDialog'

type Rule = rc4_3_2.Rc432ReleaseRule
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

/**
 * What each payment rule waits for before a payment becomes due: a unit's, a tower's or the project's milestone. The server states
 * whether the condition has been met (released); nothing is inferred here. Changing a condition needs a reason and is recorded.
 */
export default function ReleaseConditions({ projectId }: { projectId: string }) {
  const canEdit = useCan('billing_rules:edit')
  const q = useRc2Query(`release-rules:${projectId}`, () =>
    fpna.releaseRules.list(projectId, { limit: 100 }),
  )
  const [editing, setEditing] = useState<Rule | null>(null)
  return (
    <Card>
      <h2 className="mb-1 text-heading font-semibold">Release conditions</h2>
      <p className="mb-3 text-caption text-foreground-muted">
        A payment is released when its condition is met for the unit, the tower or the whole
        project. The state shown is the server's.
      </p>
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
          onDone={() => {
            setEditing(null)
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
  onDone,
}: {
  projectId: string
  rule: Rule
  onClose: () => void
  onDone: () => void
}) {
  const [condition, setCondition] = useState<Rule['condition']>(rule.condition)
  const [reason, setReason] = useState('')
  const body: rc4_3_2.Rc432ReleaseConditionInput = {
    condition,
    expected_version: rule.version,
    reason: reason.trim(),
  }
  return (
    <ActionDialog
      title="Change the release condition"
      subtitle={rule.detail}
      intent={`release-${rule.id}-${condition}-${rule.version}`}
      body={body}
      canConfirm={condition !== rule.condition && reason.trim().length >= 3}
      run={(key) => fpna.releaseRules.set(projectId, key, rule.id, body)}
      onClose={onClose}
      onDone={onDone}
    >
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
    </ActionDialog>
  )
}
