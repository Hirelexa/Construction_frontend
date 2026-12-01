import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import {
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  Trash2,
} from 'lucide-react'
import { Badge, Button, FormField, Input, Modal, Textarea, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import {
  captureFormUrl,
  createCaptureForm,
  deleteCaptureForm,
  updateCaptureForm,
  type CaptureForm,
} from './api'

export function QrImage({ url, size = 220 }: { url: string; size?: number }) {
  const [src, setSrc] = useState<string>('')
  useEffect(() => {
    let active = true
    void QRCode.toDataURL(url, {
      width: size * 2,
      margin: 2,
      color: { dark: '#111827', light: '#FFFFFF' },
    }).then((dataUrl) => {
      if (active) setSrc(dataUrl)
    })
    return () => {
      active = false
    }
  }, [url, size])

  if (!src) {
    return (
      <div
        style={{ width: size, height: size }}
        className="flex items-center justify-center rounded-card border border-line bg-canvas text-caption text-foreground-muted"
      >
        Generating QR…
      </div>
    )
  }
  return (
    <img
      src={src}
      alt={`QR code for ${url}`}
      width={size}
      height={size}
      className="rounded-card border border-line bg-white p-2 shadow-xs"
    />
  )
}

type ModalProps = {
  open: boolean
  projectId: string
  sourceId: string
  sourceName: string
  initialForm: CaptureForm | null
  canManage: boolean
  onClose: () => void
  onChanged: () => void
}

export default function CaptureFormModal(props: ModalProps) {
  if (!props.open) return null
  return (
    <CaptureFormDialog key={`${props.sourceId}:${props.initialForm?.id ?? 'new'}`} {...props} />
  )
}

function CaptureFormDialog({
  open,
  projectId,
  sourceId,
  sourceName,
  initialForm,
  canManage,
  onClose,
  onChanged,
}: ModalProps) {
  const toast = useToast()
  const [activeForm, setActiveForm] = useState<CaptureForm | null>(initialForm)
  const [name, setName] = useState(`${sourceName} Enquiry`)
  const [campaign, setCampaign] = useState('')
  const [headline, setHeadline] = useState(`Enquire via ${sourceName}`)
  const [subtitle, setSubtitle] = useState(
    'Share your contact details to get the digital brochure, floor plans & callback.',
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showEmbed, setShowEmbed] = useState(false)

  const url = activeForm ? captureFormUrl(activeForm.token) : ''

  const handleCreate = async () => {
    if (!name.trim()) {
      setError('Enter a name for this QR code / form.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const created = await createCaptureForm(projectId, sourceId, {
        name,
        campaign,
        headline,
        subtitle,
      })
      setActiveForm(created)
      onChanged()
      toast(`QR code & form created for ${sourceName}.`)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const handleDownloadQr = async () => {
    if (!activeForm || !url) return
    try {
      const dataUrl = await QRCode.toDataURL(url, {
        width: 1024,
        margin: 2,
        color: { dark: '#111827', light: '#FFFFFF' },
      })
      const a = document.createElement('a')
      a.href = dataUrl
      a.download = `${activeForm.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.png`
      a.click()
      toast('High-resolution QR PNG downloaded.')
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast(`${label} copied.`)
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  const handleToggle = async () => {
    if (!activeForm || !canManage) return
    setBusy(true)
    setError(null)
    try {
      const updated = await updateCaptureForm(projectId, activeForm.id, {
        isActive: !activeForm.isActive,
      })
      setActiveForm(updated)
      onChanged()
      toast(updated.isActive ? 'Form activated.' : 'Form paused.')
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    if (!activeForm || !canManage) return
    setBusy(true)
    setError(null)
    try {
      await deleteCaptureForm(projectId, activeForm.id)
      onChanged()
      toast('Lead capture form removed.')
      onClose()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title={
        activeForm ? `QR & Form · ${activeForm.name}` : `Create QR Code & Form · ${sourceName}`
      }
      subtitle={
        activeForm
          ? 'Print the QR code on hoardings/newspapers or embed the form link on your website. Submissions save as leads and trigger automations immediately.'
          : 'Generate a shareable lead capture form and scannable QR code attributed automatically to this source.'
      }
      className="max-w-[740px]"
      footer={
        activeForm ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            {canManage ? (
              <Button variant="primary" onClick={() => setActiveForm(null)}>
                <Plus size={14} className="mr-1.5" /> Create another QR / Form
              </Button>
            ) : (
              <span />
            )}
            <Button onClick={onClose}>Close</Button>
          </div>
        ) : (
          <>
            <Button onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={busy || !name.trim()}
              onClick={() => void handleCreate()}
            >
              <QrCode size={14} className="mr-1.5" />
              {busy ? 'Generating…' : 'Generate QR & Form'}
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-2 rounded-card border border-line bg-canvas p-3 sm:grid-cols-3">
          <div className="flex items-center gap-2 text-caption">
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-semibold ${!activeForm ? 'bg-brand text-white' : 'bg-success/15 text-success'}`}
            >
              1
            </span>
            <div>
              <div className="font-semibold text-foreground-ink">Configure Form</div>
              <div className="text-foreground-muted">Tag source & campaign</div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-caption">
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-semibold ${activeForm ? 'bg-brand text-white' : 'bg-line text-foreground-muted'}`}
            >
              2
            </span>
            <div>
              <div className="font-semibold text-foreground-ink">Publish QR / Link</div>
              <div className="text-foreground-muted">Hoarding, print or site</div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-caption">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pale font-semibold text-brand">
              3
            </span>
            <div>
              <div className="font-semibold text-foreground-ink">Capture & Automate</div>
              <div className="text-foreground-muted">Saves lead + AI/WhatsApp</div>
            </div>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-card border border-danger/30 bg-danger/5 px-3 py-2 text-caption text-danger"
          >
            {error}
          </p>
        )}

        {!activeForm ? (
          <div className="flex flex-col gap-3">
            <FormField label="Form / QR name" required>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`e.g. ${sourceName} Jubilee Hills Billboard`}
                maxLength={100}
                autoFocus
              />
              <span className="text-caption text-foreground-muted">
                Helps your team identify where it is placed
              </span>
            </FormField>
            <FormField label="Campaign tracking name">
              <Input
                value={campaign}
                onChange={(e) => setCampaign(e.target.value)}
                placeholder="e.g. Jubilee Hills Billboard Wave"
                maxLength={200}
              />
              <span className="text-caption text-foreground-muted">
                Optional: matches Spend entries & Acquisition campaigns automatically
              </span>
            </FormField>
            <FormField label="Public form headline">
              <Input
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Download Cedar Floor Plans & Pricing"
                maxLength={200}
              />
              <span className="text-caption text-foreground-muted">
                Displayed at the top of the mobile form
              </span>
            </FormField>
            <FormField label="Public form subtitle">
              <Textarea
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                rows={2}
                maxLength={500}
              />
            </FormField>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-[220px_minmax(0,1fr)]">
            <div className="flex flex-col items-center gap-3">
              <QrImage url={url} size={200} />
              <Button className="w-full" onClick={() => void handleDownloadQr()}>
                <Download size={14} className="mr-1.5" /> Download QR PNG
              </Button>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={activeForm.isActive ? 'success' : 'neutral'}>
                  {activeForm.isActive ? (
                    <>
                      <CheckCircle2 size={11} className="mr-1" /> Active
                    </>
                  ) : (
                    'Paused'
                  )}
                </Badge>
                <Badge tone="info">Source: {activeForm.sourceName}</Badge>
                {activeForm.campaign && <Badge tone="neutral">{activeForm.campaign}</Badge>}
                <Badge tone="neutral">{activeForm.submissionsCount} submissions</Badge>
              </div>

              <div>
                <div className="text-label uppercase text-foreground-muted">Public Form URL</div>
                <div className="mt-1 flex items-center gap-2">
                  <code className="flex-1 overflow-x-auto rounded-control border border-line bg-canvas px-3 py-2 text-caption text-foreground-ink">
                    {url}
                  </code>
                  <Button onClick={() => void handleCopy(url, 'Form URL')} title="Copy link">
                    <Copy size={14} />
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-[34px] items-center justify-center rounded-control bg-brand px-3.5 text-caption font-medium text-white hover:opacity-95"
                >
                  <ExternalLink size={14} className="mr-1.5" /> Open live form
                </a>
                <Button onClick={() => setShowEmbed((v) => !v)}>
                  <Code2 size={14} className="mr-1.5" />{' '}
                  {showEmbed ? 'Hide website embed' : 'Website embed code'}
                </Button>
                {canManage && (
                  <>
                    <Button disabled={busy} onClick={() => void handleToggle()}>
                      {activeForm.isActive ? (
                        <>
                          <PauseCircle size={14} className="mr-1.5" /> Pause
                        </>
                      ) : (
                        <>
                          <PlayCircle size={14} className="mr-1.5" /> Resume
                        </>
                      )}
                    </Button>
                    <Button variant="danger" disabled={busy} onClick={() => void handleDelete()}>
                      <Trash2 size={14} className="mr-1.5" /> Delete
                    </Button>
                  </>
                )}
              </div>

              {showEmbed && (
                <div className="rounded-card border border-line bg-canvas p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-caption font-medium text-foreground-ink">
                      Paste on your website
                    </span>
                    <Button
                      className="h-6 px-2 text-[11px]"
                      onClick={() =>
                        void handleCopy(
                          `<iframe src="${url}" width="100%" height="680" style="border:0;border-radius:12px;"></iframe>`,
                          'Embed HTML',
                        )
                      }
                    >
                      <Copy size={11} className="mr-1" /> Copy HTML
                    </Button>
                  </div>
                  <code className="mt-1.5 block overflow-x-auto text-[11px] text-foreground-muted">
                    {`<iframe src="${url}" width="100%" height="680" style="border:0;border-radius:12px;"></iframe>`}
                  </code>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
