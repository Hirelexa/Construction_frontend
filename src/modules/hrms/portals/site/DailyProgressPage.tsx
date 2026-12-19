import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Camera, Download } from 'lucide-react'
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
  Textarea,
  useToast,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import {
  createSiteProgress,
  downloadProgressPhoto,
  loadSiteAttendanceOptions,
  loadSiteProgress,
  loadSiteScope,
  uploadProgressPhoto,
} from './api'
import { localDate } from './today'
import { ListShimmer, PageShimmer, PanelShimmer } from '../../TableShimmer'

export default function DailyProgressPage() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const [projectId, setProjectId] = useState('')
  const [workSiteId, setWorkSiteId] = useState('')
  const [workDate, setWorkDate] = useState(localDate)
  const [activityId, setActivityId] = useState('')
  const [locationId, setLocationId] = useState('')
  const [plannedQty, setPlannedQty] = useState('')
  const [completedQty, setCompletedQty] = useState('')
  const [delayReason, setDelayReason] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploadingId, setUploadingId] = useState<string | null>(null)

  const scope = useAsync('hrms:site:scope', loadSiteScope)
  const assignments = scope.data?.assignments ?? []
  const projects = [
    ...new Map(assignments.map((assignment) => [assignment.project_id, assignment])).values(),
  ]
  const selectedProjectId = projectId || projects[0]?.project_id || ''
  const specificAssignment = assignments.find(
    (assignment) => assignment.project_id === selectedProjectId && assignment.site_id,
  )
  const selectedSiteId = workSiteId || specificAssignment?.site_id || ''

  const options = useAsync(
    `hrms:site:progress-options:${selectedProjectId}:${workDate}:${selectedSiteId}`,
    () => loadSiteAttendanceOptions(selectedProjectId, workDate, selectedSiteId || undefined),
    { enabled: Boolean(selectedProjectId) },
  )

  const progress = useAsync(
    `hrms:site:progress:${revision}:${selectedProjectId}:${selectedSiteId}:${workDate}`,
    () =>
      loadSiteProgress({
        project_id: selectedProjectId,
        work_site_id: selectedSiteId || undefined,
        from: workDate,
        to: workDate,
      }),
    { enabled: Boolean(selectedProjectId) },
  )

  if (scope.error !== undefined) return <ErrorState error={scope.error} />
  if (!scope.data) return <PageShimmer label="Loading site access" header variant="form" rows={4} />
  if (assignments.length === 0) {
    return (
      <EmptyState
        title="No active site assignments"
        description="Ask HR to assign you to a project or site before logging daily physical progress."
      />
    )
  }
  if (options.error !== undefined) return <ErrorState error={options.error} />

  const activities = options.data?.activities ?? []
  const locations = options.data?.locations ?? []
  const selectedActivity = activities.find((item) => item.id === activityId)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedSiteId || !activityId) return
    setBusy(true)
    try {
      await createSiteProgress({
        project_id: selectedProjectId,
        work_site_id: selectedSiteId,
        location_id: locationId || null,
        activity_id: activityId,
        work_date: workDate,
        planned_qty: plannedQty,
        completed_qty: completedQty,
        delay_reason: delayReason.trim() || null,
        notes: notes.trim() || null,
      })
      setPlannedQty('')
      setCompletedQty('')
      setDelayReason('')
      setNotes('')
      setRevision((value) => value + 1)
      toast('Daily physical progress recorded.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const handlePhotoUpload = async (progressId: string, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploadingId(progressId)
    try {
      await uploadProgressPhoto(progressId, file)
      setRevision((value) => value + 1)
      toast('Site photo uploaded.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setUploadingId(null)
    }
  }

  const handlePhotoDownload = async (progressId: string, key: string) => {
    try {
      await downloadProgressPhoto(progressId, key)
    } catch (error) {
      toast(errorMessage(error))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Site operations"
        title="Daily physical progress"
        subtitle="Record WBS activity quantities, capture labour-hour snapshots, and attach site progress photos."
      />

      <Card>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={submit}>
          <FormField label="Project">
            <select
              className="input"
              value={selectedProjectId}
              onChange={(event) => {
                setProjectId(event.target.value)
                setWorkSiteId('')
                setActivityId('')
                setLocationId('')
              }}
              required
            >
              {projects.map((project) => (
                <option key={project.project_id} value={project.project_id}>
                  {project.project_code} · {project.project_name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Work date">
            <Input
              type="date"
              value={workDate}
              max={localDate()}
              onChange={(event) => setWorkDate(event.target.value)}
              required
            />
          </FormField>

          {options.loading || !options.data ? (
            <div className="md:col-span-2">
              <PanelShimmer label="Loading site options" lines={2} bordered={false} />
            </div>
          ) : (
            <>
              <FormField label="Site">
                <select
                  className="input"
                  value={selectedSiteId}
                  onChange={(event) => {
                    setWorkSiteId(event.target.value)
                    setLocationId('')
                  }}
                  required
                >
                  <option value="">Select a site</option>
                  {options.data.sites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.name}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="WBS activity">
                <select
                  className="input"
                  value={activityId}
                  onChange={(event) => setActivityId(event.target.value)}
                  disabled={!selectedSiteId || activities.length === 0}
                  required
                >
                  <option value="">
                    {activities.length === 0
                      ? 'Add WBS activities in Site setup'
                      : 'Select activity'}
                  </option>
                  {activities.map((activity) => (
                    <option key={activity.id} value={activity.id}>
                      {activity.code} · {activity.name} ({activity.uom})
                    </option>
                  ))}
                </select>
              </FormField>
              {locations.length > 0 && (
                <FormField label="Location (optional)">
                  <select
                    className="input"
                    value={locationId}
                    onChange={(event) => setLocationId(event.target.value)}
                  >
                    <option value="">Site-wide / unspecified</option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              )}
              <FormField
                label={`Planned quantity${selectedActivity?.uom ? ` (${selectedActivity.uom})` : ''}`}
              >
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  value={plannedQty}
                  onChange={(event) => setPlannedQty(event.target.value)}
                  required
                />
              </FormField>
              <FormField
                label={`Completed quantity${selectedActivity?.uom ? ` (${selectedActivity.uom})` : ''}`}
              >
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  value={completedQty}
                  onChange={(event) => setCompletedQty(event.target.value)}
                  required
                />
              </FormField>
              <FormField label="Delay reason (optional)">
                <Input
                  value={delayReason}
                  onChange={(event) => setDelayReason(event.target.value)}
                  maxLength={300}
                  placeholder="Material delay, weather, equipment…"
                />
              </FormField>
              <div className="md:col-span-2">
                <FormField label="Notes (optional)">
                  <Textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    maxLength={500}
                  />
                </FormField>
              </div>
              <div className="md:col-span-2">
                <Button
                  type="submit"
                  disabled={busy || !selectedSiteId || !activityId || !plannedQty || !completedQty}
                >
                  {busy ? 'Recording…' : 'Record daily progress'}
                </Button>
              </div>
            </>
          )}
        </form>
      </Card>

      <section className="flex flex-col gap-3">
        <Text as="h2" variant="subheading">
          Progress logs for {fmtDayYear(workDate)}
        </Text>
        {progress.error !== undefined ? (
          <ErrorState error={progress.error} />
        ) : progress.loading || !progress.data ? (
          <ListShimmer label="Loading progress logs" rows={3} />
        ) : progress.data.items.length === 0 ? (
          <EmptyState title="No physical progress logged for this date" />
        ) : (
          <div className="grid gap-3">
            {progress.data.items.map((item) => (
              <Card key={item.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <Text as="h3" variant="subheading">
                      {item.activity_code} · {item.activity_name}
                    </Text>
                    <Text as="p" variant="caption" tone="muted">
                      {item.work_site_name}
                      {item.location_label ? ` · ${item.location_label}` : ''} ·{' '}
                      {fmtDayYear(item.work_date)}
                    </Text>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="info">
                      {item.completed_qty} / {item.planned_qty} {item.uom}
                    </Badge>
                    <Badge tone="neutral">{item.labour_hours_snapshot} labour hrs</Badge>
                  </div>
                </div>
                {item.delay_reason && (
                  <Text as="p" variant="caption" className="mt-2 text-warning">
                    Delay: {item.delay_reason}
                  </Text>
                )}
                {item.notes && (
                  <Text as="p" variant="caption" tone="muted" className="mt-1">
                    {item.notes}
                  </Text>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                  {item.photo_keys.map((key, idx) => (
                    <Button
                      key={key}
                      size="sm"
                      type="button"
                      onClick={() => void handlePhotoDownload(item.id, key)}
                    >
                      <Download size={14} className="mr-1" />
                      Photo {idx + 1}
                    </Button>
                  ))}
                  {item.photo_keys.length < 5 && (
                    <label className="inline-flex cursor-pointer items-center rounded-control border border-line bg-surface px-3 py-1.5 text-caption font-medium text-foreground-body transition hover:border-brand/40">
                      <Camera size={14} className="mr-1.5" />
                      {uploadingId === item.id ? 'Uploading…' : 'Upload site photo'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg"
                        className="sr-only"
                        disabled={uploadingId === item.id}
                        onChange={(event) => void handlePhotoUpload(item.id, event)}
                      />
                    </label>
                  )}
                  <Text variant="caption" tone="muted">
                    {item.photo_keys.length} / 5 photos
                  </Text>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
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
