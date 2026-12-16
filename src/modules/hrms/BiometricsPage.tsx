import { useState } from 'react'
import { CheckCircle2, Fingerprint, KeyRound, Plus, RefreshCw, Users } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CopyButton,
  DataTable,
  Drawer,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Text,
  useToast,
  type Column,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { fmtDayTime, toLocalMinute } from '@shared/utils/format'
import {
  createDevice,
  enrol,
  loadDevices,
  loadEnrolments,
  loadWorkSites,
  removeEnrolment,
  rotateDeviceKey,
  updateDevice,
  type Device,
  type DeviceWithKey,
} from './api'
import {
  createSyncBatch,
  listSyncBatches,
  reconcileSyncBatch,
  type BatchStatus,
  type BiometricSyncBatch,
} from './hrmsApi'
import { Gate, IdSelect, Problem } from './ui'
import { useEmployeeOptions, useRevision } from './helpers'

export default function BiometricsPage() {
  return (
    <Gate permission="hrms:view">
      <Biometrics />
    </Gate>
  )
}

/** Where a device sends its punches, shown beside the key it was given. */
const PUSH_PATH = '/api/v1/hrms/device/punches'

const BATCH_TONE = { success: 'success', partial: 'warning', failed: 'danger' } as const

function Biometrics() {
  const canManage = useCan('hrms:biometrics')
  const toast = useToast()
  const [revision, bump] = useRevision()
  const [adding, setAdding] = useState(false)
  const [recordingBatch, setRecordingBatch] = useState(false)
  const [enrolling, setEnrolling] = useState<Device | null>(null)
  const [rotating, setRotating] = useState<Device | null>(null)
  const [shown, setShown] = useState<DeviceWithKey | null>(null)
  const [error, setError] = useState<string>()
  const devices = useAsync(`hrms:devices:${revision}`, loadDevices)
  const batches = useAsync(`hrms:batches:${revision}`, () =>
    listSyncBatches()
      .then((r) => r.items)
      .catch(() => [] as BiometricSyncBatch[]),
  )
  const list = devices.data ?? []
  const batchList = batches.data ?? []
  const online = list.filter((d) => d.status === 'active' && d.online).length
  const enrolled = list.reduce((sum, d) => sum + d.enrolled, 0)
  const totalReceived = batchList.reduce((sum, b) => sum + b.received_count, 0)
  const totalProcessed = batchList.reduce((sum, b) => sum + b.processed_count, 0)
  const totalFailed = batchList.reduce((sum, b) => sum + b.failed_count, 0)

  const reconcile = async (batchId: string) => {
    setError(undefined)
    try {
      await reconcileSyncBatch(batchId)
      toast('Sync batch marked reconciled')
      bump()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  const toggle = async (device: Device) => {
    setError(undefined)
    try {
      await updateDevice(device.id, { status: device.status === 'active' ? 'disabled' : 'active' })
      toast(device.status === 'active' ? 'Device disabled' : 'Device enabled')
      bump()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  const columns: Column<Device>[] = [
    {
      id: 'name',
      header: 'Device',
      width: 230,
      render: (d) => (
        <span>
          <span className="block text-subheading">{d.name}</span>
          <span className="block text-caption text-foreground-muted">
            {[d.vendor, d.serial_number].filter(Boolean).join(' · ')}
          </span>
        </span>
      ),
    },
    { id: 'site', header: 'Site', width: 160, render: (d) => d.work_site_name },
    {
      id: 'status',
      header: 'Status',
      width: 130,
      render: (d) =>
        d.status === 'disabled' ? (
          <Badge tone="neutral">Disabled</Badge>
        ) : d.online ? (
          <Badge tone="success">Online</Badge>
        ) : (
          <Badge tone="warning">No signal</Badge>
        ),
    },
    {
      id: 'seen',
      header: 'Last heard',
      width: 140,
      render: (d) => (d.last_seen_at ? fmtDayTime(toLocalMinute(d.last_seen_at)) : 'Never'),
    },
    { id: 'enrolled', header: 'People', width: 80, render: (d) => d.enrolled },
    { id: 'key', header: 'Key', width: 100, render: (d) => `…${d.key_last4}` },
    {
      id: 'actions',
      header: '',
      width: 300,
      render: (d) => (
        <span className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setEnrolling(d)}>
            <Users size={14} className="mr-1" />
            People
          </Button>
          {canManage && (
            <>
              <Button size="sm" onClick={() => setRotating(d)}>
                <KeyRound size={14} className="mr-1" />
                New key
              </Button>
              <Button size="sm" onClick={() => void toggle(d)}>
                {d.status === 'active' ? 'Disable' : 'Enable'}
              </Button>
            </>
          )}
        </span>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Workforce & site operations"
        title="Biometrics"
        hideTitle
        subtitle="Fingerprint and face devices at your sites. Their punches land in the same attendance as QR check-ins."
        kpis={[
          { label: 'Devices', value: String(list.length), info: `${online} online (24h)` },
          {
            label: 'People enrolled',
            value: String(enrolled),
            info: 'Total employee and worker mappings across devices',
          },
          {
            label: 'Sync batches',
            value: `${totalProcessed} / ${totalReceived}`,
            info: `Processed / received punches · ${totalFailed} failed punches`,
          },
        ]}
        actions={
          canManage && (
            <>
              {list.length > 0 && (
                <Button onClick={() => setRecordingBatch(true)}>
                  <Plus size={15} className="mr-1.5" />
                  Record sync batch
                </Button>
              )}
              <Button variant="primary" onClick={() => setAdding(true)}>
                <Plus size={15} className="mr-1.5" />
                Add device
              </Button>
            </>
          )
        }
      />
      {(error || devices.error !== undefined) && (
        <Problem>{error ?? errorMessage(devices.error)}</Problem>
      )}
      {!devices.loading && list.length === 0 && devices.error === undefined ? (
        <EmptyState
          icon={<Fingerprint size={28} />}
          title="No devices yet"
          description="Register a device for a site. It gets a key to push punches with."
        />
      ) : (
        <Card padded={false}>
          <DataTable columns={columns} rows={list} rowKey={(d) => d.id} />
        </Card>
      )}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Text as="h2" variant="cardTitle">
              Recent sync batches
            </Text>
            <Text variant="caption" tone="muted">
              Received {totalReceived} · Processed {totalProcessed} · Failed {totalFailed}
            </Text>
          </div>
          {canManage && list.length > 0 && (
            <Button size="sm" onClick={() => setRecordingBatch(true)}>
              <Plus size={14} className="mr-1" />
              Record sync batch
            </Button>
          )}
        </div>
        {batchList.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-control border border-dashed border-line py-5 text-center">
            <RefreshCw size={20} className="text-foreground-muted" aria-hidden="true" />
            <Text variant="body" className="mt-1.5 font-medium">
              No manual sync batches recorded yet
            </Text>
            <Text variant="caption" tone="muted">
              Record device import batches here for failed punch review and reconciliation.
            </Text>
          </div>
        ) : (
          <ul aria-label="Recent sync batches" className="mt-3 divide-y divide-line">
            {batchList.map((b) => {
              const devName = list.find((d) => d.id === b.device_id)?.name ?? 'Device'
              return (
                <li
                  key={b.id}
                  className="flex flex-col justify-between gap-2 py-2.5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={BATCH_TONE[b.status as BatchStatus] ?? 'neutral'}>
                        {b.status}
                      </Badge>
                      <Text variant="subheading">{b.batch_code}</Text>
                      <Text variant="caption" tone="muted">
                        {devName} · {fmtDayTime(toLocalMinute(b.synced_at))}
                      </Text>
                    </div>
                    <Text variant="caption" tone="muted">
                      {b.processed_count}/{b.received_count} processed · {b.failed_count} failed
                      {b.error_summary ? ` — ${b.error_summary}` : ''}
                    </Text>
                  </div>
                  <div className="shrink-0">
                    {b.reconciled ? (
                      <Badge tone="success">
                        <CheckCircle2 size={12} className="mr-1 inline" />
                        Reconciled
                      </Badge>
                    ) : (
                      canManage && (
                        <Button size="sm" onClick={() => void reconcile(b.id)}>
                          <RefreshCw size={13} className="mr-1" />
                          Reconcile
                        </Button>
                      )
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <Card>
        <Text as="h2" variant="cardTitle">
          How a device connects
        </Text>
        <Text variant="body" tone="muted" className="mt-1">
          The device&apos;s software sends what its readers saw to{' '}
          <code className="rounded bg-neutral-soft px-1">POST {PUSH_PATH}</code> with the header{' '}
          <code className="rounded bg-neutral-soft px-1">X-Device-Key</code>, as{' '}
          <code className="rounded bg-neutral-soft px-1">
            {'{"punches":[{"device_user_code":"17","punched_at":"2026-12-03T09:02:00+05:30"}]}'}
          </code>
          . Each punch checks the person in, or out when they are already in; sending one twice
          changes nothing. Enrol a person first, so the server knows who code 17 is.
        </Text>
      </Card>

      {adding && (
        <AddDevice
          onClose={() => setAdding(false)}
          onCreated={(device) => {
            setAdding(false)
            setShown(device)
            bump()
          }}
        />
      )}
      {enrolling && (
        <EnrolDrawer
          key={enrolling.id}
          device={enrolling}
          canManage={canManage}
          onClose={() => setEnrolling(null)}
          onDone={bump}
        />
      )}
      {rotating && (
        <RotateKey
          device={rotating}
          onClose={() => setRotating(null)}
          onRotated={(device) => {
            setRotating(null)
            setShown(device)
            bump()
          }}
        />
      )}
      {shown && <ShowKey device={shown} onClose={() => setShown(null)} />}
      {recordingBatch && (
        <RecordSyncBatch
          devices={list}
          onClose={() => setRecordingBatch(false)}
          onSaved={() => {
            setRecordingBatch(false)
            bump()
          }}
        />
      )}
    </div>
  )
}

function RecordSyncBatch({
  devices,
  onClose,
  onSaved,
}: {
  devices: Device[]
  onClose: () => void
  onSaved: () => void
}) {
  const [deviceId, setDeviceId] = useState(devices[0]?.id ?? '')
  const [batchCode, setBatchCode] = useState('')
  const [received, setReceived] = useState('0')
  const [processed, setProcessed] = useState('0')
  const [failed, setFailed] = useState('0')
  const [summary, setSummary] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const toast = useToast()

  const save = async () => {
    setSaving(true)
    setError(undefined)
    try {
      await createSyncBatch({
        device_id: deviceId,
        batch_code: batchCode.trim(),
        received_count: Number(received || '0'),
        processed_count: Number(processed || '0'),
        failed_count: Number(failed || '0'),
        ...(summary.trim() ? { error_summary: summary.trim() } : {}),
      })
      toast('Sync batch recorded')
      onSaved()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record biometric sync batch"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={saving || !deviceId || !batchCode.trim()}
            onClick={() => void save()}
          >
            Save batch
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {error && <Problem>{error}</Problem>}
        <IdSelect
          label="Device"
          value={deviceId}
          onChange={setDeviceId}
          options={devices.map((d) => ({ id: d.id, label: d.name }))}
        />
        <FormField label="Batch code" required>
          <Input
            aria-label="Batch code"
            placeholder="e.g. SYNC-20261203-01"
            value={batchCode}
            onChange={(e) => setBatchCode(e.target.value)}
          />
        </FormField>
        <div className="grid grid-cols-3 gap-3">
          <FormField label="Received">
            <Input
              aria-label="Received count"
              type="number"
              min={0}
              value={received}
              onChange={(e) => setReceived(e.target.value)}
            />
          </FormField>
          <FormField label="Processed">
            <Input
              aria-label="Processed count"
              type="number"
              min={0}
              value={processed}
              onChange={(e) => setProcessed(e.target.value)}
            />
          </FormField>
          <FormField label="Failed">
            <Input
              aria-label="Failed count"
              type="number"
              min={0}
              value={failed}
              onChange={(e) => setFailed(e.target.value)}
            />
          </FormField>
        </div>
        <FormField label="Error summary">
          <Input
            aria-label="Error summary"
            placeholder="Optional failed punch note"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
        </FormField>
      </div>
    </Modal>
  )
}

function AddDevice({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: (device: DeviceWithKey) => void
}) {
  const sites = useAsync('hrms:sites:devices', loadWorkSites)
  const [siteId, setSiteId] = useState('')
  const [name, setName] = useState('')
  const [vendor, setVendor] = useState('')
  const [serial, setSerial] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const valid = siteId !== '' && name.trim() !== '' && serial.trim().length >= 3

  const save = async () => {
    setSaving(true)
    setError(undefined)
    try {
      onCreated(
        await createDevice({
          work_site_id: siteId,
          name: name.trim(),
          serial_number: serial.trim(),
          ...(vendor.trim() ? { vendor: vendor.trim() } : {}),
        }),
      )
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title="Add a device"
      closeOnBackdrop={!saving}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid || saving} onClick={save}>
            {saving ? 'Adding…' : 'Add device'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <Problem>{error}</Problem>}
        <FormField label="Site" required>
          <IdSelect
            label="Site"
            value={siteId}
            onChange={setSiteId}
            options={(sites.data ?? [])
              .filter((s) => s.is_active)
              .map((s) => ({ id: s.id, label: `${s.name} · ${s.project_name}` }))}
            empty="Choose a site"
          />
        </FormField>
        <FormField label="Name" required>
          <Input
            value={name}
            maxLength={120}
            placeholder="Gate reader"
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField label="Vendor">
          <Input value={vendor} maxLength={80} onChange={(e) => setVendor(e.target.value)} />
        </FormField>
        <FormField label="Serial number" required>
          <Input value={serial} maxLength={80} onChange={(e) => setSerial(e.target.value)} />
        </FormField>
      </div>
    </Drawer>
  )
}

/** The key is shown once: after this it cannot be read again, only replaced. */
function ShowKey({ device, onClose }: { device: DeviceWithKey; onClose: () => void }) {
  return (
    <Modal
      open
      onClose={onClose}
      closeOnBackdrop={false}
      title={`Key for ${device.name}`}
      subtitle="Copy it now. It is not shown again."
      footer={
        <Button variant="primary" onClick={onClose}>
          I have copied it
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 rounded-control border border-line bg-canvas p-3">
          <code aria-label="Device key" className="min-w-0 flex-1 break-all text-body">
            {device.api_key}
          </code>
          <CopyButton value={device.api_key} label="Copy key" />
        </div>
        <p className="text-caption text-foreground-muted">
          Put it in the device&apos;s software as the <b>X-Device-Key</b> header.
        </p>
      </div>
    </Modal>
  )
}

function RotateKey({
  device,
  onClose,
  onRotated,
}: {
  device: Device
  onClose: () => void
  onRotated: (device: DeviceWithKey) => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const replace = async () => {
    setSaving(true)
    setError(undefined)
    try {
      onRotated(await rotateDeviceKey(device.id))
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }
  return (
    <Modal
      open
      onClose={onClose}
      closeOnBackdrop={!saving}
      title={`New key for ${device.name}`}
      footer={
        <>
          <Button onClick={onClose}>Keep the current key</Button>
          <Button variant="danger" disabled={saving} onClick={replace}>
            {saving ? 'Replacing…' : 'Replace key'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {error && <Problem>{error}</Problem>}
        <p className="text-body text-foreground-body">
          The device stops being accepted at once, until you put the new key in its software.
        </p>
      </div>
    </Modal>
  )
}

/** The people a device knows, by the code it uses for each. */
function EnrolDrawer({
  device,
  canManage,
  onClose,
  onDone,
}: {
  device: Device
  canManage: boolean
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const [revision, bump] = useRevision()
  const people = useEmployeeOptions()
  const enrolled = useAsync(`hrms:enrolments:${device.id}:${revision}`, () =>
    loadEnrolments(device.id),
  )
  const rows = enrolled.data ?? []
  const [employeeId, setEmployeeId] = useState('')
  const [code, setCode] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const taken = new Set(rows.map((r) => r.employee_id))
  const valid = employeeId !== '' && code.trim() !== ''

  const add = async () => {
    setSaving(true)
    setError(undefined)
    try {
      await enrol({ device_id: device.id, employee_id: employeeId, device_user_code: code.trim() })
      toast('Person enrolled')
      setEmployeeId('')
      setCode('')
      bump()
      onDone()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }
  const remove = async (id: string) => {
    setError(undefined)
    try {
      await removeEnrolment(id)
      toast('Enrolment removed')
      bump()
      onDone()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={`People on ${device.name}`}
      subtitle="The code is the number the device itself uses for the person."
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <div className="flex flex-col gap-4">
        {error && <Problem>{error}</Problem>}
        {canManage && (
          <div className="flex flex-col gap-3 rounded-control border border-line bg-canvas p-3">
            <FormField label="Person">
              <IdSelect
                label="Person"
                value={employeeId}
                onChange={setEmployeeId}
                options={people.filter((p) => !taken.has(p.id))}
                empty="Choose a person"
              />
            </FormField>
            <FormField label="Device user code">
              <Input value={code} maxLength={40} onChange={(e) => setCode(e.target.value)} />
            </FormField>
            <div>
              <Button variant="primary" disabled={!valid || saving} onClick={add}>
                {saving ? 'Enrolling…' : 'Enrol'}
              </Button>
            </div>
          </div>
        )}
        {rows.length === 0 ? (
          <EmptyState title="No one is enrolled on this device" />
        ) : (
          <ul aria-label="Enrolled people" className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  <span className="block text-subheading">{r.employee_name}</span>
                  <span className="block text-caption text-foreground-muted">
                    {r.employee_code} · code {r.device_user_code}
                  </span>
                </span>
                {canManage && (
                  <Button
                    size="sm"
                    variant="danger"
                    aria-label={`Remove ${r.employee_name}`}
                    onClick={() => void remove(r.id)}
                  >
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Drawer>
  )
}
