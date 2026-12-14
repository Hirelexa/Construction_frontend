import { useState } from 'react'
import { Download } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import type { LeadList } from '@shared/api/audiences'
import {
  Button,
  Checkbox,
  Chip,
  Drawer,
  FileDrop,
  FormField,
  Input,
  Select,
  Textarea,
  useToast,
} from '@shared/components'
import { inrShort, parseRupees } from '@shared/utils/format'
import {
  FIELD_MAX,
  countryCodeError,
  emailError,
  optionalTextError,
  phoneError,
  requiredTextError,
  sanitizeCountryCodeInput,
  sanitizePhoneInput,
} from '@shared/utils/validators'
import {
  MAX_CITY,
  PROPERTY_TYPES,
  PURCHASE_TIMELINES,
  sortTypes,
  timelineOf,
  type PropertyType,
} from '@shared/utils/leadPreferences'
import { CURRENT_USER_ID } from '../constants'
import { isLive, pushCreate, pushImport } from '../liveLeads'
import { useSourceOptions } from '../useSourceOptions'
import { isPartnerSource } from '../partnerSource'
import PartnerSelect, { type PickedPartner } from './PartnerSelect'
import { createLead, importLeadRows, importProblems } from '../services/leadService'
import { readRows } from '../spreadsheet'
import { useDb } from '../store'

export const LEADS_TEMPLATE =
  'firstName,lastName,mobile,email,channel,campaign,notes,budget,bhk,timeline,city,nri\nAsha,Rao,9876543210,asha@example.com,Hoardings,Diwali hoarding,Called about 3BHK,1.4 Cr,2/3 BHK,3 months,Pune,no\n'

/** TODO(design): not in reference — minimal add-lead form. */
export function AddLeadDrawer({
  open,
  onClose,
  defaultSource,
  defaultSubSource,
  defaultPartner,
}: {
  open: boolean
  onClose: () => void
  defaultSource?: string
  defaultSubSource?: string
  defaultPartner?: { id: string; name: string }
}) {
  return open ? (
    <AddLeadForm
      onClose={onClose}
      defaultSource={defaultSource}
      defaultSubSource={defaultSubSource}
      defaultPartner={defaultPartner}
    />
  ) : null
}

