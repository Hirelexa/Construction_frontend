import { useState, type FormEvent } from 'react'
import { errorMessage } from '@shared/api/client'
import type { Async } from '@shared/api/useAsync'
import {
  Button,
  Checkbox,
  Drawer,
  FormField,
  Input,
  Select,
  Textarea,
  useToast,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { labelOf, number, toneOf, type Option } from '@modules/admin/foundation/registers'
import ClientTable, { type TableColumn } from './ClientTable'
import {
  addConfig,
  componentInput,
  configInput,
  rateText,
  removeConfig,
  replaceConfig,
  type Component,
  type ComponentInput,
  type PriceConfig,
} from './commercialApi'

const RULE_STATUS: readonly Option[] = [
  ['approved', 'Approved'],
  ['under_review', 'Under review'],
  ['draft', 'Draft'],
]
/** The pricing types the drawer offers; `floor_slab` and `facing` are kept when already saved. */
const PRICING: readonly Option[] = [
  ['flat', 'Fixed'],
  ['per_sqft', 'Per sq ft'],
  ['percent', 'Percentage'],
]
const ALL_PRICING: readonly Option[] = [
  ...PRICING,
  ['floor_slab', 'Floor slab'],
  ['facing', 'Facing'],
]
const TAX: readonly Option[] = [
  ['taxable', 'Taxable'],
  ['exempt', 'Exempt'],
  ['under_assessment', 'Under assessment'],
]

/** One line of the table: a configuration's base price, or one of its charges. */
type RuleRow = { key: string; config: PriceConfig; component: Component | null }

const comCode = (n: number): string => `COM-${String(n).padStart(2, '0')}`
const day = (iso: string | null): string => (iso ? fmtDayYear(iso) : '—')

/** The configurations in force first, newest version first. */
const ordered = (configs: readonly PriceConfig[]): PriceConfig[] =>
  [...configs].sort((a, b) => Number(b.is_active) - Number(a.is_active) || b.version - a.version)

type Editing =
  | { kind: 'charge'; config: PriceConfig | null; component: Component | null }
  | { kind: 'base'; config: PriceConfig | null }

type CommercialRulesTabProps = {
  projectId: string
  configs: Async<PriceConfig[]>
  /** Tower names by id, for the base price's "Applies to". */
  towers: ReadonlyMap<string, string>
  onChanged: () => void
}

/** The base sale price and the charges on top of it, from the project's price configurations. */
export default function CommercialRulesTab({
  projectId,
  configs,
  towers,
  onChanged,
}: CommercialRulesTabProps) {
  const [editing, setEditing] = useState<Editing | null>(null)
  const list = configs.data ? ordered(configs.data) : undefined
  const rows: RuleRow[] | undefined = list?.flatMap((config) => [
    { key: config.id, config, component: null },
    ...config.components.map((component) => ({
      key: `${config.id}:${component.id}`,
      config,
      component,
    })),
  ])
  const current = list?.[0] ?? null

  const columns: readonly TableColumn<RuleRow>[] = [
    {
      label: 'Commercial rule',
      text: (r) => r.component?.label ?? 'Base sale price',
      sub: (r) =>
        r.component
          ? comCode(r.component.number ?? r.component.sort_order + 1)
          : `${comCode(0)} • Version ${r.config.version}`,
    },
    {
      label: 'Applies to',
      text: (r) =>
        r.component
          ? r.component.applies_to || 'All units'
          : r.config.tower_id
            ? (towers.get(r.config.tower_id) ?? 'One tower')
            : 'All developer units',
    },
    {
      label: 'Rate / value',
      text: (r) =>
        r.component
          ? rateText(r.component.calc_type, r.component.rate_or_amount)
          : rateText('per_sqft', r.config.base_rate_per_sqft),
      sub: (r) =>
        r.component
          ? labelOf(ALL_PRICING, r.component.calc_type)
          : `GST ${number(r.config.gst_percent)}%`,
    },
    {
      label: 'Effective from',
      text: (r) => day(r.component?.effective_from ?? r.config.effective_from),
    },
    {
      label: 'Status',
      text: (r) =>
        r.component
          ? labelOf(RULE_STATUS, r.component.status)
          : r.config.is_active
            ? 'Active'
            : 'Inactive',
      tone: (r) =>
        r.component ? toneOf(r.component.status) : r.config.is_active ? 'success' : 'neutral',
    },
  ]

  return (
    <>
      <ClientTable
        title="Commercial configuration"
        add="Add charge"
        onAdd={() => setEditing({ kind: 'charge', config: current, component: null })}
        extra={
          current === null &&
          list && (
            <Button size="sm" onClick={() => setEditing({ kind: 'base', config: null })}>
              Set base price
            </Button>
          )
        }
        rows={rows}
        error={configs.error}
        keyOf={(r) => r.key}
        columns={columns}
        statuses={RULE_STATUS}
        statusOf={(r) => r.component?.status ?? (r.config.is_active ? 'approved' : 'draft')}
        actions={(r) => (
          <Button
            size="sm"
            aria-label={`View or edit ${r.component?.label ?? 'base sale price'}`}
            onClick={() =>
              setEditing(
                r.component
                  ? { kind: 'charge', config: r.config, component: r.component }
                  : { kind: 'base', config: r.config },
              )
            }
          >
            View / edit
          </Button>
        )}
      />
      {editing?.kind === 'charge' && (
        <ChargeDrawer
          projectId={projectId}
          config={editing.config}
          component={editing.component}
          onClose={() => setEditing(null)}
          onSaved={onChanged}
        />
      )}
      {editing?.kind === 'base' && (
        <BaseDrawer
          projectId={projectId}
          config={editing.config}
          towers={towers}
          onClose={() => setEditing(null)}
          onSaved={onChanged}
        />
      )}
    </>
  )
}

// --- The drawers --------------------------------------------------------------------------

const AMOUNT = /^\d+(\.\d{1,2})?$/
const today = (): string => new Date().toISOString().slice(0, 10)

/** A short code for a new charge, from its name: "Preferred location charge" → "PREFERRED_LOCATION_CHARGE". */
function codeFor(label: string, taken: readonly string[]): string {
  const base =
    label
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 36) || 'CHARGE'
  let code = base
  for (let n = 2; taken.includes(code); n += 1) code = `${base}_${n}`
  return code
}

