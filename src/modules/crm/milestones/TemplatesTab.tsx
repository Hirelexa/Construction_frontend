import { NamedSelect } from '@shared/planning'
import { useState } from 'react'
import { Layers, Play, Plus, Sparkles, Trash2 } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  FormField,
  Input,
  Modal,
  Select,
  useToast,
} from '@shared/components'
import {
  type MilestoneTriggerType,
  type MilestoneTemplate,
  type TemplateItemIn,
  TRIGGER_OPTIONS,
  addMissingMilestones,
  applyTemplate,
  createTemplate,
  deleteTemplate,
  seedDefaultTemplate,
  triggerLabel,
  type TowerRef,
} from './milestonesApi'

type Props = {
  projectId: string
  templates: MilestoneTemplate[]
  towers: TowerRef[]
  onRefresh: () => void
  onApplied?: (towerId: string) => void
}

const EMPTY_ITEM = (): TemplateItemIn => ({
  code: 'M01',
  name: '',
  trigger_type: 'tower_construction',
  default_percent: '10.00',
  due_in_days: 30,
  requires_evidence: true,
  slab_number: null,
})

export default function TemplatesTab({
  projectId,
  templates,
  towers,
  onRefresh,
  onApplied,
}: Props) {
  const canManage = useCan('inventory:manage')
  const toast = useToast()

  const [seedOpen, setSeedOpen] = useState(false)
  const [seedName, setSeedName] = useState('Standard 12-Stage Tower Schedule')
  const [seedSlabs, setSeedSlabs] = useState('18')
  const [seedCheckpoints, setSeedCheckpoints] = useState('4, 9, 14, 18')

  const [createOpen, setCreateOpen] = useState(false)
  const [tplName, setTplName] = useState('')
  const [tplDesc, setTplDesc] = useState('')
  const [tplSlabs, setTplSlabs] = useState('12')
  const [tplDefault, setTplDefault] = useState(false)
  const [items, setItems] = useState<TemplateItemIn[]>([EMPTY_ITEM()])

  const [applying, setApplying] = useState<MilestoneTemplate | null>(null)
  const [towerName, setTowerName] = useState(towers[0]?.name ?? '')
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [applyMode, setApplyMode] = useState<'add_missing' | 'first' | 'replace'>('add_missing')
  const [busy, setBusy] = useState(false)

  const handleSeed = async () => {
    const n = Number(seedSlabs)
    if (!seedName.trim() || !Number.isInteger(n) || n < 4 || n > 250) {
      return toast('Enter a valid slab count between 4 and 250.')
    }
    const checkpoints = seedCheckpoints
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((num) => Number.isInteger(num) && num >= 1 && num <= n)
    setBusy(true)
    try {
      await seedDefaultTemplate(projectId, {
        name: seedName.trim(),
        total_slabs: n,
        slab_checkpoints: checkpoints.length > 0 ? checkpoints : undefined,
        is_default: true,
      })
      toast('Standard milestone template seeded.')
      setSeedOpen(false)
      onRefresh()
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const handleCreate = async () => {
    const slabs = Number(tplSlabs)
    if (!tplName.trim() || items.some((i) => !i.code.trim() || !i.name.trim())) {
      return toast('Enter a template name and complete every stage code and title.')
    }
    setBusy(true)
    try {
      await createTemplate(projectId, {
        name: tplName.trim(),
        description: tplDesc.trim(),
        total_slabs: Number.isFinite(slabs) && slabs >= 0 ? slabs : 0,
        is_default: tplDefault,
        items: items.map((i) => ({
          ...i,
          code: i.code.trim().toUpperCase(),
          name: i.name.trim(),
        })),
      })
      toast('Custom milestone template created.')
      setCreateOpen(false)
      setTplName('')
      setTplDesc('')
      setItems([EMPTY_ITEM()])
      onRefresh()
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const handleApply = async () => {
    if (!applying) return
    const tower = towers.find((t) => t.name === towerName) ?? towers[0]
    if (!tower) return toast('Create a tower in Inventory first before applying a template.')
    setBusy(true)
    try {
      const target = { tower_id: tower.id, start_date: startDate || null }
      const res =
        applyMode === 'add_missing'
          ? await addMissingMilestones(projectId, applying.id, target)
          : await applyTemplate(projectId, applying.id, {
              ...target,
              ...(applyMode === 'replace' ? { replace_existing: true } : {}),
            })
      toast(
        `Applied to Tower ${tower.name}: ${res.tower_milestones_created} tower stages & ${res.unit_milestones_created} unit stages generated.`,
      )
      setApplying(null)
      onRefresh()
      onApplied?.(tower.id)
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (tpl: MilestoneTemplate) => {
    setBusy(true)
    try {
      await deleteTemplate(projectId, tpl.id)
      toast(`Deleted "${tpl.name}".`)
      onRefresh()
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body text-foreground-muted">
          Configure variable slab counts and 5 lifecycle triggers, then apply a schedule to any
          tower.
        </p>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            {templates.length > 0 && (
              <Button onClick={() => setSeedOpen(true)}>
                <Sparkles size={14} className="mr-2" /> Seed 12-stage schedule
              </Button>
            )}
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus size={14} className="mr-2" /> New template
            </Button>
          </div>
        )}
      </div>

      {templates.length === 0 ? (
        <EmptyState
          icon={<Layers size={28} aria-hidden="true" />}
          title="No milestone templates yet"
          description="Seed the 12-stage tower schedule with custom slab checkpoints or build your own."
          action={
            canManage ? (
              <Button variant="primary" onClick={() => setSeedOpen(true)}>
                Seed 12-stage schedule
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {templates.map((tpl) => (
            <Card key={tpl.id} className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-subheading text-foreground-ink">{tpl.name}</h3>
                    {tpl.is_default && <Badge tone="info">Default</Badge>}
                    <Badge tone="neutral">{tpl.total_slabs} slabs</Badge>
                  </div>
                  {tpl.description && (
                    <p className="mt-1 text-caption text-foreground-muted">{tpl.description}</p>
                  )}
                </div>
                {canManage && (
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() => {
                        setApplying(tpl)
                        setTowerName(towers[0]?.name ?? '')
                        setApplyMode('add_missing')
                      }}
                    >
                      <Play size={13} className="mr-1" /> Apply to tower
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      aria-label={`Delete ${tpl.name}`}
                      onClick={() => void handleDelete(tpl)}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-1 border-t border-line pt-2 text-caption">
                {tpl.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 py-0.5">
                    <span className="min-w-0 truncate text-foreground-ink">
                      <span className="font-mono text-foreground-muted">{item.code}</span>{' '}
                      {item.name}
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-foreground-muted">
                      <Badge tone="neutral">{triggerLabel(item.trigger_type)}</Badge>
                      <span className="tabular-nums">{item.default_percent}%</span>
                      <span className="tabular-nums">+{item.due_in_days}d</span>
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      {seedOpen && (
        <Modal
          open
          title="Seed standard 12-stage tower schedule"
          subtitle="Automatically creates booking, excavation, variable slab checkpoints, internal unit finishing & OC handover stages."
          onClose={() => setSeedOpen(false)}
          footer={
            <>
              <Button onClick={() => setSeedOpen(false)}>Cancel</Button>
              <Button variant="primary" disabled={busy} onClick={() => void handleSeed()}>
                Seed schedule
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <FormField label="Template name" required>
              <Input value={seedName} onChange={(e) => setSeedName(e.target.value)} />
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Total slabs in tower" required>
                <Input
                  type="number"
                  min={4}
                  max={250}
                  value={seedSlabs}
                  onChange={(e) => setSeedSlabs(e.target.value)}
                />
              </FormField>
              <FormField label="Slab checkpoint levels (comma-separated)">
                <Input
                  value={seedCheckpoints}
                  placeholder="4, 9, 14, 18"
                  onChange={(e) => setSeedCheckpoints(e.target.value)}
                />
              </FormField>
            </div>
          </div>
        </Modal>
      )}

      {createOpen && (
        <Modal
          open
          title="Create milestone template"
          subtitle="Define tower & unit stages with trigger types and slab numbers."
          onClose={() => setCreateOpen(false)}
          footer={
            <>
              <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button variant="primary" disabled={busy} onClick={() => void handleCreate()}>
                Save template
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Template name" required>
                <Input
                  value={tplName}
                  placeholder="High-Rise 20-Slab Schedule"
                  onChange={(e) => setTplName(e.target.value)}
                />
              </FormField>
              <FormField label="Total slabs">
                <Input
                  type="number"
                  min={0}
                  max={250}
                  value={tplSlabs}
                  onChange={(e) => setTplSlabs(e.target.value)}
                />
              </FormField>
            </div>
            <FormField label="Description">
              <Input
                value={tplDesc}
                placeholder="Tower + unit finishing stages"
                onChange={(e) => setTplDesc(e.target.value)}
              />
            </FormField>
            <Checkbox
              label="Set as default project template"
              checked={tplDefault}
              onChange={(e) => setTplDefault(e.target.checked)}
            />
            <div className="flex flex-col gap-2 border-t border-line pt-2">
              <div className="flex items-center justify-between">
                <span className="text-label font-medium text-foreground-ink">Stages</span>
                <Button
                  size="sm"
                  onClick={() =>
                    setItems((prev) => [
                      ...prev,
                      { ...EMPTY_ITEM(), code: `M${String(prev.length + 1).padStart(2, '0')}` },
                    ])
                  }
                >
                  <Plus size={12} className="mr-1" /> Add stage
                </Button>
              </div>
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="grid gap-2 rounded-card border border-line bg-canvas p-2 sm:grid-cols-12"
                >
                  <Input
                    aria-label={`Stage ${idx + 1} code`}
                    className="sm:col-span-2"
                    value={item.code}
                    placeholder="M01"
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, code: e.target.value } : row)),
                      )
                    }
                  />
                  <Input
                    aria-label={`Stage ${idx + 1} name`}
                    className="sm:col-span-4"
                    value={item.name}
                    placeholder="Stage name"
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row)),
                      )
                    }
                  />
                  <Select
                    aria-label={`Stage ${idx + 1} trigger`}
                    className="sm:col-span-3"
                    options={TRIGGER_OPTIONS.map((t) => t.id)}
                    value={item.trigger_type}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? { ...row, trigger_type: e.target.value as MilestoneTriggerType }
                            : row,
                        ),
                      )
                    }
                  />
                  <Input
                    aria-label={`Stage ${idx + 1} percent`}
                    className="sm:col-span-2"
                    value={item.default_percent}
                    placeholder="10.00"
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, default_percent: e.target.value } : row,
                        ),
                      )
                    }
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    className="sm:col-span-1"
                    disabled={items.length === 1}
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 size={13} />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}

      {applying && (
        <Modal
          open
          title={`Apply "${applying.name}"`}
          subtitle="Generates tower construction milestones and unit interior milestones with baseline due dates."
          onClose={() => setApplying(null)}
          footer={
            <>
              <Button onClick={() => setApplying(null)}>Cancel</Button>
              <Button variant="primary" disabled={busy} onClick={() => void handleApply()}>
                Apply schedule
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <p
              role="note"
              className="rounded-control bg-warning-soft px-3 py-2 text-caption text-warning"
            >
              Existing milestones are preserved by default. Replacing them deletes the tower and
              unit milestones that have not been approved. Approved milestones cannot be replaced.
            </p>
            <FormField label="Target tower" required>
              <Select
                options={towers.map((t) => t.name)}
                value={towerName || towers[0]?.name || ''}
                onChange={(e) => setTowerName(e.target.value)}
              />
            </FormField>
            <FormField label="Schedule start date">
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </FormField>
            <FormField label="If the tower already has stages">
              <NamedSelect
                options={[
                  { id: 'add_missing', label: 'Add only the missing stages (safe to repeat)' },
                  { id: 'first', label: 'Refuse: apply only to a tower with no stages' },
                  {
                    id: 'replace',
                    label:
                      'Replace unapproved stages (refused for approved or payment-linked ones)',
                  },
                ]}
                value={applyMode}
                onChange={(m) => setApplyMode(m as typeof applyMode)}
              />
            </FormField>
          </div>
        </Modal>
      )}
    </div>
  )
}