function AddLeadForm({
  onClose,
  defaultSource,
  defaultSubSource,
  defaultPartner,
}: {
  onClose: () => void
  defaultSource?: string
  defaultSubSource?: string
  defaultPartner?: { id: string; name: string }
}) {
  const db = useDb()
  const toast = useToast()
  const [f, setF] = useState({
    firstName: '',
    lastName: '',
    countryCode: '+91',
    mobile: '',
    email: '',
    source: defaultSource ?? '',
    subSource: defaultSubSource ?? '',
    campaign: '',
    owner: '',
    description: '',
    budget: '',
    timeline: '',
    city: '',
  })
  const [types, setTypes] = useState<PropertyType[]>([])
  const [nri, setNri] = useState(false)
  const [saving, setSaving] = useState(false)
  const [touched, setTouched] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  // Who brought the lead; asked only when the source is a channel partner.
  const [partner, setPartner] = useState<PickedPartner>(defaultPartner ?? null)
  const set = (k: keyof typeof f, v: string) => {
    setSubmitError(null)
    setF({ ...f, [k]: v, ...(k === 'source' ? { subSource: '' } : {}) })
    if (k === 'source' && !isPartnerSource(v)) setPartner(null)
  }
  const sources = useSourceOptions()
  // A source with no sub-sources is chosen on its own.
  const subs = sources.subSources[f.source] ?? []
  const firstNameErr = requiredTextError(f.firstName, touched, FIELD_MAX.name, 'First name')
  const lastNameErr = optionalTextError(f.lastName, FIELD_MAX.name, 'Last name')
  const codeErr = countryCodeError(f.countryCode, { required: true, tried: touched })
  const mobileErr = phoneError(f.mobile, { required: true, tried: touched })
  const emailErr = emailError(f.email)
  const campaignErr = optionalTextError(f.campaign, FIELD_MAX.campaign, 'Campaign')
  const cityErr = optionalTextError(f.city, MAX_CITY, 'City')
  const descErr = optionalTextError(f.description, FIELD_MAX.notes, 'Description')
  const err = (k: 'firstName' | 'mobile' | 'source' | 'subSource') => {
    if (k === 'firstName') return firstNameErr
    if (k === 'mobile') return mobileErr
    return touched && !f[k] && (k !== 'subSource' || subs.length > 0) ? 'Required' : undefined
  }
  const budget = parseRupees(f.budget)
  const budgetBad = Number.isNaN(budget)
  const valid =
    !firstNameErr &&
    !lastNameErr &&
    !codeErr &&
    !mobileErr &&
    !emailErr &&
    !campaignErr &&
    !cityErr &&
    !descErr &&
    f.firstName.trim() !== '' &&
    f.countryCode.trim() !== '' &&
    f.mobile.trim() !== '' &&
    f.source &&
    (f.subSource || subs.length === 0) &&
    !budgetBad

  return (
    <Drawer
      open
      title="Add lead"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={saving}
            onClick={async () => {
              setTouched(true)
              if (!valid) return
              const payload = {
                firstName: f.firstName.trim(),
                lastName: f.lastName.trim(),
                countryCode: f.countryCode.trim(),
                mobile: f.mobile.trim(),
                email: f.email,
                source: f.source,
                subSource: f.subSource,
                partnerId: partner?.id,
                partnerName: partner?.name,
                campaign: f.campaign || undefined,
                ownerId: db.users.find((u) => u.name === f.owner)?.id,
                description: f.description,
                budget: budget ?? undefined,
                propertyTypes: types,
                purchaseTimeline: timelineOf(f.timeline),
                city: f.city.trim() || undefined,
                nri,
              }
              if (isLive()) {
                setSaving(true)
                setSubmitError(null)
                try {
                  await pushCreate(payload, true)
                  toast('Lead added')
                  onClose()
                } catch (err) {
                  const msg = errorMessage(err)
                  setSubmitError(msg)
                  toast(msg)
                } finally {
                  setSaving(false)
                }
                return
              }
              createLead(CURRENT_USER_ID, payload)
              toast('Lead added')
              onClose()
            }}
          >
            {saving ? 'Adding…' : 'Add lead'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {submitError && (
          <div
            role="alert"
            className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-caption text-danger"
          >
            {submitError}
          </div>
        )}
        <FormField label="First name" required error={err('firstName')}>
          <Input
            maxLength={FIELD_MAX.name}
            value={f.firstName}
            onChange={(e) => set('firstName', e.target.value)}
          />
        </FormField>
        <FormField label="Last name" error={lastNameErr}>
          <Input
            maxLength={FIELD_MAX.name}
            value={f.lastName}
            onChange={(e) => set('lastName', e.target.value)}
          />
        </FormField>
        <div className="grid grid-cols-[110px_1fr] gap-2">
          <FormField label="Code" required error={codeErr}>
            <Input
              aria-label="Country code"
              maxLength={4}
              placeholder="+91"
              value={f.countryCode}
              onChange={(e) => set('countryCode', sanitizeCountryCodeInput(e.target.value))}
            />
          </FormField>
          <FormField label="Mobile" required error={err('mobile')}>
            <Input
              inputMode="numeric"
              maxLength={10}
              placeholder="10-digit number"
              value={f.mobile}
              onChange={(e) => set('mobile', sanitizePhoneInput(e.target.value))}
            />
          </FormField>
        </div>
        <FormField label="Email" error={emailErr}>
          <Input
            type="email"
            maxLength={FIELD_MAX.email}
            value={f.email}
            onChange={(e) => set('email', e.target.value)}
          />
        </FormField>
        <FormField label="Source" required error={err('source')}>
          {defaultSource ? (
            <Input value={defaultSource} readOnly disabled />
          ) : (
            <Select
              options={sources.sources}
              placeholder={sources.loading ? 'Loading sources…' : 'Select Source'}
              value={f.source}
              onChange={(e) => set('source', e.target.value)}
            />
          )}
        </FormField>
        <FormField
          label="Sub Source"
          required={!defaultSubSource && subs.length > 0}
          error={err('subSource')}
        >
          {defaultSubSource ? (
            <Input value={defaultSubSource} readOnly disabled />
          ) : (
            <Select
              options={subs}
              placeholder={
                subs.length > 0 || !f.source ? 'Select Sub Source' : 'None for this source'
              }
              value={f.subSource}
              onChange={(e) => set('subSource', e.target.value)}
            />
          )}
        </FormField>
        {isPartnerSource(f.source) &&
          (defaultPartner ? (
            <FormField label="Channel partner">
              <Input value={defaultPartner.name} readOnly disabled />
            </FormField>
          ) : (
            <PartnerSelect value={partner?.id ?? ''} onChange={setPartner} />
          ))}
        <FormField label="Campaign" error={campaignErr}>
          <Input
            maxLength={FIELD_MAX.campaign}
            value={f.campaign}
            onChange={(e) => set('campaign', e.target.value)}
          />
        </FormField>
        <FormField
          label="Budget"
          error={budgetBad ? 'Write it like 95 L, 1.4 Cr or 9500000' : undefined}
        >
          <Input
            aria-label="Budget"
            placeholder="95 L or 1.4 Cr"
            value={f.budget}
            aria-invalid={budgetBad || undefined}
            onChange={(e) => set('budget', e.target.value)}
          />
          {budget !== null && !budgetBad && (
            <span className="text-caption text-foreground-muted">{inrShort(budget)}</span>
          )}
        </FormField>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-label font-medium text-foreground-body">
            Property type
          </legend>
          <div className="flex flex-wrap gap-2">
            {PROPERTY_TYPES.map((t) => (
              <Chip
                key={t}
                active={types.includes(t)}
                onClick={() =>
                  setTypes(
                    types.includes(t) ? types.filter((x) => x !== t) : sortTypes([...types, t]),
                  )
                }
              >
                {t}
              </Chip>
            ))}
          </div>
        </fieldset>
        <FormField label="Buying timeline">
          <Select
            options={PURCHASE_TIMELINES.map((t) => t.label)}
            placeholder="Not known"
            value={f.timeline}
            onChange={(e) => set('timeline', e.target.value)}
          />
        </FormField>
        <FormField label="City they live in" error={cityErr}>
          <Input
            maxLength={MAX_CITY}
            value={f.city}
            placeholder="Pune"
            onChange={(e) => set('city', e.target.value)}
          />
        </FormField>
        <Checkbox
          label="NRI (lives outside India)"
          checked={nri}
          onChange={(e) => setNri(e.target.checked)}
        />
        <FormField label="Lead owner">
          <Select
            options={db.users.map((u) => u.name)}
            placeholder="Select owner"
            value={f.owner}
            onChange={(e) => set('owner', e.target.value)}
          />
        </FormField>
        <FormField label="Description" error={descErr}>
          <Textarea
            maxLength={FIELD_MAX.notes}
            value={f.description}
            onChange={(e) => set('description', e.target.value)}
          />
        </FormField>
      </div>
    </Drawer>
  )
}

/** TODO(design): not in reference — CSV import drawer. */
type BulkImportProps = {
  open: boolean
  onClose: () => void
  /** The project's lists, when the imported leads may also go into one (live server only). */
  lists?: readonly LeadList[]
  /** When importing from a specific Physical marketing channel, lock/tag all rows with this source & sub-source. */
  defaultSource?: string
  defaultSubSource?: string
}

function applyDefaultSource(
  rows: string[][],
  defaultSource?: string,
  defaultSubSource?: string,
): string[][] {
  if ((!defaultSource && !defaultSubSource) || rows.length === 0) return rows
  const [header, ...body] = rows
  let nextHeader = [...header]
  let nextBody = body.map((r) => [...r])

  const setCol = (names: string[], fallbackHeader: string, val?: string) => {
    if (!val) return
    const idx = nextHeader.findIndex((h) => names.includes(h.trim().toLowerCase()))
    if (idx >= 0) {
      nextBody = nextBody.map((r) => {
        r[idx] = val
        return r
      })
    } else {
      nextHeader = [...nextHeader, fallbackHeader]
      nextBody = nextBody.map((r) => [...r, val])
    }
  }

  setCol(['channel', 'source'], 'channel', defaultSource)
  setCol(['subsource', 'sub_source', 'sub source'], 'subSource', defaultSubSource)
  return [nextHeader, ...nextBody]
}

export function BulkImportDrawer({
  open,
  onClose,
  lists = [],
  defaultSource,
  defaultSubSource,
}: BulkImportProps) {
  const toast = useToast()
  const [error, setError] = useState('')
  const [rows, setRows] = useState<string[][]>([])
  const [fileName, setFileName] = useState('')
  const [listName, setListName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  if (!open) return null
  const list = lists.find((l) => l.name === listName)

  const template = () => {
    if (typeof URL.createObjectURL !== 'function') return
    const url = URL.createObjectURL(new Blob([LEADS_TEMPLATE], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'leads-template.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Drawer
      open
      title="Bulk import"
      subtitle={
        defaultSubSource || defaultSource
          ? `Upload a CSV file of leads for ${[defaultSource, defaultSubSource].filter(Boolean).join(' · ')}`
          : 'Upload a CSV file of leads'
      }
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={rows.length === 0 || submitting}
            onClick={async () => {
              setError('')
              const prepared = applyDefaultSource(rows, defaultSource, defaultSubSource)
              const problems = importProblems(prepared)
              if (problems.length > 0) return setError(problems.join(' '))

              if (isLive()) {
                setSubmitting(true)
                try {
                  const report = await pushImport(prepared, list?.id)
                  if (!report) {
                    setError('Could not complete import.')
                    return
                  }
                  const { created, duplicates, errors, list_added = 0 } = report
                  if (created === 0 && duplicates > 0) {
                    if (list && list_added > 0) {
                      toast(
                        `${list_added} existing lead${list_added === 1 ? '' : 's'} added to ${list.name} (${duplicates} duplicate${duplicates === 1 ? '' : 's'} skipped)`,
                      )
                      onClose()
                      return
                    }
                    setError(
                      `No new leads imported — ${duplicates} duplicate lead${duplicates === 1 ? '' : 's'} already exist.`,
                    )
                    return
                  }
                  if (created === 0) {
                    const firstErr = errors?.[0]
                    const msg =
                      typeof firstErr === 'string'
                        ? firstErr
                        : firstErr?.reason
                          ? `Row ${firstErr.row ?? '?'}: ${firstErr.reason}`
                          : 'No valid rows found. Each row needs a first name and mobile.'
                    setError(msg)
                    return
                  }
                  const base = list
                    ? `${created} lead${created === 1 ? '' : 's'} imported into ${list.name}`
                    : `${created} lead${created === 1 ? '' : 's'} imported`
                  const dupNote =
                    duplicates > 0
                      ? `, ${duplicates} duplicate${duplicates === 1 ? '' : 's'} skipped`
                      : ''
                  toast(`${base}${dupNote}`)
                  onClose()
                } catch (err) {
                  setError(errorMessage(err))
                } finally {
                  setSubmitting(false)
                }
                return
              }

              const n = importLeadRows(CURRENT_USER_ID, prepared, list?.id)
              if (n === 0)
                return setError('No valid rows found. Each row needs a first name and mobile.')
              toast(list ? `${n} leads imported into ${list.name}` : `${n} leads imported`)
              onClose()
            }}
          >
            {submitting ? 'Importing…' : 'Import'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <section className="flex flex-col gap-2">
          <h3 className="text-subheading">Step 1 · Get the template</h3>
          <p className="text-caption text-foreground-muted">
            Fill in one lead per row using these columns: <strong>firstName</strong> (required),
            lastName, <strong>mobile</strong> (required), email, channel, campaign, notes, budget
            (like 95 L or 1.4 Cr), bhk (like 3 BHK, 2/3 BHK or Villa), timeline (like immediately or
            3 months), city and nri (yes or no).
          </p>
          <Button className="self-start" onClick={template}>
            <Download size={14} className="mr-2" /> Download template
          </Button>
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="text-subheading">Step 2 · Upload your file</h3>
          <FileDrop
            multiple={false}
            accept=".csv,.xlsx"
            label="Drop your CSV or XLSX file here, or click to choose one"
            hint="Then press Import"
            onFiles={async ([file]) => {
              setError('')
              setFileName(file.name)
              setRows(await readRows(file))
            }}
          />
          {fileName && !error && (
            <p role="status" className="text-body text-foreground-ink">
              {fileName} · {Math.max(0, rows.length - 1)} rows ready to import
            </p>
          )}
          {error && (
            <p role="alert" className="text-caption text-danger">
              {error}
            </p>
          )}
        </section>
        {lists.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="text-subheading">Step 3 · Add them to a list (optional)</h3>
            <FormField label="List">
              <Select
                options={lists.map((l) => l.name)}
                placeholder="No list"
                value={listName}
                onChange={(e) => setListName(e.target.value)}
              />
            </FormField>
            <p className="text-caption text-foreground-muted">
              People who are already leads are matched, not created again, and are added to the list
              once.
            </p>
          </section>
        )}
      </div>
    </Drawer>
  )
}
