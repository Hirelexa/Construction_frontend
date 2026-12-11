import { Link } from 'react-router-dom'
import { Button, Card, EmptyState, PageHeader } from '@shared/components'

export default function MilestonesModule() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="CRM"
        title="Milestones"
        subtitle="Configurable tower and unit construction milestone templates and verification queue."
        actions={
          <Link to="/crm/bookings">
            <Button>View Bookings</Button>
          </Link>
        }
      />
      <Card>
        <EmptyState
          title="Milestones workspace initialized"
          description="Tower templates, unit milestones, and approval queues are routed here under /crm/milestones."
        />
      </Card>
    </div>
  )
}
