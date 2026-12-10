import { useState, type FormEvent } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  Text,
  useToast,
} from '@shared/components'
import {
  createSiteActivity,
  createSiteLocation,
  loadSiteAttendanceOptions,
  loadSiteScope,
  updateAllocationDefaults,
} from './api'

const localDate = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export default function SiteSetupPage() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const [projectId, setProjectId] = useState('')
  const [workSiteId, setWorkSiteId] = useState('')
  const [tower, setTower] = useState('')
  const [floor, setFloor] = useState('')
  const [zone, setZone] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [wbsRef, setWbsRef] = useState('')
  const [uom, setUom] = useState('')
  const [allocWorkerId, setAllocWorkerId] = useState('')
  const [defaultActivityId, setDefaultActivityId] = useState('')
  const [defaultLocationId, setDefaultLocationId] = useState('')
  const [busy, setBusy] = useState(false)

  const scope = useAsync('hrms:site:scope', loadSiteScope)
  const assignments = scope.data?.assignments ?? []
  const projects = [
    ...new Map(assignments.map((assignment) => [assignment.project_id, assignment])).values(),
  ]
  const selectedProjectId = projectId || projects[0]?.project_id || ''
  const assignmentSite = assignments.find(
    (assignment) => assignment.project_id === selectedProjectId && assignment.site_id,
  )
  const selectedSiteId = workSiteId || assignmentSite?.site_id || ''
  const options = useAsync(
    `hrms:site:setup:${revision}:${selectedProjectId}:${selectedSiteId}:${localDate()}`,
    () => loadSiteAttendanceOptions(selectedProjectId, localDate(), selectedSiteId || undefined),
    { enabled: Boolean(selectedProjectId) },
  )

  if (scope.error !== undefined) return <ErrorState error={scope.error} />
  if (!scope.data) return <p className="text-body text-foreground-muted">Loading site access…</p>
  if (!assignments.length) {
    return (
      <EmptyState
        title="No active site assignments"
        description="Ask HR to assign your project or site."
      />
    )
  }
  if (options.error !== undefined) return <ErrorState error={options.error} />

  const submitLocation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedSiteId) return
    setBusy(true)
    try {
      await createSiteLocation({
        work_site_id: selectedSiteId,
        tower: tower.trim() || null,
        floor: floor.trim() || null,
        zone: zone.trim() || null,
      })
      setTower('')
      setFloor('')
      setZone('')
      setRevision((value) => value + 1)
      toast('Site location added.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const submitActivity = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    try {
      await createSiteActivity({
        project_id: selectedProjectId,
        code: code.trim(),
        name: name.trim(),
        wbs_ref: wbsRef.trim() || null,
        uom: uom.trim(),
        parent_id: null,
      })
      setCode('')
      setName('')
      setWbsRef('')
      setUom('')
      setRevision((value) => value + 1)
      toast('Construction activity added.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const workers = options.data?.workers ?? []
  const selectedAllocWorker = workers.find((w) => w.worker_id === allocWorkerId)

  const submitAllocationDefaults = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedAllocWorker) return
    setBusy(true)
    try {
      await updateAllocationDefaults(selectedAllocWorker.allocation_id, {
        default_activity_id: defaultActivityId || null,
        default_location_id: defaultLocationId || null,
      })
      setRevision((value) => value + 1)
      toast('Worker default assignment updated.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Site operations"
        title="Site setup"
        subtitle="Manage locations and WBS activities within your assigned project and site scope."
      />
      <Card>
        <div className="grid gap-3 md:grid-cols-2">
          <FormField label="Project">
            <select
              className="input"
              value={selectedProjectId}
              onChange={(event) => {
                setProjectId(event.target.value)
                setWorkSiteId('')
              }}
            >
              {projects.map((project) => (
                <option key={project.project_id} value={project.project_id}>
                  {project.project_code} · {project.project_name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Site">
            <select
              className="input"
              value={selectedSiteId}
              onChange={(event) => setWorkSiteId(event.target.value)}
              disabled={options.loading || !options.data}
              required
            >
              <option value="">Select a site</option>
              {options.data?.sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </select>
          </FormField>
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <Text as="h2" variant="subheading">
            Add site location
          </Text>
          <form className="mt-3 flex flex-col gap-3" onSubmit={submitLocation}>
            <FormField label="Tower">
              <Input
                value={tower}
                onChange={(event) => setTower(event.target.value)}
                maxLength={80}
              />
            </FormField>
            <FormField label="Floor">
              <Input
                value={floor}
                onChange={(event) => setFloor(event.target.value)}
                maxLength={80}
              />
            </FormField>
            <FormField label="Zone">
              <Input
                value={zone}
                onChange={(event) => setZone(event.target.value)}
                maxLength={80}
              />
            </FormField>
            <Button
              type="submit"
              disabled={
                busy || !selectedSiteId || ![tower, floor, zone].some((value) => value.trim())
              }
            >
              {busy ? 'Saving…' : 'Add location'}
            </Button>
          </form>
          <ul className="mt-4 divide-y divide-line">
            {(options.data?.locations ?? []).map((location) => (
              <li key={location.id} className="py-2 text-caption">
                {location.label}
              </li>
            ))}
            {options.data?.locations.length === 0 && (
              <li className="py-2 text-caption text-foreground-muted">No locations defined.</li>
            )}
          </ul>
        </Card>
        <Card>
          <Text as="h2" variant="subheading">
            Add WBS activity
          </Text>
          <form className="mt-3 flex flex-col gap-3" onSubmit={submitActivity}>
            <FormField label="Activity code">
              <Input
                value={code}
                onChange={(event) => setCode(event.target.value)}
                maxLength={40}
                required
              />
            </FormField>
            <FormField label="Activity name">
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={160}
                required
              />
            </FormField>
            <FormField label="WBS reference">
              <Input
                value={wbsRef}
                onChange={(event) => setWbsRef(event.target.value)}
                maxLength={80}
              />
            </FormField>
            <FormField label="Unit of measure">
              <Input
                value={uom}
                onChange={(event) => setUom(event.target.value)}
                maxLength={30}
                required
              />
            </FormField>
            <Button
              type="submit"
              disabled={busy || !selectedProjectId || !code.trim() || !name.trim() || !uom.trim()}
            >
              {busy ? 'Saving…' : 'Add activity'}
            </Button>
          </form>
          <ul className="mt-4 divide-y divide-line">
            {(options.data?.activities ?? []).map((activity) => (
              <li key={activity.id} className="py-2 text-caption">
                {activity.code} · {activity.name} ({activity.uom})
              </li>
            ))}
            {options.data?.activities.length === 0 && (
              <li className="py-2 text-caption text-foreground-muted">No activities defined.</li>
            )}
          </ul>
        </Card>
      </div>
      <Card>
        <Text as="h2" variant="subheading">
          Crew default activity &amp; location
        </Text>
        <Text as="p" variant="caption" tone="muted" className="mt-1">
          Set each worker&apos;s default WBS activity and location so Daily and Bulk attendance
          pre-fill automatically.
        </Text>
        <form className="mt-3 grid gap-3 md:grid-cols-3" onSubmit={submitAllocationDefaults}>
          <FormField label="Allocated worker">
            <select
              className="input"
              value={allocWorkerId}
              disabled={!selectedSiteId || workers.length === 0}
              onChange={(event) => {
                const picked = workers.find((w) => w.worker_id === event.target.value)
                setAllocWorkerId(event.target.value)
                setDefaultActivityId(picked?.default_activity_id ?? '')
                setDefaultLocationId(picked?.default_location_id ?? '')
              }}
              required
            >
              <option value="">
                {workers.length === 0 ? 'No allocated workers at site' : 'Select worker'}
              </option>
              {workers.map((worker) => (
                <option key={worker.allocation_id} value={worker.worker_id}>
                  {worker.full_name} · {worker.trade_name}
                  {worker.default_activity_name ? ` (${worker.default_activity_name})` : ''}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Default WBS activity">
            <select
              className="input"
              value={defaultActivityId}
              disabled={!selectedAllocWorker}
              onChange={(event) => setDefaultActivityId(event.target.value)}
            >
              <option value="">None</option>
              {(options.data?.activities ?? []).map((activity) => (
                <option key={activity.id} value={activity.id}>
                  {activity.code} · {activity.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Default location">
            <select
              className="input"
              value={defaultLocationId}
              disabled={!selectedAllocWorker}
              onChange={(event) => setDefaultLocationId(event.target.value)}
            >
              <option value="">None</option>
              {(options.data?.locations ?? []).map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.label}
                </option>
              ))}
            </select>
          </FormField>
          <div className="md:col-span-3">
            <Button type="submit" disabled={busy || !selectedAllocWorker}>
              {busy ? 'Saving…' : 'Save worker defaults'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}

function ErrorState({ error }: { error: unknown }) {
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
      {errorMessage(error)}
    </p>
  )
}
