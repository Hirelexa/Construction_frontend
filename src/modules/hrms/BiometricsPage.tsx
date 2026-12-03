import { useState } from 'react'
import { Fingerprint, KeyRound, Plus, Users } from 'lucide-react'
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

function Biometrics() {
  const canManage = useCan('hrms:biometrics')
  const toast = useToast()
  const [revision, bump] = useRevision()
  const [adding, setAdding] = useState(false)
  const [enrolling, setEnrolling] = useState<Device | null>(null)
  const [rotating, setRotating] = useState<Device | null>(null)
  const [shown, setShown] = useState<DeviceWithKey | null>(null)
  const [error, setError] = useState<string>()
  const devices = useAsync(`hrms:devices:${revision}`, loadDevices)
  const list = devices.data ?? []
  const online = list.filter((d) => d.status === 'active' && d.online).length
  const enrolled = list.reduce((sum, d) => sum + d.enrolled, 0)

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
        subtitle="Fingerprint and face devices at your sites. Their punches land in the same attendance as QR check-ins."
        kpis={[
          { label: 'Devices', value: String(list.length) },
          { label: 'Online', value: String(online), note: 'Heard from in the last 24 hours' },
          { label: 'People enrolled', value: String(enrolled) },
        ]}
        actions={
          canManage && (
            <Button variant="primary" onClick={() => setAdding(true)}>
              <Plus size={15} className="mr-1.5" />
              Add device
            </Button>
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
    </div>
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
