import { useState, type FormEvent } from 'react'
import { Download, Plus, Trash2 } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  FormField,
  Input,
  SearchField,
  Select,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import {
  addRow,
  loadAllRows,
  loadRegister,
  removeRow,
  replaceRow,
  type Row,
} from '@modules/admin/foundation/foundationApi'
import { labelOf } from '@modules/admin/foundation/registers'
import { InlineShimmer, TableShimmer } from '@shared/components/LoadingShimmer'
import {
  ACTIVITY_PATH,
  ACTIVITY_STATUS,
  DEPENDENCY_TYPES,
  activityLabel,
  daysBetween,
  text,
  wbsLabel,
  wbsRef,
  type Predecessor,
} from './constructionApi'

const PAGE = 10
const ALL = 'All statuses'
const TITLE = 'Activity baseline'

const TONES: Record<string, BadgeTone> = {
  planned: 'neutral',
  in_progress: 'info',
  complete: 'success',
  on_hold: 'warning',
}

const cell = (value: string): string => `"${value.replaceAll('"', '""')}"`

function download(name: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const predecessorsOf = (row: Row): Predecessor[] =>
  Array.isArray(row.predecessors) ? (row.predecessors as Predecessor[]) : []

/** "Site handover, Excavation", with the codes under it; an outside predecessor comes first. */
function predecessorText(row: Row, activities: readonly Row[]): { main: string; sub: string } {
  const linked = predecessorsOf(row).map((p) => {
    const found = activities.find((a) => a.id === p.activity_id)
    return { name: p.name ?? text(found, 'name'), code: p.code ?? text(found, 'code') }
  })
  const names = [text(row, 'external_predecessor'), ...linked.map((p) => p.name)].filter(Boolean)
  return {
    main: names.length ? names.join(', ') : '—',
    sub: linked
      .map((p) => p.code)
      .filter(Boolean)
      .join(', '),
  }
}

type ActivityRegisterProps = {
  projectId: string
  packages: readonly Row[]
  activities: readonly Row[]
  onChanged: () => void
}

/** The baseline activities: search, a status filter, paging, export, and the activity drawer. */
export default function ActivityRegister({
  projectId,
  packages,
  activities,
  onChanged,
}: ActivityRegisterProps) {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [version, setVersion] = useState(0)
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const query = { q: search.trim(), status }
  const loaded = useAsync(
    `register:${projectId}:${ACTIVITY_PATH}:${query.q}:${status}:${page}:${version}`,
    () => loadRegister(projectId, ACTIVITY_PATH, query, PAGE, page * PAGE),
  )
  const data = loaded.data
  const total = data?.total ?? 0
  const last = Math.max(0, Math.ceil(total / PAGE) - 1)
  const filtered = query.q !== '' || status !== ''

  const wbsOf = (row: Row): { main: string; sub: string } => {
    const found = packages.find((p) => p.id === row.wbs_package_id)
    return {
      main: wbsRef(text(row, 'wbs_code') || text(found, 'wbs_code')),
      sub: text(found, 'name'),
    }
  }
  const columns: { label: string; value: (row: Row) => { main: string; sub?: string } }[] = [
    { label: 'Activity / code', value: (r) => ({ main: text(r, 'name'), sub: text(r, 'code') }) },
    { label: 'WBS', value: wbsOf },
    { label: 'Predecessor', value: (r) => predecessorText(r, activities) },
    { label: 'Start', value: (r) => ({ main: day(r, 'planned_start') }) },
    { label: 'Finish', value: (r) => ({ main: day(r, 'planned_finish') }) },
    { label: 'Status', value: (r) => ({ main: labelOf(ACTIVITY_STATUS, text(r, 'status')) }) },
  ]

  const changed = () => {
    setVersion((v) => v + 1)
    onChanged()
  }

  const exportCsv = async () => {
    try {
      const rows = await loadAllRows(projectId, ACTIVITY_PATH, query)
      const head = columns.map((c) => cell(c.label)).join(',')
      const lines = rows.map((row) =>
        columns
          .map((c) => {
            const { main, sub } = c.value(row)
            return cell([main, sub].filter(Boolean).join(' — '))
          })
          .join(','),
      )
      download(`${TITLE}.csv`, [head, ...lines].join('\n'))
      toast('CSV exported')
    } catch (e) {
      toast(errorMessage(e))
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-subheading">{TITLE}</h3>
          <p className="text-caption text-foreground-muted">
            {data ? (
              `${total} ${total === 1 ? 'record' : 'records'}`
            ) : loaded.error === undefined ? (
              <InlineShimmer label="Loading record count" className="h-3 w-16" />
            ) : null}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => void exportCsv()}>
            <Download size={14} className="mr-1" /> Export CSV
          </Button>
          <Button size="sm" variant="primary" onClick={() => setEditing('new')}>
            <Plus size={14} className="mr-1" /> Add activity
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          className="max-w-[260px] flex-1"
          placeholder="Search records..."
          aria-label="Search activity baseline"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(0)
          }}
          onClear={() => {
            setSearch('')
            setPage(0)
          }}
        />
        <Select
          className="max-w-[180px]"
          aria-label="Filter by status"
          options={[ALL, ...ACTIVITY_STATUS.map(([, label]) => label)]}
          value={status ? labelOf(ACTIVITY_STATUS, status) : ALL}
          onChange={(e) => {
            setStatus(ACTIVITY_STATUS.find(([, label]) => label === e.target.value)?.[0] ?? '')
            setPage(0)
          }}
        />
        <Button
          size="sm"
          disabled={!filtered}
          onClick={() => {
            setSearch('')
            setStatus('')
            setPage(0)
          }}
        >
          Clear filters
        </Button>
      </div>

      {loaded.error !== undefined && !data ? (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
          Could not load the records. {errorMessage(loaded.error)}
        </p>
      ) : !data ? (
        <TableShimmer label="Loading activity baseline" columns={columns.length} />
      ) : total === 0 ? (
        <EmptyState
          title={filtered ? 'No records found' : 'No activities yet'}
          description={
            filtered ? 'Try clearing the filters.' : 'Use “Add activity” to add the first one.'
          }
        />
      ) : (
        <Card padded={false} className="overflow-hidden">
          <div className="thin-scroll overflow-x-auto">
            <table aria-label={TITLE} className="w-full min-w-[820px] text-left text-body">
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  {columns.map((c) => (
                    <th key={c.label} className="border-b border-line px-4 py-2 font-medium">
                      {c.label}
                    </th>
                  ))}
                  <th className="border-b border-line px-4 py-2 font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((row) => (
                  <tr key={row.id} className="border-b border-line">
                    {columns.map((c, i) => {
                      const { main, sub } = c.value(row)
                      return (
                        <td key={c.label} className="px-4 py-3">
                          {c.label === 'Status' ? (
                            <Badge tone={TONES[text(row, 'status')] ?? 'neutral'}>{main}</Badge>
                          ) : (
                            <>
                              <div className={i === 0 ? 'text-subheading' : undefined}>{main}</div>
                              {sub && (
                                <div className="text-caption text-foreground-muted">{sub}</div>
                              )}
                            </>
                          )}
                        </td>
                      )
                    })}
                    <td className="px-4 py-3">
                      <Button
                        size="sm"
                        aria-label={`View or edit activity ${text(row, 'code')}`.trim()}
                        onClick={() => setEditing(row)}
                      >
                        View / edit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-line px-4 py-2 text-caption text-foreground-muted">
            <span>
              Showing {page * PAGE + 1}–{Math.min((page + 1) * PAGE, total)} of {total}
            </span>
            <div className="flex gap-2">
              <Button size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <Button size="sm" disabled={page >= last} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      {editing !== null && (
        <ActivityDrawer
          projectId={projectId}
          packages={packages}
          activities={activities}
          row={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={changed}
        />
      )}
    </div>
  )
}

const day = (row: Row, key: string): string => (text(row, key) ? fmtDayYear(text(row, key)) : '—')

// --- The drawer -------------------------------------------------------------------------------

type Link = { activity_id: string; dependency_type: Predecessor['dependency_type']; lag: string }

type Values = {
  name: string
  wbs_package_id: string
  planned_start: string
  planned_finish: string
  duration_days: string
  responsible_person: string
  is_milestone: 'yes' | 'no'
  status: string
  external_predecessor: string
  sort_order: string
}

const YES_NO = ['Yes', 'No']
const WHOLE = /^-?\d+$/

function valuesOf(row: Row | null): Values {
  return {
    name: text(row ?? undefined, 'name'),
    wbs_package_id: text(row ?? undefined, 'wbs_package_id'),
    planned_start: text(row ?? undefined, 'planned_start'),
    planned_finish: text(row ?? undefined, 'planned_finish'),
    duration_days: text(row ?? undefined, 'duration_days'),
    responsible_person: text(row ?? undefined, 'responsible_person'),
    is_milestone: row?.is_milestone === true ? 'yes' : 'no',
    status: text(row ?? undefined, 'status') || 'planned',
    external_predecessor: text(row ?? undefined, 'external_predecessor'),
    sort_order: text(row ?? undefined, 'sort_order') || '0',
  }
}

function problemsOf(values: Values, links: readonly Link[]): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!values.name.trim()) errors.name = 'Enter activity.'
  if (!values.wbs_package_id) errors.wbs_package_id = 'Select WBS package.'
  if (!values.planned_start) errors.planned_start = 'Enter planned start.'
  if (!values.planned_finish) errors.planned_finish = 'Enter planned finish.'
  else if (values.planned_start && values.planned_finish < values.planned_start)
    errors.planned_finish = 'Finish cannot be before start.'
  const days = values.duration_days.trim()
  const expected = daysBetween(values.planned_start, values.planned_finish)
  if (!/^\d+$/.test(days) || Number(days) <= 0)
    errors.duration_days = 'Enter the duration in whole days.'
  else if (expected !== null && Number(days) !== expected)
    errors.duration_days = `The dates span ${expected} days (start and finish counted).`
  if (!/^\d+$/.test(values.sort_order.trim())) errors.sort_order = 'Enter a whole number.'
  links.forEach((link, i) => {
    if (!link.activity_id) errors[`link${i}`] = 'Select the predecessor activity.'
    else if (links.findIndex((l) => l.activity_id === link.activity_id) !== i)
      errors[`link${i}`] = 'This activity is already a predecessor.'
    else if (!WHOLE.test(link.lag.trim()) || Math.abs(Number(link.lag)) > 365)
      errors[`link${i}`] = 'Lag is a whole number of days, between -365 and 365.'
  })
  return errors
}

