import { useState, type FormEvent } from 'react'
import { Building2, CalendarDays, Image, Map as MapIcon } from 'lucide-react'
import { useAsync } from '@shared/api/useAsync'
import { errorMessage } from '@shared/api/client'
import {
  Badge,
  Button,
  Card,
  FormField,
  Input,
  InfoTip,
  Select,
  Textarea,
  useToast,
} from '@shared/components'
import {
  loadGeneralOptions,
  projectCode,
  saveGeneral,
  type GeneralInfo,
  type GeneralInput,
} from './foundationApi'
import {
  DEVELOPMENT_MODELS,
  FIELD_LABELS,
  MEASUREMENT_SYSTEMS,
  PROJECT_TYPES,
  STATUSES,
  financialYears,
  labelOf,
  labelsOf,
  valueOf,
} from './generalOptions'
import ProjectImage from './ProjectImage'
import { CardHeader, IconTile } from './setupLook'

type TextKey =
  | 'name'
  | 'legal_name'
  | 'company'
  | 'business_unit'
  | 'description'
  | 'country'
  | 'state'
  | 'district'
  | 'city'
  | 'locality'
  | 'pin_code'
  | 'latitude'
  | 'longitude'
  | 'address'
  | 'planned_start_date'
  | 'planned_completion_date'
  | 'actual_start_date'
  | 'financial_year'

type Values = Record<TextKey, string> & {
  status: string
  project_type: string
  development_model: string
  measurement_system: string
}

const TEXT_KEYS: readonly TextKey[] = [
  'name',
  'legal_name',
  'company',
  'business_unit',
  'description',
  'country',
  'state',
  'district',
  'city',
  'locality',
  'pin_code',
  'latitude',
  'longitude',
  'address',
  'planned_start_date',
  'planned_completion_date',
  'actual_start_date',
  'financial_year',
]
const CHOICE_KEYS = ['status', 'project_type', 'development_model', 'measurement_system'] as const

/** The values the form starts with: what the server has, as text. */
function valuesOf(info: GeneralInfo): Values {
  const values = { status: info.status === 'archived' ? 'planning' : info.status } as Values
  for (const key of TEXT_KEYS) values[key] = info[key] ?? ''
  for (const key of CHOICE_KEYS) {
    if (key !== 'status') values[key] = info[key] ?? ''
  }
  return values
}

type Errors = Partial<Record<keyof Values, string>>

function validate(v: Values): Errors {
  const errors: Errors = {}
  if (!v.name.trim()) errors.name = 'Enter a project name.'
  if (
    v.planned_start_date &&
    v.planned_completion_date &&
    v.planned_completion_date < v.planned_start_date
  ) {
    errors.planned_completion_date = 'The completion date cannot be before the start date.'
  }
  for (const [key, limit, name] of [
    ['latitude', 90, 'Latitude'],
    ['longitude', 180, 'Longitude'],
  ] as const) {
    const text = v[key].trim()
    if (text && !(Number.isFinite(Number(text)) && Math.abs(Number(text)) <= limit)) {
      errors[key] = `${name} is a number between -${limit} and ${limit}.`
    }
  }
  if (v.pin_code.trim().length > 10) errors.pin_code = 'Keep the PIN code to 10 characters.'
  return errors
}

type GeneralInformationPageProps = {
  info: GeneralInfo
  onSaved: (info: GeneralInfo) => void
  /** Show the details only; they are changed in Project management. */
  readOnly?: boolean
}

/**
 * Project identity, location, schedule and media. The name, city, address and status are the
 * project's own details, so changing them here changes them everywhere.
 */
