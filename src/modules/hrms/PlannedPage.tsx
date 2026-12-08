import { Link } from 'react-router-dom'
import { HardHat } from 'lucide-react'
import { Button, EmptyState, PageHeader } from '@shared/components'
import { Gate } from './ui'

/**
 * The page for an HRMS area that is still being built elsewhere. Its address and its place in the
 * top bar are already settled, so the finished screen replaces this one without any other change.
 */
export default function PlannedPage({ title, summary }: { title: string; summary: string }) {
  return (
    <Gate permission="hrms:view">
      <div className="flex flex-col gap-4">
        <PageHeader
          eyebrow="Workforce & site operations"
          title={title}
          hideTitle
          subtitle={summary}
        />
        <EmptyState
          icon={<HardHat size={28} />}
          title={`${title} is being built`}
          description="This area is not available yet. It will open here once it is ready."
          action={
            <Link to="/hrms/overview">
              <Button>See what is live and what is planned</Button>
            </Link>
          }
        />
      </div>
    </Gate>
  )
}
