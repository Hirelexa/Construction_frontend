import { Link } from 'react-router-dom'
import { Button, Card, EmptyState, PageHeader } from '@shared/components'

export default function PreSalesModule() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="CRM"
        title="Pre-Sales"
        subtitle="Telecalling, lead qualification, follow-ups, and site visit scheduling."
        actions={
          <Link to="/crm/sales/leads">
            <Button variant="primary">Open Leads Queue</Button>
          </Link>
        }
      />
      <Card>
        <EmptyState
          title="Pre-Sales workspace initialized"
          description="Dedicated qualification forms, follow-up queues, and site visit handoff are routed here under /crm/presales."
        />
      </Card>
    </div>
  )
}
