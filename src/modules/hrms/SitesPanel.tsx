import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Download, MapPin, Pencil, Plus, RefreshCw } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Drawer,
  EmptyState,
  FormField,
  Input,
  Modal,
  Text,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { createWorkSite, loadWorkSites, rotateSiteQr, updateWorkSite, type WorkSite } from './api'
import { IdSelect, Problem } from './ui'
import { scanUrl, useProjectOptions, useRevision } from './helpers'

function SiteQr({ site, size = 150 }: { site: WorkSite; size?: number }) {
  const [src, setSrc] = useState<string>()
  const token = site.qr_token
  useEffect(() => {
    if (!token) return
    let live = true
    void QRCode.toDataURL(scanUrl(token), {
      width: size * 2,
      margin: 2,
      color: { dark: '#111827', light: '#FFFFFF' },
    }).then((url) => live && setSrc(url))
    return () => {
      live = false
    }
  }, [token, size])
  if (!token) return null
  return src ? (
    <img
      src={src}
      alt={`QR code for ${site.name}`}
      width={size}
      height={size}
      className="rounded-control border border-line bg-white"
    />
  ) : (
    <div style={{ width: size, height: size }} className="rounded-control bg-neutral-soft" />
  )
}

async function downloadQr(site: WorkSite): Promise<void> {
  if (!site.qr_token) return
  const url = await QRCode.toDataURL(scanUrl(site.qr_token), {
    width: 1024,
    margin: 2,
    color: { dark: '#111827', light: '#FFFFFF' },
  })
  const a = document.createElement('a')
  a.href = url
  a.download = `${site.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-checkin-qr.png`
  a.click()
}

