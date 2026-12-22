import { useState, type FormEvent } from 'react'
import { CheckCircle2, Download, Plus, XCircle } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
  Button,
  Drawer,
  FormField,
  Input,
  MultiSelect,
  SearchField,
  Select,
  Textarea,
  useToast,
  type BadgeTone,
} from '@shared/components'
import {
  BATCH_STATUS,
  addBatch,
  labelOf,
  loadBatches,
  removeBatch,
  replaceBatch,
  validateBatch,
  type Batch,
  type BatchInput,
  type Tower,
} from './inventoryApi'
import { PAGE, csvCell, downloadCsv, validationText } from './inventoryLogic'
import PagedTable, { TwoLines, type Col } from './PagedTable'
import { InlineShimmer } from '@shared/components/LoadingShimmer'

const TONE: Record<string, BadgeTone> = {
  approved: 'success',
  under_review: 'warning',
  draft: 'neutral',
  superseded: 'neutral',
}

const COLUMNS: readonly Col<Batch>[] = [
  {
    label: 'Generation batch',
    render: (b) => <TwoLines strong main={b.scope_label} sub={b.code} />,
  },
  { label: 'Source baseline', render: (b) => b.source_baseline },
  { label: 'Units', render: (b) => String(b.unit_count) },
  {
    label: 'Validation',
    render: (b) => (
      <Badge tone={!b.validated_at ? 'neutral' : b.pending_checks === 0 ? 'success' : 'warning'}>
        {validationText(b)}
      </Badge>
    ),
  },
  {
    label: 'Status',
    render: (b) => (
      <Badge tone={TONE[b.status] ?? 'neutral'}>{labelOf(BATCH_STATUS, b.status)}</Badge>
    ),
  },
]

type BatchRegisterProps = { projectId: string; towers: readonly Tower[]; onChanged: () => void }

