import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { ApiError, errorMessage } from '@shared/api/client'
import { Button, Checkbox, Drawer, FormField, Input, Select } from '@shared/components'
import {
  createRule,
  tranchePayload,
  updateRule,
  type Basis,
  type Rule,
  type RulePayload,
  type Tranche,
  type Trigger,
} from './api'
import { FormSection } from './fields'
import { BASIS_LABEL, TRIGGER_LABEL, USABLE_TRIGGERS, hundredths, percentError } from './format'

type Form = {
  name: string
  rate: string
  basis: Basis
  gst: string
  isDefault: boolean
  from: string
  to: string
  tranches: Tranche[]
}

const today = () => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const plain = (v: string) => String(Number(v))

const fromRule = (r: Rule | null): Form =>
  r
    ? {
        name: r.name,
        rate: plain(r.rate),
        basis: r.basis,
        gst: plain(r.gst),
        isDefault: r.isDefault,
        from: r.from,
        to: r.to ?? '',
        tranches: r.tranches.map((t) => ({ ...t, share: plain(t.share) })),
      }
    : {
        name: '',
        rate: '',
        basis: 'agreement_value',
        gst: '18',
        isDefault: false,
        from: today(),
        to: '',
        tranches: [
          { label: 'On booking', trigger: 'booking', triggerValue: null, share: '50' },
          { label: 'On agreement', trigger: 'agreement', triggerValue: null, share: '50' },
        ],
      }

const BASES: Basis[] = ['agreement_value', 'base_price']
const triggerOf = (label: string) =>
  (Object.keys(TRIGGER_LABEL) as Trigger[]).find((t) => TRIGGER_LABEL[t] === label) ?? 'booking'

type Errors = Partial<Record<'name' | 'rate' | 'gst' | 'from' | 'to' | 'tranches', string>>

function check(f: Form): Errors {
  const e: Errors = {}
  if (!f.name.trim()) e.name = 'Enter a name'
  const rate = percentError(f.rate, { positive: true })
  if (rate) e.rate = rate
  const gst = percentError(f.gst)
  if (gst) e.gst = gst
  if (!f.from) e.from = 'Choose a start date'
  if (f.to && f.from && f.to <= f.from) e.to = 'Must be after the start date'
  const labels = f.tranches.map((t) => t.label.trim())
  if (f.tranches.length === 0) e.tranches = 'Add at least one tranche'
  else if (labels.some((l) => !l)) e.tranches = 'Every tranche needs a label'
  else if (new Set(labels).size !== labels.length) e.tranches = 'Tranche labels must not repeat'
  else if (f.tranches.some((t) => percentError(t.share, { positive: true })))
    e.tranches = 'Each share is a percentage more than 0, at most two decimals'
  else if (f.tranches.reduce((s, t) => s + hundredths(t.share), 0) !== 10000)
    e.tranches = 'The shares must add up to exactly 100%'
  return e
}

/** Everything on create; only what changed on edit (tranches are replaced as a whole). */
function payload(f: Form, original: Rule | null): RulePayload {
  const before = fromRule(original)
  const out: RulePayload = {}
  if (!original || f.name.trim() !== before.name) out.name = f.name.trim()
  if (!original || Number(f.rate) !== Number(before.rate)) out.rate_percent = f.rate.trim()
  if (!original || f.basis !== before.basis) out.basis = f.basis
  if (!original || Number(f.gst) !== Number(before.gst)) out.gst_percent = f.gst.trim()
  if (!original || f.isDefault !== before.isDefault) out.is_default = f.isDefault
  if (!original || f.from !== before.from) out.effective_from = f.from
  if (!original ? f.to !== '' : f.to !== before.to) out.effective_to = f.to || null
  const shape = (ts: Tranche[]) =>
    JSON.stringify(ts.map((t) => [t.label.trim(), t.trigger, hundredths(t.share)]))
  if (!original || shape(f.tranches) !== shape(before.tranches)) {
    out.tranches = f.tranches.map(tranchePayload)
  }
  return out
}

