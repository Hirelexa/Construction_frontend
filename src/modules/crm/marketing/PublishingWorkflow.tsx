import { useState } from 'react'
import { Bot, ExternalLink, Image as ImageIcon, Megaphone, Plus, QrCode, Users } from 'lucide-react'
import { Badge, Button, Card } from '@shared/components'
import { captureFormUrl, type CaptureForm } from './api'
import CaptureFormModal from './CaptureFormModal'

export default function PublishingWorkflow({
  projectId,
  sourceId,
  channelName,
  leadsCount,
  visitsCount,
  bookedCount,
  spendTotal,
  forms = [],
  canManageForms = false,
  onOpenAssets,
  onFormsChanged,
}: {
  projectId: string
  sourceId: string
  channelName: string
  leadsCount: number
  visitsCount: number
  bookedCount: number
  spendTotal: number
  forms?: CaptureForm[]
  canManageForms?: boolean
  onOpenAssets?: () => void
  onFormsChanged?: () => void
}) {
  const [modalOpen, setModalOpen] = useState(false)
  const [selectedForm, setSelectedForm] = useState<CaptureForm | null>(null)

  const openCreate = () => {
    setSelectedForm(null)
    setModalOpen(true)
  }

  const openExisting = (form: CaptureForm) => {
    setSelectedForm(form)
    setModalOpen(true)
  }

  const steps = [
    {
      num: '1',
      title: 'Published Media & Event',
      desc: `Creative/ad published for ${channelName} with assigned intake QR code, virtual contact number, or event registration kiosk.`,
      icon: Megaphone,
      status: 'Active',
      highlight: spendTotal > 0 ? `₹${spendTotal.toLocaleString('en-IN')} spent` : 'Ready',
    },
    {
      num: '2',
      title: 'Lead Ingestion & Attribution',
      desc: `Prospect scans QR or submits form. Leads save with source "${channelName}" automatically.`,
      icon: QrCode,
      status: forms.some((f) => f.isActive) ? `${forms.length} QR/Form ready` : 'Automated',
      highlight: `${leadsCount} leads captured`,
    },
    {
      num: '3',
      title: 'Audience & Campaign Routing',
      desc: 'Leads route into the project audience pool and matching campaign lists for immediate follow-up.',
      icon: Users,
      status: 'Real-time',
      highlight: `${visitsCount} site visits`,
    },
    {
      num: '4',
      title: 'Automated AI Calling & Nurture',
      desc: 'Automations trigger AI voice calls (Sarvam AI) or WhatsApp brochures within minutes of capture.',
      icon: Bot,
      status: 'Connected',
      highlight: `${bookedCount} booked`,
    },
  ]

  return (
    <>
      <Card className="flex flex-col gap-3">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-eyebrow uppercase text-foreground-muted">Publishing to Leads</div>
            <h2 className="text-heading">Lead Publishing & Distribution Workflow</h2>
            <p className="text-caption text-foreground-muted">
              End-to-end operational pipeline from publication to QR/form lead capture and automated
              follow-up.
            </p>
          </div>
          <Badge tone="info">Live Workflow</Badge>
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          {steps.map((s) => {
            const Icon = s.icon
            return (
              <div
                key={s.num}
                className="relative flex flex-col justify-between rounded-card border border-line bg-canvas p-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-pale text-caption font-semibold text-brand">
                      {s.num}
                    </span>
                    <Badge tone="neutral">{s.status}</Badge>
                  </div>
                  <div className="mt-2.5 flex items-center gap-2">
                    <Icon size={16} className="shrink-0 text-brand" />
                    <h3 className="text-subheading text-[14px] leading-[18px]">{s.title}</h3>
                  </div>
                  <p className="mt-1.5 text-caption leading-[16px] text-foreground-muted">
                    {s.desc}
                  </p>
                  {s.num === '1' && onOpenAssets && (
                    <div className="mt-2">
                      <Button
                        variant="outline"
                        className="h-6 px-2 text-[11px]"
                        onClick={onOpenAssets}
                      >
                        <ImageIcon size={11} className="mr-1" /> Brochures & Media
                      </Button>
                    </div>
                  )}

                  {s.num === '2' && (
                    <div className="mt-2.5 flex flex-col gap-1.5">
                      {forms.length > 0 && (
                        <div className="flex flex-col gap-1">
                          {forms.slice(0, 3).map((form) => (
                            <div
                              key={form.id}
                              className="flex items-center justify-between gap-1 rounded-control border border-line bg-surface px-2 py-1 text-[11px]"
                            >
                              <button
                                type="button"
                                onClick={() => openExisting(form)}
                                className="flex min-w-0 flex-1 items-center gap-1 text-left font-medium text-foreground-ink hover:text-brand"
                              >
                                <QrCode size={12} className="shrink-0 text-brand" />
                                <span className="truncate">{form.name}</span>
                              </button>
                              <a
                                href={captureFormUrl(form.token)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Open live form"
                                className="shrink-0 text-foreground-muted hover:text-brand"
                              >
                                <ExternalLink size={11} />
                              </a>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1.5">
                        {forms.length > 0 && (
                          <Button
                            variant="outline"
                            className="h-6 px-2 text-[11px]"
                            onClick={() => openExisting(forms[0])}
                          >
                            <QrCode size={11} className="mr-1" /> View QR / Form
                          </Button>
                        )}
                        {canManageForms && (
                          <Button
                            variant={forms.length === 0 ? 'primary' : 'outline'}
                            className="h-6 px-2 text-[11px]"
                            onClick={openCreate}
                          >
                            <Plus size={11} className="mr-1" /> Create QR / Form
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-line pt-2 text-caption font-medium text-foreground-ink">
                  <span>Result</span>
                  <span className="text-brand">{s.highlight}</span>
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      <CaptureFormModal
        open={modalOpen}
        projectId={projectId}
        sourceId={sourceId}
        sourceName={channelName}
        initialForm={selectedForm}
        canManage={canManageForms}
        onClose={() => setModalOpen(false)}
        onChanged={() => onFormsChanged?.()}
      />
    </>
  )
}