export default function GeneralInformationPage({
  info,
  onSaved,
  readOnly = false,
}: GeneralInformationPageProps) {
  const toast = useToast()
  const [values, setValues] = useState<Values>(() => valuesOf(info))
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState('')
  const errors = submitted ? validate(values) : {}
  const suggestions = useAsync('foundation-general-options', loadGeneralOptions).data
  const archived = info.status === 'archived'

  const set = <K extends keyof Values>(key: K, value: Values[K]) =>
    setValues((v) => ({ ...v, [key]: value }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setProblem('')
    if (Object.keys(validate(values)).length > 0) return
    const before = valuesOf(info)
    const input: Record<string, string> = {}
    for (const key of [...TEXT_KEYS, ...CHOICE_KEYS] as const) {
      if (key === 'status' && archived) continue
      if (values[key].trim() !== before[key].trim()) input[key] = values[key]
    }
    if (Object.keys(input).length === 0) {
      setProblem('You have not changed anything.')
      return
    }
    setSaving(true)
    try {
      const saved = await saveGeneral(info.id, input as GeneralInput)
      setValues(valuesOf(saved))
      setSubmitted(false)
      onSaved(saved)
      toast('General information saved')
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const text = (
    key: TextKey,
    label: string,
    extra?: { required?: boolean; type?: string; max?: number; list?: string },
  ) => (
    <FormField label={label} required={extra?.required} error={errors[key]}>
      <Input
        type={extra?.type}
        maxLength={extra?.max}
        list={extra?.list}
        value={values[key]}
        onChange={(e) => set(key, e.target.value)}
      />
    </FormField>
  )

  const choice = (
    key: (typeof CHOICE_KEYS)[number],
    label: string,
    pairs: readonly (readonly [string, string])[],
    required = false,
  ) => (
    <FormField label={label} required={required} error={errors[key]}>
      <Select
        options={labelsOf(pairs)}
        placeholder={required ? 'Select…' : undefined}
        value={labelOf(pairs, values[key])}
        onChange={(e) => set(key, valueOf(pairs, e.target.value))}
      />
    </FormField>
  )

  const complete = info.missing.length === 0

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <IconTile icon={Building2} tone="blue" size={40} />
          <div>
            <h2 className="flex items-center gap-2 text-heading">
              General Information
              <InfoTip
                text="Project identity is the shared reference for land ownership, statutory approvals, project controls, property inventory and financial configuration."
                label="Downstream dependency"
              />
            </h2>
            <p className="text-body text-foreground-muted">
              Project identity, location, timelines &amp; registration
            </p>
          </div>
        </div>
        <Badge tone={complete ? 'success' : 'info'}>{complete ? 'Complete' : 'In progress'}</Badge>
      </div>

      {!complete && (
        <p role="status" className="rounded-control bg-info-soft px-3 py-2 text-caption text-info">
          Still to fill in: {info.missing.map((m) => FIELD_LABELS[m] ?? m).join(', ')}.
        </p>
      )}

      <fieldset disabled={readOnly} className="flex min-w-0 flex-col gap-4">
        <Card className="flex flex-col gap-3">
          <CardHeader
            icon={Building2}
            tone="blue"
            title="Project identity"
            subtitle="Core master data and legal identity"
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <FormField label="Project ID">
              <Input readOnly value={projectCode(info.project_number)} />
            </FormField>
            <FormField label="Project code">
              <Input readOnly value={info.code} />
            </FormField>
            {text('name', 'Project name', { required: true, max: 120 })}
            {text('legal_name', 'Legal project name', { required: true, max: 200 })}
            {text('company', 'Company', { required: true, max: 120, list: 'company-options' })}
            {text('business_unit', 'Business unit', { max: 120, list: 'business-unit-options' })}
            {choice('project_type', 'Project type', PROJECT_TYPES, true)}
            {choice('development_model', 'Development model', DEVELOPMENT_MODELS, true)}
            {!archived && choice('status', 'Project status', STATUSES)}
          </div>
          <datalist id="company-options">
            {suggestions?.companies.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <datalist id="business-unit-options">
            {suggestions?.business_units.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <FormField label="Project description" error={errors.description}>
            <Textarea
              rows={3}
              maxLength={2000}
              value={values.description}
              onChange={(e) => set('description', e.target.value)}
            />
          </FormField>
        </Card>

        <Card className="flex flex-col gap-3">
          <CardHeader
            icon={MapIcon}
            tone="green"
            title="Project location"
            subtitle="Site address and geographic hierarchy"
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {text('country', 'Country', { required: true, max: 80 })}
            {text('state', 'State', { required: true, max: 80 })}
            {text('district', 'District', { required: true, max: 80 })}
            {text('city', 'City', { required: true, max: 80 })}
            {text('locality', 'Locality', { required: true, max: 120 })}
            {text('pin_code', 'PIN code', { max: 10 })}
            {text('latitude', 'Latitude')}
            {text('longitude', 'Longitude')}
          </div>
          {text('address', 'Site address', { required: true, max: 300 })}
        </Card>

        <Card className="flex flex-col gap-3">
          <CardHeader
            icon={CalendarDays}
            tone="purple"
            title="Schedule & measurement"
            subtitle="Baseline project dates and measurement standards"
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {text('planned_start_date', 'Planned start date', { required: true, type: 'date' })}
            {text('planned_completion_date', 'Planned completion date', {
              required: true,
              type: 'date',
            })}
            {text('actual_start_date', 'Actual start date', { type: 'date' })}
            {choice('measurement_system', 'Measurement system', MEASUREMENT_SYSTEMS, true)}
            <FormField label="Financial year" required error={errors.financial_year}>
              <Select
                options={financialYears(info.financial_year)}
                placeholder="Select…"
                value={values.financial_year}
                onChange={(e) => set('financial_year', e.target.value)}
              />
            </FormField>
          </div>
        </Card>
      </fieldset>

      {problem && (
        <p
          role="alert"
          className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
        >
          {problem}
        </p>
      )}
      {!readOnly && (
        <Card className="flex items-center justify-end gap-2 py-3">
          <Button
            type="button"
            disabled={saving}
            onClick={() => {
              setValues(valuesOf(info))
              setSubmitted(false)
              setProblem('')
            }}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
        </Card>
      )}

      <Card className="flex flex-col gap-3">
        <CardHeader
          icon={Image}
          tone="teal"
          title="Project media"
          subtitle={
            readOnly
              ? 'Optional branding and images.'
              : 'Optional branding and images. A PNG or JPEG: the logo up to 2 MB, the cover up to 5 MB. Images save as soon as you choose them.'
          }
        />
        <div className="flex flex-wrap gap-6">
          <ProjectImage
            projectId={info.id}
            kind="logo"
            label="Project logo"
            version={info.logo_version}
            onChanged={onSaved}
            readOnly={readOnly}
          />
          <ProjectImage
            projectId={info.id}
            kind="cover"
            label="Project cover image"
            version={info.cover_version}
            onChanged={onSaved}
            readOnly={readOnly}
          />
        </div>
      </Card>
    </form>
  )
}