type ChargeValues = {
  label: string
  applies_to: string
  calc_type: string
  rate_or_amount: string
  effective_from: string
  status: string
  tax_applicability: string
  approval_reference: string
  remarks: string
}

function chargeValues(component: Component | null): ChargeValues {
  return {
    label: component?.label ?? '',
    applies_to: component?.applies_to ?? '',
    calc_type: component?.calc_type ?? 'flat',
    rate_or_amount: component ? String(Number(component.rate_or_amount)) : '',
    effective_from: component?.effective_from ?? '',
    status: component?.status ?? 'draft',
    tax_applicability: component?.tax_applicability ?? '',
    approval_reference: component?.approval_reference ?? '',
    remarks: component?.remarks ?? '',
  }
}

type ChargeDrawerProps = {
  projectId: string
  /** The configuration the charge belongs to; null makes one (base price 0) with it. */
  config: PriceConfig | null
  component: Component | null
  onClose: () => void
  onSaved: () => void
}

/** A charge on top of the base price. The configuration is saved whole, as the server expects. */
function ChargeDrawer({ projectId, config, component, onClose, onSaved }: ChargeDrawerProps) {
  const toast = useToast()
  const [values, setValues] = useState(() => chargeValues(component))
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [confirming, setConfirming] = useState(false)
  const adding = component === null
  const set = (key: keyof ChargeValues, value: string) => setValues((v) => ({ ...v, [key]: value }))
  const pricing = PRICING.some(([v]) => v === values.calc_type) ? PRICING : ALL_PRICING

  const errors: Partial<Record<keyof ChargeValues, string>> = {}
  if (submitted) {
    if (!values.label.trim()) errors.label = 'Enter commercial rule.'
    if (!values.rate_or_amount.trim()) errors.rate_or_amount = 'Enter rate / value.'
    else if (!AMOUNT.test(values.rate_or_amount.trim()))
      errors.rate_or_amount = 'Enter a number, with up to two decimals.'
    else if (values.calc_type === 'percent' && Number(values.rate_or_amount) > 100)
      errors.rate_or_amount = 'A percentage cannot be more than 100.'
  }

  const write = async (components: ComponentInput[]) => {
    if (config) {
      await replaceConfig(projectId, config.id, { ...configInput(config), components })
    } else {
      await addConfig(projectId, {
        tower_id: null,
        version: 1,
        effective_from: values.effective_from || today(),
        is_active: true,
        base_rate_per_sqft: '0',
        gst_percent: '5',
        components,
      })
    }
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setProblem('')
    const text = (key: keyof ChargeValues) => values[key].trim() || null
    if (
      !values.label.trim() ||
      !AMOUNT.test(values.rate_or_amount.trim()) ||
      (values.calc_type === 'percent' && Number(values.rate_or_amount) > 100)
    )
      return
    const others = (config?.components ?? []).filter((c) => c.id !== component?.id)
    const charge: ComponentInput = {
      code:
        component?.code ??
        codeFor(
          values.label,
          others.map((c) => c.code),
        ),
      label: values.label.trim(),
      calc_type: values.calc_type as ComponentInput['calc_type'],
      condition: component?.condition ?? {},
      rate_or_amount: values.rate_or_amount.trim(),
      taxable: values.tax_applicability !== 'exempt',
      sort_order: component?.sort_order ?? config?.components.length ?? 0,
      number: component?.number ?? null,
      applies_to: text('applies_to'),
      effective_from: text('effective_from'),
      tax_applicability: text('tax_applicability'),
      approval_reference: text('approval_reference'),
      remarks: text('remarks'),
      status: values.status,
    }
    const components = (config?.components ?? []).map((c) =>
      c.id === component?.id ? charge : componentInput(c),
    )
    if (adding) components.push(charge)
    setBusy(true)
    try {
      await write(components)
      toast(adding ? 'Charge added' : 'Charge saved')
      onSaved()
      onClose()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!config || !component) return
    setBusy(true)
    setProblem('')
    try {
      await write(config.components.filter((c) => c.id !== component.id).map(componentInput))
      toast('Charge removed')
      onSaved()
      onClose()
    } catch (e) {
      setConfirming(false)
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const select = (key: keyof ChargeValues, options: readonly Option[], required: boolean) => (
    <Select
      options={options.map(([, label]) => label)}
      placeholder={required ? 'Select…' : 'None'}
      value={options.find(([v]) => v === values[key])?.[1] ?? ''}
      onChange={(e) => set(key, options.find(([, l]) => l === e.target.value)?.[0] ?? '')}
    />
  )

  return (
    <Drawer
      open
      title={adding ? 'Add charge' : 'Edit commercial rule'}
      subtitle={component ? comCode(component.number ?? component.sort_order + 1) : undefined}
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        <DrawerFooter
          adding={adding}
          busy={busy}
          confirming={confirming}
          setConfirming={setConfirming}
          onRemove={() => void remove()}
          onClose={onClose}
          form="charge-form"
          saveLabel={adding ? 'Save charge' : 'Save changes'}
        />
      }
    >
      <form id="charge-form" noValidate onSubmit={save} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Commercial rule" required error={errors.label}>
            <Input
              maxLength={120}
              value={values.label}
              onChange={(e) => set('label', e.target.value)}
            />
          </FormField>
          <FormField label="Applies to">
            <Input
              maxLength={120}
              placeholder="2 BHK, corner units…"
              value={values.applies_to}
              onChange={(e) => set('applies_to', e.target.value)}
            />
          </FormField>
          <FormField label="Pricing type" required>
            {select('calc_type', pricing, true)}
          </FormField>
          <FormField
            label={values.calc_type === 'percent' ? 'Rate / value (%)' : 'Rate / value (₹)'}
            required
            error={errors.rate_or_amount}
          >
            <Input
              inputMode="decimal"
              value={values.rate_or_amount}
              onChange={(e) => set('rate_or_amount', e.target.value)}
            />
          </FormField>
          <FormField label="Effective from">
            <Input
              type="date"
              value={values.effective_from}
              onChange={(e) => set('effective_from', e.target.value)}
            />
          </FormField>
          <FormField label="Status" required>
            {select('status', RULE_STATUS, true)}
          </FormField>
          <FormField label="Tax applicability">{select('tax_applicability', TAX, false)}</FormField>
          <FormField label="Approval reference">
            <Input
              maxLength={80}
              value={values.approval_reference}
              onChange={(e) => set('approval_reference', e.target.value)}
            />
          </FormField>
          <div className="sm:col-span-2">
            <FormField label="Remarks">
              <Textarea
                rows={3}
                value={values.remarks}
                onChange={(e) => set('remarks', e.target.value)}
              />
            </FormField>
          </div>
        </div>
        {problem && <Problem text={problem} />}
      </form>
    </Drawer>
  )
}

type BaseDrawerProps = {
  projectId: string
  config: PriceConfig | null
  towers: ReadonlyMap<string, string>
  onClose: () => void
  onSaved: () => void
}

/** The configuration itself: the base sale price per sq ft, GST, the tower and the dates. */
function BaseDrawer({ projectId, config, towers, onClose, onSaved }: BaseDrawerProps) {
  const toast = useToast()
  const [rate, setRate] = useState(config ? String(Number(config.base_rate_per_sqft)) : '')
  const [gst, setGst] = useState(config ? String(Number(config.gst_percent)) : '5')
  const [from, setFrom] = useState(config?.effective_from ?? today())
  const [version, setVersion] = useState(String(config?.version ?? 1))
  const [tower, setTower] = useState(config?.tower_id ?? '')
  const [active, setActive] = useState(config?.is_active ?? true)
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [confirming, setConfirming] = useState(false)
  const adding = config === null
  const towerOptions: Option[] = [...towers.entries()]

  const errors: Record<string, string> = {}
  if (submitted) {
    if (!AMOUNT.test(rate.trim())) errors.rate = 'Enter a number, with up to two decimals.'
    if (!AMOUNT.test(gst.trim()) || Number(gst) > 100) errors.gst = 'Enter a percentage up to 100.'
    if (!from) errors.from = 'Enter effective from.'
    if (!/^[1-9]\d*$/.test(version.trim())) errors.version = 'Enter a whole number above 0.'
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setProblem('')
    if (
      !AMOUNT.test(rate.trim()) ||
      !AMOUNT.test(gst.trim()) ||
      Number(gst) > 100 ||
      !from ||
      !/^[1-9]\d*$/.test(version.trim())
    )
      return
    const body = {
      tower_id: tower || null,
      version: Number(version),
      effective_from: from,
      is_active: active,
      base_rate_per_sqft: rate.trim(),
      gst_percent: gst.trim(),
      components: config ? config.components.map(componentInput) : [],
    }
    setBusy(true)
    try {
      if (config) await replaceConfig(projectId, config.id, body)
      else await addConfig(projectId, body)
      toast(adding ? 'Base price added' : 'Base price saved')
      onSaved()
      onClose()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!config) return
    setBusy(true)
    setProblem('')
    try {
      await removeConfig(projectId, config.id)
      toast('Price configuration removed')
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
      title={adding ? 'Set base price' : 'Edit base sale price'}
      subtitle={config ? `${comCode(0)} • Version ${config.version}` : undefined}
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        <DrawerFooter
          adding={adding}
          busy={busy}
          confirming={confirming}
          setConfirming={setConfirming}
          onRemove={() => void remove()}
          onClose={onClose}
          form="base-form"
          saveLabel={adding ? 'Save base price' : 'Save changes'}
        />
      }
    >
      <form id="base-form" noValidate onSubmit={save} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Base rate (₹ / sq ft)" required error={errors.rate}>
            <Input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
          </FormField>
          <FormField label="GST (%)" required error={errors.gst}>
            <Input inputMode="decimal" value={gst} onChange={(e) => setGst(e.target.value)} />
          </FormField>
          <FormField label="Effective from" required error={errors.from}>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </FormField>
          <FormField label="Version" required error={errors.version}>
            <Input
              inputMode="numeric"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
            />
          </FormField>
          <FormField label="Applies to">
            <Select
              options={towerOptions.map(([, name]) => name)}
              placeholder="All developer units"
              value={towers.get(tower) ?? ''}
              onChange={(e) =>
                setTower(towerOptions.find(([, name]) => name === e.target.value)?.[0] ?? '')
              }
            />
          </FormField>
          <div className="flex items-end pb-2">
            <Checkbox
              label="In force (active)"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
            />
          </div>
        </div>
        {config && config.components.length > 0 && (
          <p className="text-caption text-foreground-muted">
            Removing the base price removes its {config.components.length}{' '}
            {config.components.length === 1 ? 'charge' : 'charges'} too.
          </p>
        )}
        {problem && <Problem text={problem} />}
      </form>
    </Drawer>
  )
}

// --- Shared bits ---------------------------------------------------------------------------

export function Problem({ text }: { text: string }) {
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
      {text}
    </p>
  )
}

type DrawerFooterProps = {
  adding: boolean
  busy: boolean
  confirming: boolean
  setConfirming: (value: boolean) => void
  onRemove: () => void
  onClose: () => void
  form: string
  saveLabel: string
}

export function DrawerFooter({
  adding,
  busy,
  confirming,
  setConfirming,
  onRemove,
  onClose,
  form,
  saveLabel,
}: DrawerFooterProps) {
  return (
    <div className="flex w-full items-center gap-2">
      {!adding &&
        (confirming ? (
          <>
            <Button disabled={busy} onClick={onRemove}>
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
      <Button type="submit" form={form} variant="primary" disabled={busy}>
        {busy ? 'Saving…' : saveLabel}
      </Button>
    </div>
  )
}
