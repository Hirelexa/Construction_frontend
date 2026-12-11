import { Link } from 'react-router-dom'
import { Button, Card, EmptyState, PageHeader } from '@shared/components'

export default function ReportsModule() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="CRM"
        title="Reports & Admin"
        subtitle="Cross-module funnel, aging, collections, and channel partner reports."
        actions={
          <Link to="/admin">
            <Button>Open Admin Settings</Button>
          </Link>
        }
      />
      <Card>
        <EmptyState
          title="Reports & Admin initialized"
          description="Role-scoped CRM reports and exports are routed here under /crm/reports."
        />
      </Card>
    </div>
  )
}