/** How the inventory was generated, from which baseline, and whether it passed validation. */
export default function BatchRegister({ projectId, towers, onChanged }: BatchRegisterProps) {
  const toast = useToast()
  const [text, setText] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [version, setVersion] = useState(0)
  const [editing, setEditing] = useState<Batch | 'new' | null>(null)
  const q = text.trim()
  const loaded = useAsync(
    `planning-inventory-batches:${projectId}:${q}:${status}:${page}:${version}`,
    () => loadBatches(projectId, q, status, PAGE, page * PAGE),
  )
  const total = loaded.data?.total ?? 0
  const filtered = q !== '' || status !== ''
  const changed = () => {
    setVersion((v) => v + 1)
    onChanged()
  }

  const exportCsv = async () => {
    try {
      const rows: Batch[] = []
      for (let offset = 0; ; offset += 100) {
        const next = await loadBatches(projectId, q, status, 100, offset)
        rows.push(...next.items)
        if (rows.length >= next.total || next.items.length === 0) break
      }
      const head = ['Generation batch', 'Source baseline', 'Units', 'Validation', 'Status']
      const lines = rows.map((b) =>
        [
          `${b.scope_label} — ${b.code}`,
          b.source_baseline,
          String(b.unit_count),
          validationText(b),
          labelOf(BATCH_STATUS, b.status),
        ]
          .map(csvCell)
          .join(','),
      )
      downloadCsv('Generation & validation.csv', [head.map(csvCell).join(','), ...lines].join('\n'))
      toast('CSV exported')
    } catch (e) {
      toast(errorMessage(e))
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-subheading">Generation &amp; validation</h3>
          <p className="text-caption text-foreground-muted">
            {loaded.data ? (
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
            <Plus size={14} className="mr-1" /> New batch
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          className="max-w-[260px] flex-1"
          placeholder="Search records..."
          aria-label="Search generation batches"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setPage(0)
          }}
          onClear={() => {
            setText('')
            setPage(0)
          }}
        />
        <Select
          className="max-w-[180px]"
          aria-label="Filter by status"
          options={['All statuses', ...BATCH_STATUS.map(([, l]) => l)]}
          value={status ? labelOf(BATCH_STATUS, status) : 'All statuses'}
          onChange={(e) => {
            setStatus(BATCH_STATUS.find(([, l]) => l === e.target.value)?.[0] ?? '')
            setPage(0)
          }}
        />
        <Button
          size="sm"
          disabled={!filtered}
          onClick={() => {
            setText('')
            setStatus('')
            setPage(0)
          }}
        >
          Clear filters
        </Button>
      </div>

      <PagedTable
        title="Generation & validation"
        columns={COLUMNS}
        data={loaded.data}
        error={loaded.error}
        page={page}
        onPage={setPage}
        filtered={filtered}
        emptyTitle="No generation batches yet"
        emptyHint="Use “New batch” to record how the inventory was generated."
        openLabel={(b) => `View or edit batch ${b.code}`}
        onOpen={setEditing}
      />

      {editing !== null && (
        <BatchDrawer
          projectId={projectId}
          towers={towers}
          batch={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={changed}
        />
      )}
    </div>
  )
}

type Draft = {
  scope_label: string
  tower_ids: string[]
  floor_from: string
  floor_to: string
  source_baseline: string
  configuration_version: string
  baseline_version: string
  validation_notes: string
  status: string
}

const draftOf = (b: Batch | null): Draft => ({
  scope_label: b?.scope_label ?? '',
  tower_ids: b?.tower_ids ?? [],
  floor_from: b?.floor_from == null ? '' : String(b.floor_from),
  floor_to: b?.floor_to == null ? '' : String(b.floor_to),
  source_baseline: b?.source_baseline ?? '',
  configuration_version: b?.configuration_version ?? '',
  baseline_version: b?.baseline_version ?? 'V1.0',
  validation_notes: b?.validation_notes ?? '',
  status: b?.status ?? 'draft',
})

const FLOOR = /^\d{1,3}$/

function problems(d: Draft): Partial<Record<keyof Draft, string>> {
  const e: Partial<Record<keyof Draft, string>> = {}
  if (!d.scope_label.trim()) e.scope_label = 'Enter the tower / floor scope.'
  if (!d.source_baseline.trim()) e.source_baseline = 'Enter the source baseline.'
  if (!d.baseline_version.trim()) e.baseline_version = 'Enter the inventory baseline.'
  for (const key of ['floor_from', 'floor_to'] as const) {
    const t = d[key].trim()
    if (t && (!FLOOR.test(t) || Number(t) < 1 || Number(t) > 200))
      e[key] = 'Enter a floor from 1 to 200.'
  }
  if (!e.floor_from && !e.floor_to && d.floor_from && d.floor_to)
    if (Number(d.floor_from) > Number(d.floor_to)) e.floor_to = 'Must be the same or above From.'
  return e
}

const bodyOf = (d: Draft): BatchInput => ({
  scope_label: d.scope_label.trim(),
  tower_ids: d.tower_ids,
  floor_from: d.floor_from.trim() ? Number(d.floor_from) : null,
  floor_to: d.floor_to.trim() ? Number(d.floor_to) : null,
  source_baseline: d.source_baseline.trim(),
  configuration_version: d.configuration_version.trim() || null,
  baseline_version: d.baseline_version.trim(),
  validation_notes: d.validation_notes.trim() || null,
  status: d.status,
})

function BatchDrawer({
  projectId,
  towers,
  batch,
  onClose,
  onSaved,
}: {
  projectId: string
  towers: readonly Tower[]
  batch: Batch | null
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [current, setCurrent] = useState(batch)
  const [draft, setDraft] = useState<Draft>(() => draftOf(batch))
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [confirming, setConfirming] = useState(false)
  const errors = submitted ? problems(draft) : {}
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }))
  const towerName = (id: string) => towers.find((t) => t.id === id)?.name ?? id

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setProblem('')
    if (Object.keys(problems(draft)).length > 0) return
    setBusy(true)
    try {
      if (current) await replaceBatch(projectId, current.id, bodyOf(draft))
      else await addBatch(projectId, bodyOf(draft))
      toast(current ? 'Batch saved' : 'Batch added')
      onSaved()
      onClose()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const validate = async () => {
    if (!current) return
    setBusy(true)
    setProblem('')
    try {
      const result = await validateBatch(projectId, current.id)
      setCurrent(result)
      toast(validationText(result))
      onSaved()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!current) return
    setBusy(true)
    setProblem('')
    try {
      await removeBatch(projectId, current.id)
      toast('Batch removed')
      onSaved()
      onClose()
    } catch (e) {
      setConfirming(false)
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      open
      title={current ? 'Edit batch' : 'New batch'}
      subtitle={current?.code}
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        <div className="flex w-full items-center gap-2">
          {current &&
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
          <Button type="submit" form="batch-form" variant="primary" disabled={busy}>
            {busy ? 'Saving…' : current ? 'Save changes' : 'Save batch'}
          </Button>
        </div>
      }
    >
      <form id="batch-form" noValidate onSubmit={save} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FormField label="Tower / floor scope" required error={errors.scope_label}>
              <Input
                maxLength={120}
                value={draft.scope_label}
                onChange={(e) => set('scope_label', e.target.value)}
              />
            </FormField>
            <p className="mt-1 text-caption text-foreground-muted">For example: Towers A &amp; B</p>
          </div>
          <div className="sm:col-span-2">
            <fieldset>
              <legend className="mb-[6px] text-label font-medium text-foreground-body">
                Towers
              </legend>
              <MultiSelect
                options={towers.map((t) => t.name)}
                value={draft.tower_ids.map(towerName)}
                onChange={(names) =>
                  set(
                    'tower_ids',
                    towers.filter((t) => names.includes(t.name)).map((t) => t.id),
                  )
                }
                searchPlaceholder="Search towers"
              />
            </fieldset>
            <p className="mt-1 text-caption text-foreground-muted">
              None chosen means every tower.
            </p>
          </div>
          <FormField label="From floor" error={errors.floor_from}>
            <Input
              inputMode="numeric"
              value={draft.floor_from}
              onChange={(e) => set('floor_from', e.target.value)}
            />
          </FormField>
          <FormField label="To floor" error={errors.floor_to}>
            <Input
              inputMode="numeric"
              value={draft.floor_to}
              onChange={(e) => set('floor_to', e.target.value)}
            />
          </FormField>
          <FormField label="Source baseline" required error={errors.source_baseline}>
            <Input
              maxLength={80}
              value={draft.source_baseline}
              onChange={(e) => set('source_baseline', e.target.value)}
            />
          </FormField>
          <FormField label="Configuration master version">
            <Input
              maxLength={40}
              value={draft.configuration_version}
              onChange={(e) => set('configuration_version', e.target.value)}
            />
          </FormField>
          <FormField label="Inventory baseline" required error={errors.baseline_version}>
            <Input
              maxLength={20}
              value={draft.baseline_version}
              onChange={(e) => set('baseline_version', e.target.value)}
            />
          </FormField>
          <FormField label="Status">
            <Select
              options={BATCH_STATUS.map(([, l]) => l)}
              value={labelOf(BATCH_STATUS, draft.status)}
              onChange={(e) =>
                set('status', BATCH_STATUS.find(([, l]) => l === e.target.value)?.[0] ?? 'draft')
              }
            />
          </FormField>
          <div className="sm:col-span-2">
            <FormField label="Validation notes">
              <Textarea
                rows={3}
                maxLength={4000}
                value={draft.validation_notes}
                onChange={(e) => set('validation_notes', e.target.value)}
              />
            </FormField>
          </div>
        </div>

        {current && (
          <section
            aria-label="Validation"
            className="flex flex-col gap-2 rounded-control border border-line p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-subheading">Validation</div>
                <div className="text-caption text-foreground-muted">
                  {validationText(current)} · {current.unit_count} units in scope
                </div>
              </div>
              <Button size="sm" disabled={busy} onClick={() => void validate()}>
                Run validation
              </Button>
            </div>
            {current.validation_result.length > 0 && (
              <ul className="flex flex-col gap-1">
                {current.validation_result.map((c) => (
                  <li key={c.check} className="flex gap-2 text-caption text-foreground-body">
                    {c.passed ? (
                      <CheckCircle2
                        size={14}
                        className="mt-[2px] shrink-0 text-success"
                        aria-label="Passed"
                      />
                    ) : (
                      <XCircle
                        size={14}
                        className="mt-[2px] shrink-0 text-warning"
                        aria-label="Pending"
                      />
                    )}
                    <span>{c.detail}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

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