/** Where people check in: each site is a point on the map, a radius around it and a QR code. */
export default function SitesPanel() {
  const canManage = useCan('hrms:manage')
  const [revision, bump] = useRevision()
  const [editing, setEditing] = useState<WorkSite | 'new' | null>(null)
  const [replacing, setReplacing] = useState<WorkSite | null>(null)
  const sites = useAsync(`hrms:sites:${revision}`, loadWorkSites)
  const list = sites.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Text variant="body" tone="muted" className="max-w-[640px]">
          Print a site&apos;s QR code and put it at the gate. People scan it with their phone to
          check in or out; the server accepts the scan only within the radius you set.
        </Text>
        {canManage && (
          <Button variant="primary" onClick={() => setEditing('new')}>
            <Plus size={15} className="mr-1.5" />
            Add site
          </Button>
        )}
      </div>
      {sites.error !== undefined && <Problem>{errorMessage(sites.error)}</Problem>}
      {!sites.loading && list.length === 0 && sites.error === undefined ? (
        <EmptyState
          icon={<MapPin size={28} />}
          title="No sites yet"
          description="Add a site with its position on the map to start QR check-ins."
        />
      ) : (
        <ul aria-label="Sites" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((s) => (
            <li key={s.id}>
              <Card className="flex h-full gap-4">
                {canManage && <SiteQr site={s} />}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-subheading">{s.name}</span>
                    <Badge tone={s.is_active ? 'success' : 'neutral'}>
                      {s.is_active ? 'Active' : 'Off'}
                    </Badge>
                  </div>
                  <span className="text-caption text-foreground-muted">{s.project_name}</span>
                  <span className="text-caption text-foreground-body">
                    Within {s.radius_m} m of {Number(s.latitude).toFixed(4)},{' '}
                    {Number(s.longitude).toFixed(4)}
                  </span>
                  <span className="text-caption text-foreground-body">
                    {s.checked_in_now} checked in now
                  </span>
                  {canManage && (
                    <div className="mt-auto flex flex-wrap gap-2 pt-2">
                      <Button size="sm" aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}>
                        <Pencil size={14} />
                      </Button>
                      <Button
                        size="sm"
                        aria-label={`Download QR for ${s.name}`}
                        onClick={() => void downloadQr(s)}
                      >
                        <Download size={14} />
                      </Button>
                      <Button size="sm" onClick={() => setReplacing(s)}>
                        <RefreshCw size={14} className="mr-1" />
                        New code
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <SiteDrawer
          key={editing === 'new' ? 'new' : editing.id}
          site={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onDone={bump}
        />
      )}
      {replacing && (
        <ReplaceCode site={replacing} onClose={() => setReplacing(null)} onDone={bump} />
      )}
    </div>
  )
}

const LAT = /^-?\d{1,2}(\.\d{1,6})?$/
const LON = /^-?\d{1,3}(\.\d{1,6})?$/

function SiteDrawer({
  site,
  onClose,
  onDone,
}: {
  site: WorkSite | null
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const projects = useProjectOptions()
  const [projectId, setProjectId] = useState(site?.project_id ?? '')
  const [name, setName] = useState(site?.name ?? '')
  const [latitude, setLatitude] = useState(site?.latitude ?? '')
  const [longitude, setLongitude] = useState(site?.longitude ?? '')
  const [radius, setRadius] = useState(String(site?.radius_m ?? 100))
  const [active, setActive] = useState(site?.is_active ?? true)
  const [locating, setLocating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  const latBad = latitude !== '' && (!LAT.test(latitude) || Math.abs(Number(latitude)) > 90)
  const lonBad = longitude !== '' && (!LON.test(longitude) || Math.abs(Number(longitude)) > 180)
  const metres = Number(radius)
  const radiusBad = !Number.isInteger(metres) || metres < 10 || metres > 5000
  const valid =
    name.trim() !== '' &&
    projectId !== '' &&
    latitude !== '' &&
    longitude !== '' &&
    !latBad &&
    !lonBad &&
    !radiusBad

  const useMyLocation = () => {
    if (!('geolocation' in navigator)) {
      setError('This browser cannot tell where you are. Type the position in.')
      return
    }
    setLocating(true)
    setError(undefined)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6))
        setLongitude(pos.coords.longitude.toFixed(6))
        setLocating(false)
      },
      () => {
        setError('Could not get your position. Allow location access, or type it in.')
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  const save = async () => {
    setSaving(true)
    setError(undefined)
    try {
      const body = {
        name: name.trim(),
        latitude,
        longitude,
        radius_m: metres,
      }
      if (site) await updateWorkSite(site.id, { ...body, is_active: active })
      else await createWorkSite({ ...body, project_id: projectId })
      toast(site ? 'Site saved' : 'Site added')
      onDone()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={site ? `Edit ${site.name}` : 'Add a site'}
      closeOnBackdrop={!saving}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid || saving} onClick={save}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <Problem>{error}</Problem>}
        <FormField label="Project" required>
          <IdSelect
            label="Project"
            value={projectId}
            onChange={setProjectId}
            options={projects}
            empty="Choose a project"
            disabled={site !== null}
          />
        </FormField>
        <FormField label="Site name" required>
          <Input
            value={name}
            maxLength={120}
            placeholder="Main gate"
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Latitude" required error={latBad ? 'From -90 to 90' : undefined}>
            <Input
              inputMode="decimal"
              value={latitude}
              aria-invalid={latBad}
              onChange={(e) => setLatitude(e.target.value)}
            />
          </FormField>
          <FormField label="Longitude" required error={lonBad ? 'From -180 to 180' : undefined}>
            <Input
              inputMode="decimal"
              value={longitude}
              aria-invalid={lonBad}
              onChange={(e) => setLongitude(e.target.value)}
            />
          </FormField>
        </div>
        <div>
          <Button disabled={locating} onClick={useMyLocation}>
            <MapPin size={14} className="mr-1.5" />
            {locating ? 'Finding you…' : 'Use my current location'}
          </Button>
          <p className="mt-1 text-caption text-foreground-muted">
            Stand at the gate and use this, or copy the position from a map.
          </p>
        </div>
        <FormField
          label="Radius in metres"
          required
          error={radiusBad ? 'From 10 to 5000 metres' : undefined}
        >
          <Input
            inputMode="numeric"
            value={radius}
            aria-invalid={radiusBad}
            onChange={(e) => setRadius(e.target.value)}
          />
        </FormField>
        {site && (
          <Checkbox
            label="This site accepts check-ins"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
          />
        )}
      </div>
    </Drawer>
  )
}

function ReplaceCode({
  site,
  onClose,
  onDone,
}: {
  site: WorkSite
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const replace = async () => {
    setSaving(true)
    setError(undefined)
    try {
      await rotateSiteQr(site.id)
      toast('New QR code ready. Print it again.')
      onDone()
      onClose()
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
      title={`New QR code for ${site.name}`}
      closeOnBackdrop={!saving}
      footer={
        <>
          <Button onClick={onClose}>Keep the current code</Button>
          <Button variant="danger" disabled={saving} onClick={replace}>
            {saving ? 'Replacing…' : 'Replace code'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {error && <Problem>{error}</Problem>}
        <p className="text-body text-foreground-body">
          The printed code stops working at once. Print the new one and put it up before people
          arrive.
        </p>
      </div>
    </Modal>
  )
}
