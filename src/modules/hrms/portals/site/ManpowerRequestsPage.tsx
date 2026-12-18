import { useState } from 'react'
import { Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { Button, FormField, Input, Modal, PageHeader, Text, useToast } from '@shared/components'
import ManpowerCoverage from '../../ManpowerCoverage'
import {
  createRequisition,
  loadCoverage,
  loadPlanOptions,
  MODE_LABEL,
  PRIORITY_LABEL,
  type FulfillmentMode,
  type Priority,
} from '../../manpowerApi'
import { RequisitionQueue } from '../../ManpowerQueues'
import OptionField from '../../OptionField'
import { Problem } from '../../ui'
import { listTrades } from '../../workforceApi'
import { loadSiteScope } from './api'
import { localDate } from './today'
import { TableShimmer } from '../../TableShimmer'

const SKILLS = [
  { value: 'skilled', label: 'Skilled' },
  { value: 'semi-skilled', label: 'Semi-skilled' },
  { value: 'unskilled', label: 'Unskilled' },
]
const EMPTY = {
  project_id: '',
  work_site_id: '',
  activity_id: '',
  trade_id: '',
  skill_level: '',
  required_count: '1',
  needed_from: localDate(),
  duration_days: '7',
  priority: 'medium' as Priority,
  fulfillment_mode: 'undecided' as FulfillmentMode,
  justification: '',
}

/**
 * SITE-006: the shortages on the site manager's own sites (planned against deployed), and requests
 * for more workers of a trade. HR approves or rejects them.
 */
export default function ManpowerRequestsPage() {
  const toast = useToast()
  const canRequest = useCan('hrms:manpower_request')
  const [revision, setRevision] = useState(0)
  const coverage = useAsync(`hrms:site:coverage:${revision}`, () => loadCoverage())
  const scope = useAsync('hrms:site:scope', () => loadSiteScope())
  const trades = useAsync('hrms:site:trades', () => listTrades(), { enabled: canRequest })

  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY)
  const set = (key: keyof typeof EMPTY, value: string) => setForm((f) => ({ ...f, [key]: value }))
  const options = useAsync(
    `hrms:site:req-options:${form.project_id}`,
    () => loadPlanOptions(form.project_id),
    { enabled: open && !!form.project_id },
  )

  const assignments = scope.data?.assignments ?? []
  const projects = [...new Map(assignments.map((a) => [a.project_id, a.project_name])).entries()]
  // The server offers only the sites the manager is assigned to (every site for a project-wide one).
  const siteOptions = (options.data?.sites ?? []).map((s) => ({ value: s.id, label: s.name }))

  const submit = async () => {
    setBusy(true)
    setProblem(null)
    try {
      await createRequisition({
        project_id: form.project_id,
        work_site_id: form.work_site_id,
        activity_id: form.activity_id || null,
        trade_id: form.trade_id,
        skill_level: form.skill_level || null,
        required_count: Number(form.required_count),
        needed_from: form.needed_from,
        duration_days: Number(form.duration_days),
        priority: form.priority,
        fulfillment_mode: form.fulfillment_mode,
        justification: form.justification.trim(),
      })
      toast('Request sent to HR')
      setOpen(false)
      setRevision((n) => n + 1)
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Site operations"
        title="Manpower requests"
        subtitle="Workers planned for your sites against those deployed, and your requests for more."
        actions={
          canRequest && (
            <Button
              variant="primary"
              onClick={() => {
                const first = assignments[0]
                setForm({
                  ...EMPTY,
                  needed_from: localDate(),
                  project_id: first?.project_id ?? '',
                  work_site_id: first?.site_id ?? '',
                })
                setProblem(null)
                setOpen(true)
              }}
            >
              <Plus size={15} className="mr-1.5" />
              Request workers
            </Button>
          )
        }
      />

      <section className="flex flex-col gap-3">
        <Text as="h2" variant="heading">
          Shortages today
        </Text>
        {coverage.error !== undefined && coverage.error !== null ? (
          <Problem>{errorMessage(coverage.error)}</Problem>
        ) : coverage.data ? (
          <ManpowerCoverage
            trades={coverage.data.trades}
            emptyText="HR has not planned any headcount for your sites yet."
          />
        ) : (
          <TableShimmer
            label="Loading shortages"
            columns={[
              { id: 'trade', header: 'Trade', width: 150 },
              { id: 'planned', header: 'Planned', width: 100 },
              { id: 'deployed', header: 'Deployed', width: 100 },
              { id: 'gap', header: 'Shortage', width: 110, variant: 'pill' },
            ]}
            rows={4}
          />
        )}
      </section>

      <section className="flex flex-col gap-3">
        <Text as="h2" variant="heading">
          Requests
        </Text>
        <RequisitionQueue canDecide={false} canCancel={canRequest} revision={revision} />
      </section>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Request workers"
        subtitle="HR reviews the request and arranges employees or contractor labour."
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={
                busy ||
                !form.project_id ||
                !form.work_site_id ||
                !form.trade_id ||
                Number(form.required_count) < 1 ||
                Number(form.duration_days) < 1 ||
                form.justification.trim().length < 3
              }
              onClick={() => void submit()}
            >
              Send request
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Project" required>
            <OptionField
              aria-label="Request project"
              value={form.project_id}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  project_id: e.target.value,
                  work_site_id: '',
                  activity_id: '',
                }))
              }
              placeholder="Choose a project"
              options={projects.map(([id, name]) => ({ value: id, label: name }))}
            />
          </FormField>
          <FormField label="Site" required>
            <OptionField
              aria-label="Request site"
              value={form.work_site_id}
              onChange={(e) => set('work_site_id', e.target.value)}
              placeholder="Choose a site"
              options={siteOptions}
            />
          </FormField>
          <FormField label="Trade" required>
            <OptionField
              aria-label="Request trade"
              value={form.trade_id}
              onChange={(e) => set('trade_id', e.target.value)}
              placeholder="Choose a trade"
              options={(trades.data?.items ?? [])
                .filter((t) => t.status === 'active')
                .map((t) => ({ value: t.id, label: t.name }))}
            />
          </FormField>
          <FormField label="Skill level">
            <OptionField
              aria-label="Request skill level"
              value={form.skill_level}
              onChange={(e) => set('skill_level', e.target.value)}
              placeholder="Any skill level"
              options={SKILLS}
            />
          </FormField>
          <FormField label="Workers needed" required>
            <Input
              aria-label="Workers needed"
              type="number"
              min={1}
              value={form.required_count}
              onChange={(e) => set('required_count', e.target.value)}
            />
          </FormField>
          <FormField label="Activity">
            <OptionField
              aria-label="Request activity"
              value={form.activity_id}
              onChange={(e) => set('activity_id', e.target.value)}
              placeholder="No particular activity"
              options={(options.data?.activities ?? []).map((a) => ({
                value: a.id,
                label: `${a.code} · ${a.name}`,
              }))}
            />
          </FormField>
          <FormField label="Needed from" required>
            <Input
              aria-label="Needed from"
              type="date"
              min={localDate()}
              value={form.needed_from}
              onChange={(e) => set('needed_from', e.target.value)}
            />
          </FormField>
          <FormField label="For how many days" required>
            <Input
              aria-label="Duration in days"
              type="number"
              min={1}
              value={form.duration_days}
              onChange={(e) => set('duration_days', e.target.value)}
            />
          </FormField>
          <FormField label="Priority" required>
            <OptionField
              aria-label="Request priority"
              value={form.priority}
              onChange={(e) => set('priority', e.target.value)}
              options={Object.entries(PRIORITY_LABEL).map(([value, label]) => ({ value, label }))}
            />
          </FormField>
          <FormField label="Fill with" required>
            <OptionField
              aria-label="Fulfilment mode"
              value={form.fulfillment_mode}
              onChange={(e) => set('fulfillment_mode', e.target.value)}
              options={Object.entries(MODE_LABEL).map(([value, label]) => ({ value, label }))}
            />
          </FormField>
          <div className="sm:col-span-2">
            <FormField label="Why are they needed?" required>
              <Input
                aria-label="Justification"
                value={form.justification}
                onChange={(e) => set('justification', e.target.value)}
                maxLength={500}
              />
            </FormField>
          </div>
        </div>
        {problem && <Problem>{problem}</Problem>}
      </Modal>
    </div>
  )
}
