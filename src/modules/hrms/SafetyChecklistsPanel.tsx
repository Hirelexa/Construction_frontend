import { useState, type FormEvent } from 'react'
import { ClipboardCheck, Plus, Trash2 } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  Modal,
  Segmented,
  Text,
  useToast,
} from '@shared/components'
import { addDays, fmtDayYear } from '@shared/utils/format'
import OptionField from './OptionField'
import { ListShimmer, PanelShimmer } from './TableShimmer'
import {
  loadChecklists,
  loadInspectableSites,
  loadSiteLocations,
  submitChecklist,
  type Checklist,
  type ChecklistItem,
  type ChecklistStatus,
  type InspectableSite,
} from './clearanceApi'
import { localDate } from './portals/site/today'

const STANDARD_ITEMS = [
  'Edge protection and guardrails in place',
  'Scaffolding tagged and inspected',
  'Floor openings and shafts covered',
  'Housekeeping: walkways and stairs clear',
  'Temporary electrics and DBs safe',
  'Workers wearing the PPE the task needs',
  'Fire extinguishers accessible',
]

type Row = { item: string; status: 'pass' | 'fail'; owner: string; corrective_action: string }

const blank = (item = ''): Row => ({ item, status: 'pass', owner: '', corrective_action: '' })

/**
 * Daily zone safety checklists (SITE-011). A site manager walks a tower or zone, marks each item
 * pass or fail, and names who will fix each failure. Any failure makes the checklist "action
 * required". HR sees every project; a site manager sees their own sites.
 */
export default function SafetyChecklistsPanel({
  canSubmit,
  siteManager,
  projectId = '',
}: {
  canSubmit: boolean
  siteManager: boolean
  projectId?: string
}) {
  const toast = useToast()
  const [status, setStatus] = useState<ChecklistStatus | ''>('')
  const [from, setFrom] = useState(() => addDays(localDate(), -30))
  const [to, setTo] = useState(localDate)
  const [revision, setRevision] = useState(0)
  const [creating, setCreating] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const list = useAsync(
    `hrms:safety:checklists:${projectId}:${status}:${from}:${to}:${revision}`,
    () =>
      loadChecklists({
        project_id: projectId,
        overall_status: status,
        date_from: from,
        date_to: to,
      }),
  )
  const actionRequired =
    list.data?.items.filter((c) => c.overall_status === 'action_required').length ?? 0

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <Segmented<ChecklistStatus | ''>
            label="Checklist result"
            options={[
              { id: '', label: 'All' },
              { id: 'action_required', label: 'Action required' },
              { id: 'pass', label: 'Passed' },
            ]}
            value={status}
            onChange={setStatus}
          />
          <label className="text-caption text-foreground-muted">
            From
            <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="text-caption text-foreground-muted">
            To
            <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        {canSubmit && (
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus size={15} className="mr-1.5" />
            New checklist
          </Button>
        )}
      </div>

      {list.error !== undefined ? (
        <p
          role="alert"
          className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
        >
          {errorMessage(list.error)}
        </p>
      ) : !list.data ? (
        <ListShimmer label="Loading safety checklists" rows={4} />
      ) : list.data.items.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck size={28} />}
          title="No checklists in this period"
          description="Inspect a tower or zone and log any failures with the person who will fix them."
        />
      ) : (
        <>
          <Text variant="caption" tone="muted">
            {list.data.total} checklists · {actionRequired} need action
          </Text>
          <Card padded={false}>
            <ul className="divide-y divide-line">
              {list.data.items.map((c) => (
                <ChecklistRow
                  key={c.id}
                  checklist={c}
                  expanded={open === c.id}
                  onToggle={() => setOpen(open === c.id ? null : c.id)}
                />
              ))}
            </ul>
          </Card>
        </>
      )}

      {creating && (
        <ChecklistForm
          siteManager={siteManager}
          onClose={() => setCreating(false)}
          onSaved={(saved) => {
            setCreating(false)
            setRevision((n) => n + 1)
            toast(
              saved.overall_status === 'pass'
                ? 'Checklist saved. Everything passed.'
                : `Checklist saved. ${saved.failed_items} item(s) need action.`,
            )
          }}
        />
      )}
    </div>
  )
}

