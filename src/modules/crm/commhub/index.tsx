import { Link } from 'react-router-dom'
import { Button, Card, EmptyState, PageHeader } from '@shared/components'

export default function CommHubModule() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="CRM"
        title="Communication Hub"
        subtitle="Manual calling, AI calling, Email, WhatsApp, templates, and lifecycle automations."
        actions={
          <Link to="/crm/campaign">
            <Button>Open Campaigns</Button>
          </Link>
        }
      />
      <Card>
        <EmptyState
          title="Communication Hub initialized"
          description="Unified outreach channels, templates, and 18 event-driven triggers are routed here under /crm/commhub."
        />
      </Card>
    </div>
  )
}
