import { Flag } from 'lucide-react'
import { EmptyState, PageHeader } from '@shared/components'

/** Campaign page, beside Marketing in the main navigation. Placeholder until its content is specified. */
export default function CampaignPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Campaign" title="Campaigns" />
      <EmptyState
        icon={<Flag size={28} aria-hidden="true" />}
        title="Nothing here yet"
        description="Campaigns will show here."
      />
    </div>
  )
}