export default function RuleDrawer({
  projectId,
  projectName,
  rule,
  onClose,
  onSaved,
}: {
  projectId: string
  projectName: string
  /** The rule to edit, or null to create one. */
  rule: Rule | null
  onClose: () => void
  onSaved: (rule: Rule) => void
}) {
  const [form, setForm] = useState<Form>(() => fromRule(rule))
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<{ message: string; details: string[] } | null>(
    null,
  )
  const errors = check(form)
  const err = (k: keyof Errors) => (touched ? errors[k] : undefined)
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))
  const setTranche = (i: number, patch: Partial<Tranche>) =>
    set(
      'tranches',
      form.tranches.map((t, j) => (j === i ? { ...t, ...patch } : t)),
    )
  const totalShare = form.tranches.reduce((s, t) => s + hundredths(t.share || '0'), 0) / 100

  const submit = async () => {
    setTouched(true)
    if (Object.keys(errors).length) return
    const body = payload(form, rule)
    if (rule && Object.keys(body).length === 0) return onClose()
    setBusy(true)
    setServerError(null)
    try {
      onSaved(rule ? await updateRule(projectId, rule.id, body) : await createRule(projectId, body))
    } catch (e) {
      setServerError({ message: errorMessage(e), details: e instanceof ApiError ? e.details : [] })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      open
      title={rule ? `Edit ${rule.name}` : 'New commission rule'}
      subtitle={
        rule
          ? `${projectName} · changes apply to commissions created from now on`
          : `${projectName} · what a partner earns on a booking, and when it is paid`
      }
      onClose={onClose}
      className="max-w-[600px]"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => void submit()}>
            {busy ? 'Saving…' : rule ? 'Save changes' : 'Create rule'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <FormSection title="Rule">
          <FormField label="Name" required error={err('name')}>
            <Input
              aria-label="Rule name"
              maxLength={100}
              placeholder="For example Standard 2%"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
            />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Commission %" required error={err('rate')}>
              <Input
                aria-label="Commission %"
                inputMode="decimal"
                value={form.rate}
                onChange={(e) => set('rate', e.target.value)}
              />
            </FormField>
            <FormField label="Calculated on">
              <Select
                aria-label="Calculated on"
                options={BASES.map((b) => BASIS_LABEL[b])}
                value={BASIS_LABEL[form.basis]}
                onChange={(e) =>
                  set(
                    'basis',
                    BASES.find((b) => BASIS_LABEL[b] === e.target.value) ?? 'agreement_value',
                  )
                }
              />
            </FormField>
            <FormField label="GST %" error={err('gst')}>
              <Input
                aria-label="GST %"
                inputMode="decimal"
                value={form.gst}
                onChange={(e) => set('gst', e.target.value)}
              />
            </FormField>
          </div>
        </FormSection>

        <FormSection
          title="When it applies"
          hint="A project has one default rule at a time. Partners without a rule of their own earn the default."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Effective from" required error={err('from')}>
              <Input
                aria-label="Effective from"
                type="date"
                value={form.from}
                onChange={(e) => set('from', e.target.value)}
              />
            </FormField>
            <FormField label="Effective until (not included)" error={err('to')}>
              <Input
                aria-label="Effective until"
                type="date"
                value={form.to}
                onChange={(e) => set('to', e.target.value)}
              />
            </FormField>
          </div>
          <Checkbox
            label="Default rule for this project"
            checked={form.isDefault}
            onChange={(e) => set('isDefault', e.target.checked)}
          />
        </FormSection>

        <FormSection
          title="Tranches"
          hint="When the commission is paid, in parts. Paying on a share of collections becomes available once Finance records payments."
        >
          <ul className="flex flex-col gap-2">
            {form.tranches.map((t, i) => (
              <li key={i} className="grid grid-cols-[1fr_150px_80px_32px] items-center gap-2">
                <Input
                  aria-label={`Tranche ${i + 1} label`}
                  maxLength={80}
                  value={t.label}
                  onChange={(e) => setTranche(i, { label: e.target.value })}
                />
                <Select
                  aria-label={`Tranche ${i + 1} trigger`}
                  options={USABLE_TRIGGERS.map((x) => TRIGGER_LABEL[x])}
                  value={TRIGGER_LABEL[t.trigger]}
                  onChange={(e) => setTranche(i, { trigger: triggerOf(e.target.value) })}
                />
                <Input
                  aria-label={`Tranche ${i + 1} share %`}
                  inputMode="decimal"
                  value={t.share}
                  onChange={(e) => setTranche(i, { share: e.target.value })}
                />
                <button
                  type="button"
                  aria-label={`Remove tranche ${i + 1}`}
                  title="Remove"
                  disabled={form.tranches.length === 1}
                  onClick={() =>
                    set(
                      'tranches',
                      form.tranches.filter((_, j) => j !== i),
                    )
                  }
                  className="flex h-[32px] w-[32px] items-center justify-center rounded-control text-foreground-muted hover:bg-hover disabled:opacity-40"
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between gap-2">
            <Button
              disabled={form.tranches.length >= 20}
              onClick={() =>
                set('tranches', [
                  ...form.tranches,
                  { label: '', trigger: 'registration', triggerValue: null, share: '' },
                ])
              }
            >
              <Plus size={14} className="mr-2" /> Add tranche
            </Button>
            <span
              className={
                Math.round(totalShare * 100) === 10000
                  ? 'text-body font-semibold text-success'
                  : 'text-body font-semibold text-danger'
              }
            >
              Total {Number(totalShare.toFixed(2))}% of 100%
            </span>
          </div>
          {err('tranches') && <p className="text-caption text-danger">{err('tranches')}</p>}
        </FormSection>

        {serverError && (
          <div
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger"
          >
            {serverError.message}
            {serverError.details.length > 0 && (
              <ul className="mt-1 list-disc pl-5">
                {serverError.details.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Drawer>
  )
}
