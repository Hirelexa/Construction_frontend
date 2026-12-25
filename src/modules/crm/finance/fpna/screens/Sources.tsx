import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Badge, type BadgeTone, Button, DataTable, FormField } from '@shared/components'
import { fpna, type rc4_1, type rc4_2 } from '@shared/api/planning'
import { NamedSelect, QueryBoundary } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { useLabels } from '../lookupApi'
import { LookupField } from '../LookupField'
import { usePagedList } from '../usePagedList'
import ActionDialog from '../../spcf/ActionDialog'
import { label } from '../format'
import { LoadMore, Panel } from '../ui'

const TONE: Record<rc4_1.Rc41FinancialSource['status'], BadgeTone> = {
  complete: 'success',
  partial: 'warning',
  missing: 'danger',
  stale: 'warning',
  unavailable: 'neutral',
}
const MODULES: rc4_2.Rc41MappingInput['module'][] = [
  'expense',
  'marketing_plan',
  'marketing_spend',
  'contractor',
  'labour_cost',
  'payroll',
  'refund_request',
  'loan_interest',
]

/**
 * S25 Financial sources (RC4.1). One row per source the forecast and budget use: whether it is
 * complete, how many records back it, when it last changed and, for a source that does not exist in
 * this ERP, exactly what is missing. Below it, which department, cost centre and category each
 * source module feeds: an unmapped record is left out of budget use, so gaps here matter.
 */
export default function Sources() {
  const { projectId } = useFpna()
  const q = useRc2Query(`fpna-sources:${projectId}`, () => fpna.setup.sources(projectId))
  return (
    <div className="flex flex-col gap-4">
      <Panel title="Source completeness">
        <QueryBoundary query={q} what="Financial sources" operations={['rc41ListSources']}>
          {(d) => {
            const bad = d.items.filter((s) => s.status !== 'complete')
            return (
              <div className="flex flex-col gap-3">
                <p
                  role={bad.length ? 'alert' : 'status'}
                  className={`rounded-control px-3 py-2 text-body ${bad.length ? 'bg-warning-soft font-medium' : 'bg-pale'}`}
                >
                  {bad.length
                    ? `${bad.length} of ${d.items.length} sources are not complete. Figures that depend on them are partial, and an unavailable source is never counted as zero.`
                    : `All ${d.items.length} sources are complete.`}
                </p>
                <DataTable
                  embedded
                  rowKey={(s) => s.source}
                  rows={d.items}
                  columns={[
                    { id: 's', header: 'Source', render: (s) => s.label },
                    {
                      id: 't',
                      header: 'Status',
                      render: (s) => <Badge tone={TONE[s.status]}>{s.status}</Badge>,
                    },
                    { id: 'r', header: 'Records', render: (s) => s.records },
                    {
                      id: 'c',
                      header: 'Last changed',
                      render: (s) =>
                        s.last_changed_at
                          ? new Date(s.last_changed_at).toLocaleString('en-IN')
                          : '—',
                    },
                    {
                      id: 'f',
                      header: 'Reads from',
                      render: (s) => s.feeds.map(label).join(', ') || '—',
                    },
                    {
                      id: 'w',
                      header: 'Why',
                      render: (s) => (
                        <div className="flex flex-col gap-1">
                          {s.reason && <span>{s.reason}</span>}
                          {s.dependency && <Dependency d={s.dependency} />}
                        </div>
                      ),
                    },
                  ]}
                />
              </div>
            )
          }}
        </QueryBoundary>
      </Panel>
      <Mappings />
    </div>
  )
}

function Dependency({ d }: { d: rc4_1.Rc41Dependency }) {
  return (
    <ul className="list-disc pl-4 text-caption text-foreground-muted">
      {d.missing_entities.length > 0 && (
        <li>Missing records: {d.missing_entities.map(label).join(', ')}</li>
      )}
      {d.missing_apis.length > 0 && <li>Missing APIs: {d.missing_apis.join(', ')}</li>}
      {d.missing_workflow && <li>Missing workflow: {d.missing_workflow}</li>}
      {d.recommendation && <li>{d.recommendation}</li>}
    </ul>
  )
}

type Draft = {
  module: rc4_2.Rc41MappingInput['module']
  department_id: string
  cost_center_id: string
  category_id: string
  campaign_id: string
}
const blank = (): Draft => ({
  module: 'expense',
  department_id: '',
  cost_center_id: '',
  category_id: '',
  campaign_id: '',
})