function ChecklistRow({
  checklist: c,
  expanded,
  onToggle,
}: {
  checklist: Checklist
  expanded: boolean
  onToggle: () => void
}) {
  return (
    <li className="px-4 py-3">
      <button
        type="button"
        className="flex w-full flex-wrap items-center justify-between gap-3 text-left"
        aria-expanded={expanded}
        onClick={onToggle}
      >
        <div className="min-w-0">
          <div className="font-medium">{c.checklist_title}</div>
          <Text variant="caption" tone="muted">
            {fmtDayYear(c.check_date)} · {c.project_name} · {c.work_site_name}
            {c.location_label ? ` · ${c.location_label}` : ''}
            {c.submitted_by_name ? ` · by ${c.submitted_by_name}` : ''}
          </Text>
        </div>
        <Badge tone={c.overall_status === 'pass' ? 'success' : 'danger'}>
          {c.overall_status === 'pass' ? 'Passed' : `${c.failed_items} to fix`}
        </Badge>
      </button>
      {expanded && (
        <ul className="mt-2 flex flex-col gap-1.5">
          {c.items.map((item, index) => (
            <li key={index} className="rounded-control bg-canvas px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span>{item.item}</span>
                <Badge tone={item.status === 'pass' ? 'success' : 'danger'}>{item.status}</Badge>
              </div>
              {item.status === 'fail' && (
                <Text variant="caption" tone="muted">
                  Owner: {item.owner} · Action: {item.corrective_action}
                </Text>
              )}
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

function ChecklistForm({
  siteManager,
  onClose,
  onSaved,
}: {
  siteManager: boolean
  onClose: () => void
  onSaved: (saved: Checklist) => void
}) {
  const today = localDate()
  const sites = useAsync(`hrms:safety:inspectable:${siteManager}`, () =>
    loadInspectableSites(siteManager),
  )
  const [siteId, setSiteId] = useState('')
  const site: InspectableSite | undefined =
    sites.data?.find((s) => s.id === siteId) ?? sites.data?.[0]
  const locations = useAsync(
    `hrms:safety:locations:${site?.id ?? ''}`,
    () => (site ? loadSiteLocations(site, siteManager) : Promise.resolve([])),
    { enabled: site !== undefined },
  )
  const [locationId, setLocationId] = useState('')
  const [date, setDate] = useState(today)
  const [title, setTitle] = useState('Daily safety walk')
  const [rows, setRows] = useState<Row[]>(() => STANDARD_ITEMS.map((item) => blank(item)))
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const change = (index: number, patch: Partial<Row>) =>
    setRows((list) => list.map((row, i) => (i === index ? { ...row, ...patch } : row)))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!site) return
    setBusy(true)
    setProblem(null)
    try {
      const items: ChecklistItem[] = rows
        .filter((r) => r.item.trim())
        .map((r) => ({
          item: r.item.trim(),
          status: r.status,
          owner: r.status === 'fail' ? r.owner.trim() : null,
          corrective_action: r.status === 'fail' ? r.corrective_action.trim() : null,
        }))
      onSaved(
        await submitChecklist({
          project_id: site.project_id,
          work_site_id: site.id,
          location_id: locationId || null,
          check_date: date,
          checklist_title: title.trim(),
          items,
        }),
      )
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title="New zone safety checklist"
      subtitle="Mark each item. A failed item needs an owner and a corrective action."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="checklist-form" disabled={busy || !site}>
            Submit checklist
          </Button>
        </>
      }
    >
      {sites.error !== undefined ? (
        <p
          role="alert"
          className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
        >
          {errorMessage(sites.error)}
        </p>
      ) : !sites.data ? (
        <PanelShimmer label="Loading your sites" lines={4} bordered={false} />
      ) : sites.data.length === 0 ? (
        <EmptyState
          title="No sites to inspect"
          description={
            siteManager
              ? 'Ask HR to assign you to a project with a work site.'
              : 'Add a work site under Attendance first.'
          }
        />
      ) : (
        <form id="checklist-form" className="flex flex-col gap-4" onSubmit={(e) => void submit(e)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Site" required>
              <OptionField
                value={site?.id ?? ''}
                onChange={(e) => {
                  setSiteId(e.target.value)
                  setLocationId('')
                }}
                options={sites.data.map((s) => ({
                  value: s.id,
                  label: `${s.project_name} · ${s.name}`,
                }))}
                required
              />
            </FormField>
            <FormField label="Tower / floor / zone">
              <OptionField
                value={locationId}
                placeholder="Whole site"
                onChange={(e) => setLocationId(e.target.value)}
                options={(locations.data ?? []).map((l) => ({ value: l.id, label: l.label }))}
              />
            </FormField>
            <FormField label="Date" required>
              <Input
                type="date"
                value={date}
                max={today}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Title" required>
              <Input
                value={title}
                maxLength={150}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </FormField>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-label font-medium text-foreground-body">
              Check items
            </legend>
            {rows.map((row, index) => (
              <div key={index} className="rounded-control border border-line px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    aria-label={`Item ${index + 1}`}
                    value={row.item}
                    maxLength={150}
                    onChange={(e) => change(index, { item: e.target.value })}
                    className="min-w-[200px] flex-1"
                  />
                  <Segmented<'pass' | 'fail'>
                    label={`Result for item ${index + 1}`}
                    options={[
                      { id: 'pass', label: 'Pass' },
                      { id: 'fail', label: 'Fail' },
                    ]}
                    value={row.status}
                    onChange={(value) => change(index, { status: value })}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove item ${index + 1}`}
                    disabled={rows.length === 1}
                    onClick={() => setRows((list) => list.filter((_, i) => i !== index))}
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
                {row.status === 'fail' && (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <Input
                      aria-label={`Owner for item ${index + 1}`}
                      placeholder="Who will fix it?"
                      value={row.owner}
                      maxLength={120}
                      onChange={(e) => change(index, { owner: e.target.value })}
                      required
                    />
                    <Input
                      aria-label={`Corrective action for item ${index + 1}`}
                      placeholder="What will be done, and by when?"
                      value={row.corrective_action}
                      maxLength={500}
                      onChange={(e) => change(index, { corrective_action: e.target.value })}
                      required
                    />
                  </div>
                )}
              </div>
            ))}
            <Button type="button" size="sm" onClick={() => setRows((list) => [...list, blank()])}>
              <Plus size={14} className="mr-1" />
              Add item
            </Button>
          </fieldset>
          {problem && (
            <p
              role="alert"
              className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
            >
              {problem}
            </p>
          )}
        </form>
      )}
    </Modal>
  )
}