type ActivityDrawerProps = {
  projectId: string
  packages: readonly Row[]
  activities: readonly Row[]
  row: Row | null
  onClose: () => void
  onSaved: () => void
}

/** One activity, with its predecessors and how each one leads into it. */
function ActivityDrawer({
  projectId,
  packages,
  activities,
  row,
  onClose,
  onSaved,
}: ActivityDrawerProps) {
  const toast = useToast()
  const [values, setValues] = useState<Values>(() => valuesOf(row))
  const [links, setLinks] = useState<Link[]>(() =>
    (row ? predecessorsOf(row) : []).map((p) => ({
      activity_id: p.activity_id,
      dependency_type: p.dependency_type,
      lag: String(p.lag_days ?? 0),
    })),
  )
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [confirming, setConfirming] = useState(false)
  const errors = submitted ? problemsOf(values, links) : {}
  const adding = row === null
  const others = activities.filter((a) => a.id !== row?.id)
  const otherLabels = others.map(activityLabel)
  const packageLabels = packages.map(wbsLabel)

  const set = (key: keyof Values, value: string) => {
    setValues((v) => {
      const next = { ...v, [key]: value }
      // Keep the duration in step with the dates, as the server counts it.
      if (key === 'planned_start' || key === 'planned_finish') {
        const days = daysBetween(next.planned_start, next.planned_finish)
        if (days !== null) next.duration_days = String(days)
      }
      return next
    })
  }
  const setLink = (i: number, change: Partial<Link>) =>
    setLinks((all) => all.map((l, j) => (j === i ? { ...l, ...change } : l)))

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setProblem('')
    if (Object.keys(problemsOf(values, links)).length > 0) return
    setBusy(true)
    const blank = (s: string) => (s.trim() === '' ? null : s.trim())
    const body = {
      name: values.name.trim(),
      wbs_package_id: values.wbs_package_id,
      planned_start: values.planned_start,
      planned_finish: values.planned_finish,
      duration_days: Number(values.duration_days),
      responsible_person: blank(values.responsible_person),
      is_milestone: values.is_milestone === 'yes',
      external_predecessor: blank(values.external_predecessor),
      predecessors: links.map((l) => ({
        activity_id: l.activity_id,
        dependency_type: l.dependency_type,
        lag_days: Number(l.lag),
      })),
      sort_order: Number(values.sort_order),
      status: values.status,
    }
    try {
      if (row) await replaceRow(projectId, ACTIVITY_PATH, row.id, body)
      else await addRow(projectId, ACTIVITY_PATH, body)
      toast(adding ? 'Activity added' : 'Activity saved')
      onSaved()
      onClose()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!row) return
    setBusy(true)
    setProblem('')
    try {
      await removeRow(projectId, ACTIVITY_PATH, row.id)
      toast('Activity removed')
      onSaved()
      onClose()
    } catch (e) {
      setConfirming(false)
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const input = (key: keyof Values, label: string, type = 'text', required = false, max = 120) => (
    <FormField label={label} required={required} error={errors[key]}>
      <Input
        type={type}
        inputMode={key === 'duration_days' || key === 'sort_order' ? 'numeric' : undefined}
        maxLength={type === 'text' ? max : undefined}
        value={values[key]}
        onChange={(e) => set(key, e.target.value)}
      />
    </FormField>
  )

  return (
    <Drawer
      open
      title={adding ? 'Add activity' : 'Edit activity'}
      subtitle={adding ? undefined : text(row ?? undefined, 'code')}
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        <div className="flex w-full items-center gap-2">
          {!adding &&
            (confirming ? (
              <>
                <Button disabled={busy} onClick={() => void remove()}>
                  Yes, remove
                </Button>
                <Button disabled={busy} onClick={() => setConfirming(false)}>
                  Keep
                </Button>
              </>
            ) : (
              <Button disabled={busy} onClick={() => setConfirming(true)}>
                Remove
              </Button>
            ))}
          <span className="flex-1" />
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="activity-form" variant="primary" disabled={busy}>
            {busy ? 'Saving…' : adding ? 'Save activity' : 'Save changes'}
          </Button>
        </div>
      }
    >
      <form id="activity-form" noValidate onSubmit={save} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">{input('name', 'Activity', 'text', true, 150)}</div>
          <div className="sm:col-span-2">
            <FormField label="WBS package" required error={errors.wbs_package_id}>
              <Select
                options={packageLabels}
                placeholder="Select…"
                value={
                  packageLabels[packages.findIndex((p) => p.id === values.wbs_package_id)] ?? ''
                }
                onChange={(e) =>
                  set('wbs_package_id', packages[packageLabels.indexOf(e.target.value)]?.id ?? '')
                }
              />
            </FormField>
            {packages.length === 0 && (
              <p className="mt-1 text-caption text-foreground-muted">
                Add a work package first, on the Work breakdown structure tab.
              </p>
            )}
          </div>
          {input('planned_start', 'Planned start', 'date', true)}
          {input('planned_finish', 'Planned finish', 'date', true)}
          {input('duration_days', 'Duration (days)', 'text', true)}
          {input('responsible_person', 'Responsible person')}
          <FormField label="Milestone">
            <Select
              options={YES_NO}
              value={values.is_milestone === 'yes' ? 'Yes' : 'No'}
              onChange={(e) => set('is_milestone', e.target.value === 'Yes' ? 'yes' : 'no')}
            />
          </FormField>
          <FormField label="Status" required>
            <Select
              options={ACTIVITY_STATUS.map(([, l]) => l)}
              value={labelOf(ACTIVITY_STATUS, values.status)}
              onChange={(e) =>
                set(
                  'status',
                  ACTIVITY_STATUS.find(([, l]) => l === e.target.value)?.[0] ?? 'planned',
                )
              }
            />
          </FormField>
          {input('sort_order', 'Sort order', 'text', true)}
          {input('external_predecessor', 'Outside predecessor')}
        </div>

        <fieldset className="flex flex-col gap-2 rounded-control border border-line p-3">
          <legend className="px-1 text-label text-foreground-muted">Predecessors</legend>
          {links.length === 0 && (
            <p className="text-caption text-foreground-muted">
              No predecessor activities. Add the activities that must happen first.
            </p>
          )}
          {links.map((link, i) => (
            <div key={i} className="flex flex-col gap-1">
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <Select
                  aria-label={`Predecessor ${i + 1}`}
                  options={otherLabels}
                  placeholder="Select…"
                  value={otherLabels[others.findIndex((a) => a.id === link.activity_id)] ?? ''}
                  onChange={(e) =>
                    setLink(i, {
                      activity_id: others[otherLabels.indexOf(e.target.value)]?.id ?? '',
                    })
                  }
                />
                <Button
                  size="sm"
                  aria-label={`Remove predecessor ${i + 1}`}
                  onClick={() => setLinks((all) => all.filter((_, j) => j !== i))}
                >
                  <Trash2 size={14} />
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Select
                  aria-label={`Dependency type ${i + 1}`}
                  options={DEPENDENCY_TYPES.map(([, l]) => l)}
                  value={labelOf(DEPENDENCY_TYPES, link.dependency_type)}
                  onChange={(e) =>
                    setLink(i, {
                      dependency_type: (DEPENDENCY_TYPES.find(
                        ([, l]) => l === e.target.value,
                      )?.[0] ?? 'FS') as Link['dependency_type'],
                    })
                  }
                />
                <Input
                  aria-label={`Lag (days) ${i + 1}`}
                  inputMode="numeric"
                  value={link.lag}
                  onChange={(e) => setLink(i, { lag: e.target.value })}
                />
              </div>
              {errors[`link${i}`] && (
                <p className="text-caption text-danger">{errors[`link${i}`]}</p>
              )}
            </div>
          ))}
          <div>
            <Button
              size="sm"
              disabled={others.length === 0}
              onClick={() =>
                setLinks((all) => [...all, { activity_id: '', dependency_type: 'FS', lag: '0' }])
              }
            >
              <Plus size={14} className="mr-1" /> Add predecessor
            </Button>
          </div>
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
    </Drawer>
  )
}
