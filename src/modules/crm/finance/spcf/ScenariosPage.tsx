import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Badge,
  Button,
  Card,
  DataTable,
  FormField,
  Input,
  Modal,
  PageHeader,
  Select,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import {
  IntentKeys,
  forecasts,
  isPending,
  type Scenario,
  type ScenarioDraft,
  everyPage,
} from '@shared/api/planning'
import {
  ProjectBoundary,
  QueryBoundary,
  useRc2Query,
  useSpcfProject,
  usePlanningCan,
} from '@shared/planning'

const KINDS = ['custom', 'conservative', 'optimistic', 'base', 'operational', 'baseline'] as const
const DEFAULTS = {
  name: '',
  kind: 'custom',
  price_multiplier: '1',
  units_per_month: '0',
  cancellation: '0',
  cpl: '0.00',
  conversion: '0',
  collection_lag_days: '0',
  loan_lag_days: '0',
  milestone_delay_days: '0',
  cost_multiplier: '1',
  payable_shift_days: '0',
  financing: '0.00',
}

/** Scenarios are what-ifs: they never write to facts, and baseline cases cannot be edited. */
export default function ScenariosPage() {
  const project = useSpcfProject()
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Forecast scenarios"
        subtitle="Compare the baseline with conservative, optimistic and custom cases. A scenario changes assumptions only, never recorded cash."
      />
      <ProjectBoundary project={project}>{(id) => <Body projectId={id} />}</ProjectBoundary>
    </div>
  )
}

function Body({ projectId }: { projectId: string }) {
  const [search] = useSearchParams()
  const q = useRc2Query(`scenarios-page:${projectId}`, () =>
    everyPage((cursor, limit) => forecasts.scenarios.list(projectId, { cursor, limit })),
  )
  const can = usePlanningCan(projectId)
  const [adding, setAdding] = useState(false)
  return (
    <>
      <div>
        <Button
          variant="primary"
          size="sm"
          disabled={!can('forecast:create') || !search.get('plan')}
          onClick={() => setAdding(true)}
        >
          New scenario
        </Button>
        {!search.get('plan') && (
          <span className="ml-2 text-caption text-foreground-muted">
            Open from a sales plan (?plan=…) to add one.
          </span>
        )}
      </div>
      <QueryBoundary
        query={q}
        what="Scenarios"
        operations={['listScenarios']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No scenarios yet"
      >
        {(d) => (
          <Card padded={false}>
            <DataTable
              rowKey={(s) => s.id}
              rows={d.items}
              columns={[
                { id: 'name', header: 'Scenario', render: (s: Scenario) => s.name },
                { id: 'kind', header: 'Kind', render: (s) => <Badge>{s.kind}</Badge> },
                { id: 'price', header: 'Price ×', render: (s) => s.price_multiplier },
                { id: 'cancel', header: 'Cancellation %', render: (s) => s.cancellation },
                {
                  id: 'lag',
                  header: 'Collection lag (days)',
                  render: (s) => s.collection_lag_days,
                },
                {
                  id: 'imm',
                  header: '',
                  render: (s) => (s.immutable ? <Badge tone="outline">Locked baseline</Badge> : ''),
                },
              ]}
            />
          </Card>
        )}
      </QueryBoundary>
      {adding && (
        <CreateModal
          projectId={projectId}
          planId={search.get('plan') ?? ''}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false)
            q.reload()
          }}
        />
      )}
    </>
  )
}

function CreateModal({
  projectId,
  planId,
  onClose,
  onDone,
}: {
  projectId: string
  planId: string
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [f, setF] = useState(DEFAULTS)
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof DEFAULTS, v: string) => setF((c) => ({ ...c, [k]: v }))
  const int = (k: keyof typeof DEFAULTS) => Number(f[k])
  const save = async () => {
    const body: ScenarioDraft = {
      name: f.name.trim(),
      kind: f.kind as ScenarioDraft['kind'],
      sales_plan_id: planId,
      price_multiplier: f.price_multiplier,
      units_per_month: int('units_per_month'),
      cancellation: f.cancellation,
      cpl: f.cpl,
      conversion: f.conversion,
      collection_lag_days: int('collection_lag_days'),
      loan_lag_days: int('loan_lag_days'),
      milestone_delay_days: int('milestone_delay_days'),
      cost_multiplier: f.cost_multiplier,
      payable_shift_days: int('payable_shift_days'),
      financing: f.financing,
      currency: 'INR',
    }
    try {
      await forecasts.scenarios.create(projectId, keys.current.keyFor('create', body), body)
      toast('Scenario saved')
      onDone()
    } catch (e) {
      setError(isPending(e) ? 'The server has not confirmed scenarios yet.' : errorMessage(e))
    }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="New scenario"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!f.name.trim()} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Name" required>
          <Input value={f.name} maxLength={160} onChange={(e) => set('name', e.target.value)} />
        </FormField>
        <FormField label="Kind">
          <Select options={KINDS} value={f.kind} onChange={(e) => set('kind', e.target.value)} />
        </FormField>
        {(
          [
            'price_multiplier',
            'cancellation',
            'cpl',
            'conversion',
            'cost_multiplier',
            'financing',
            'units_per_month',
            'collection_lag_days',
            'loan_lag_days',
            'milestone_delay_days',
            'payable_shift_days',
          ] as const
        ).map((k) => (
          <FormField key={k} label={k.replace(/_/g, ' ')}>
            <Input
              inputMode="decimal"
              value={f[k]}
              onChange={(e) => set(k, e.target.value.trim())}
            />
          </FormField>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-body text-danger">
          {error}
        </p>
      )}
    </Modal>
  )
}