function Mappings() {
  const { projectId, can } = useFpna()
  const manage = can('fpna_setup:manage')
  const labels = useLabels()
  const list = usePagedList(`fpna-mappings:${projectId}`, (cursor) =>
    fpna.setup.mappings.list(projectId, { limit: 50, cursor }),
  )
  const [dlg, setDlg] = useState<{ row: rc4_2.Rc41Mapping | null } | null>(null)
  const [del, setDel] = useState<rc4_2.Rc41Mapping | null>(null)
  const [d, setD] = useState<Draft>(blank())
  const open = (row: rc4_2.Rc41Mapping | null) => {
    setD(
      row
        ? {
            module: row.module as Draft['module'],
            department_id: row.department_id,
            cost_center_id: row.cost_center_id,
            category_id: row.category_id,
            campaign_id: row.campaign_id ?? '',
          }
        : blank(),
    )
    setDlg({ row })
  }
  const done = () => {
    setDlg(null)
    setDel(null)
    list.reload()
  }
  const input = {
    module: d.module,
    department_id: d.department_id,
    cost_center_id: d.cost_center_id,
    category_id: d.category_id,
    campaign_id: d.campaign_id || null,
  }
  const complete = Boolean(d.department_id && d.cost_center_id && d.category_id)
  return (
    <Panel
      title="Which budget line each source feeds"
      actions={
        manage ? (
          <Button size="sm" variant="primary" onClick={() => open(null)}>
            <Plus size={14} aria-hidden="true" /> New mapping
          </Button>
        ) : undefined
      }
    >
      <QueryBoundary
        query={list.query}
        what="Source mappings"
        operations={['rc41ListMappings']}
        isEmpty={(x) => x.items.length === 0}
        emptyTitle="No mappings yet"
        emptyHint="Until a source module is mapped, its records are left out of budget use."
      >
        {() => (
          <>
            <DataTable
              embedded
              rowKey={(m) => m.id}
              rows={list.items}
              columns={[
                { id: 'm', header: 'Source module', render: (m) => label(m.module) },
                { id: 'd', header: 'Department', render: (m) => labels(m.department_id) },
                { id: 'c', header: 'Cost centre', render: (m) => labels(m.cost_center_id) },
                { id: 'k', header: 'Category', render: (m) => labels(m.category_id) },
                { id: 'p', header: 'Campaign', render: (m) => labels(m.campaign_id) },
                {
                  id: 'a',
                  header: 'Actions',
                  render: (m) =>
                    manage ? (
                      <span className="flex gap-2">
                        <Button size="sm" onClick={() => open(m)}>
                          Edit
                        </Button>
                        <Button size="sm" onClick={() => setDel(m)}>
                          Remove
                        </Button>
                      </span>
                    ) : (
                      '—'
                    ),
                },
              ]}
            />
            <LoadMore list={list} />
          </>
        )}
      </QueryBoundary>
      {dlg && (
        <ActionDialog
          title={dlg.row ? 'Change mapping' : 'New mapping'}
          intent={`mapping-${dlg.row?.id ?? 'new'}`}
          body={{ ...input, v: dlg.row?.version }}
          canConfirm={complete}
          doneMessage="Mapping saved"
          run={(key) =>
            dlg.row
              ? fpna.setup.mappings.update(projectId, key, dlg.row.id, {
                  ...input,
                  expected_version: dlg.row.version,
                })
              : fpna.setup.mappings.create(projectId, key, input)
          }
          onClose={() => setDlg(null)}
          onDone={done}
        >
          <div className="grid gap-3">
            <FormField label="Source module" required>
              <NamedSelect
                // A module the contract does not enumerate (should the server add one) stays choosable when editing it.
                options={(MODULES as string[])
                  .concat(MODULES.includes(d.module) ? [] : [d.module])
                  .map((m) => ({ id: m, label: label(m) }))}
                value={d.module}
                onChange={(m) => setD({ ...d, module: m as Draft['module'] })}
              />
            </FormField>
            <LookupField
              kind="department"
              label="Department"
              required
              value={d.department_id}
              onChange={(id) => setD({ ...d, department_id: id })}
            />
            <LookupField
              kind="cost_center"
              label="Cost centre"
              required
              value={d.cost_center_id}
              onChange={(id) => setD({ ...d, cost_center_id: id })}
            />
            <LookupField
              kind="category"
              label="Category"
              required
              value={d.category_id}
              onChange={(id) => setD({ ...d, category_id: id })}
            />
            <LookupField
              kind="campaign"
              label="Campaign (optional)"
              value={d.campaign_id}
              onChange={(id) => setD({ ...d, campaign_id: id })}
            />
          </div>
        </ActionDialog>
      )}
      {del && (
        <ActionDialog
          title="Remove this mapping?"
          intent={`mapping-del-${del.id}`}
          body={{ id: del.id, v: del.version }}
          danger
          confirmLabel="Remove"
          doneMessage="Mapping removed"
          run={(key) => fpna.setup.mappings.remove(projectId, key, del.id, del.version)}
          onClose={() => setDel(null)}
          onDone={done}
        >
          <p className="text-body">
            Records of {label(del.module)} stop feeding {labels(del.department_id)} until another
            mapping is added. Budget use for them is left out, not counted as zero.
          </p>
        </ActionDialog>
      )}
    </Panel>
  )
}
