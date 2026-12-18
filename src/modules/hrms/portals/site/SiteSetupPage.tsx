import { useState, type FormEvent } from 'react'
import { Layers, MapPin } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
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
  loadSiteActivities,
  loadSiteAttendanceOptions,
  loadSiteLocations,
  loadSiteScope,
  updateAllocationDefaults,
} from './api'
import { PageShimmer } from '../../TableShimmer'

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
  const locationsList = useAsync(
    `hrms:site:locations:${revision}:${selectedSiteId}`,
    () => loadSiteLocations(selectedSiteId),
    { enabled: Boolean(selectedSiteId) },
  )
  const activitiesList = useAsync(
    `hrms:site:activities:${revision}:${selectedProjectId}`,
    () => loadSiteActivities(selectedProjectId),
    { enabled: Boolean(selectedProjectId) },
  )

  if (scope.error !== undefined) return <ErrorState error={scope.error} />
  if (!scope.data) return <PageShimmer label="Loading site access" header variant="form" rows={4} />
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
  const definedLocations = locationsList.data ?? []
  const definedActivities = activitiesList.data ?? []
  const selectedSiteName =
    options.data?.sites.find((site) => site.id === selectedSiteId)?.name ?? 'Selected site'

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
          <div className="flex items-center gap-2">
            <MapPin size={18} className="text-brand" />
            <Text as="h2" variant="subheading">
              Add site location
            </Text>
          </div>
          <Text as="p" variant="caption" tone="muted" className="mt-1">
            Specify at least one of Tower, Floor, or Zone inside {selectedSiteName}.
          </Text>
          <form className="mt-3 grid gap-3 sm:grid-cols-3" onSubmit={submitLocation}>
            <FormField label="Tower">
              <Input
                value={tower}
                placeholder="e.g. Tower A"
                onChange={(event) => setTower(event.target.value)}
                maxLength={60}
              />
            </FormField>
            <FormField label="Floor">
              <Input
                value={floor}
                placeholder="e.g. 2nd Floor"
                onChange={(event) => setFloor(event.target.value)}
                maxLength={60}
              />
            </FormField>
            <FormField label="Zone">
              <Input
                value={zone}
                placeholder="e.g. North Wing"
                onChange={(event) => setZone(event.target.value)}
                maxLength={60}
              />
            </FormField>
            <div className="sm:col-span-3">
              <Button
                type="submit"
                disabled={
                  busy || !selectedSiteId || ![tower, floor, zone].some((value) => value.trim())
                }
              >
                {busy ? 'Saving…' : 'Add location'}
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          <div className="flex items-center gap-2">
            <Layers size={18} className="text-brand" />
            <Text as="h2" variant="subheading">
              Add WBS activity
            </Text>
          </div>
          <Text as="p" variant="caption" tone="muted" className="mt-1">
            Define work packages for attendance tagging and daily physical progress logs.
          </Text>
          <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={submitActivity}>
            <FormField label="Activity code">
              <Input
                value={code}
                placeholder="e.g. EXC-01"
                onChange={(event) => setCode(event.target.value)}
                maxLength={30}
                required
              />
            </FormField>
            <FormField label="Unit of measure">
              <Input
                value={uom}
                placeholder="e.g. m3, sqm, MT"
                onChange={(event) => setUom(event.target.value)}
                maxLength={20}
                required
              />
            </FormField>
            <FormField label="Activity name">
              <Input
                value={name}
                placeholder="e.g. Foundation Excavation"
                onChange={(event) => setName(event.target.value)}
                maxLength={150}
                required
              />
            </FormField>
            <FormField label="WBS reference">
              <Input
                value={wbsRef}
                placeholder="e.g. WBS-1.2.1 (optional)"
                onChange={(event) => setWbsRef(event.target.value)}
                maxLength={60}
              />
            </FormField>
            <div className="sm:col-span-2">
              <Button
                type="submit"
                disabled={busy || !selectedProjectId || !code.trim() || !name.trim() || !uom.trim()}
              >
                {busy ? 'Saving…' : 'Add activity'}
              </Button>
            </div>
          </form>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card padded={false}>
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div>
              <Text as="h3" variant="subheading">
                Defined site locations
              </Text>
              <Text as="p" variant="caption" tone="muted">
                {selectedSiteId ? selectedSiteName : 'Choose a site above'}
              </Text>
            </div>
            <Badge tone="info">{definedLocations.length}</Badge>
          </div>
          {!selectedSiteId ? (
            <p className="px-4 py-6 text-caption text-foreground-muted">
              Select a site above to view its locations.
            </p>
          ) : definedLocations.length === 0 ? (
            <p className="px-4 py-6 text-caption text-foreground-muted">
              No locations defined for {selectedSiteName} yet.
            </p>
          ) : (
            <div className="max-h-[280px] overflow-auto">
              <table className="w-full text-left text-caption">
                <thead className="sticky top-0 bg-canvas text-foreground-muted">
                  <tr>
                    <th className="px-4 py-2 font-medium">Tower</th>
                    <th className="px-4 py-2 font-medium">Floor</th>
                    <th className="px-4 py-2 font-medium">Zone</th>
                    <th className="px-4 py-2 font-medium">Label</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {definedLocations.map((location) => (
                    <tr key={location.id}>
                      <td className="px-4 py-2.5 text-foreground-ink">
                        {location.tower ?? <span className="text-foreground-muted">—</span>}
                      </td>
                      <td className="px-4 py-2.5 text-foreground-ink">
                        {location.floor ?? <span className="text-foreground-muted">—</span>}
                      </td>
                      <td className="px-4 py-2.5 text-foreground-ink">
                        {location.zone ?? <span className="text-foreground-muted">—</span>}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone="neutral">{location.label}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card padded={false}>
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div>
              <Text as="h3" variant="subheading">
                Defined WBS activities
              </Text>
              <Text as="p" variant="caption" tone="muted">
                Project activity master for attendance &amp; progress
              </Text>
            </div>
            <Badge tone="info">{definedActivities.length}</Badge>
          </div>
          {definedActivities.length === 0 ? (
            <p className="px-4 py-6 text-caption text-foreground-muted">
              No WBS activities defined for this project yet.
            </p>
          ) : (
            <div className="max-h-[280px] overflow-auto">
              <table className="w-full text-left text-caption">
                <thead className="sticky top-0 bg-canvas text-foreground-muted">
                  <tr>
                    <th className="px-4 py-2 font-medium">Code</th>
                    <th className="px-4 py-2 font-medium">Activity name</th>
                    <th className="px-4 py-2 font-medium">WBS ref</th>
                    <th className="px-4 py-2 font-medium">UOM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {definedActivities.map((activity) => (
                    <tr key={activity.id}>
                      <td className="px-4 py-2.5 font-medium text-foreground-ink">
                        {activity.code}
                      </td>
                      <td className="px-4 py-2.5 text-foreground-ink">{activity.name}</td>
                      <td className="px-4 py-2.5 text-foreground-muted">
                        {activity.wbs_ref ?? '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone="neutral">{activity.uom ?? 'unit'}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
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
