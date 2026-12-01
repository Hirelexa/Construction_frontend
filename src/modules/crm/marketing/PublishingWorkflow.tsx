import { Bot, Image as ImageIcon, Megaphone, QrCode, Users } from 'lucide-react'
import { Badge, Button, Card } from '@shared/components'

export default function PublishingWorkflow({
  channelName,
  leadsCount,
  visitsCount,
  bookedCount,
  spendTotal,
  onOpenAssets,
}: {
  channelName: string
  leadsCount: number
  visitsCount: number
  bookedCount: number
  spendTotal: number
  onOpenAssets?: () => void
}) {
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
      desc: `Prospect scans QR, submits form, or calls in. System tags lead source automatically as "${channelName}".`,
      icon: QrCode,
      status: 'Automated',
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
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-eyebrow uppercase text-foreground-muted">Publishing to Leads</div>
          <h2 className="text-heading">Lead Publishing & Distribution Workflow</h2>
          <p className="text-caption text-foreground-muted">
            End-to-end operational pipeline from physical publication to CRM lead capture and automated follow-up.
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
                  <Icon size={16} className="text-brand shrink-0" />
                  <h3 className="text-subheading text-[14px] leading-[18px]">{s.title}</h3>
                </div>
                <p className="mt-1.5 text-caption text-foreground-muted leading-[16px]">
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
              </div>

              <div className="mt-3 border-t border-line pt-2 flex items-center justify-between text-caption font-medium text-foreground-ink">
                <span>Result</span>
                <span className="text-brand">{s.highlight}</span>
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
