import { useAsync } from '@shared/api/useAsync'
import { Badge, DataTable, PageHeader, StatTile, Text, type Column } from '@shared/components'
import { capitalizeStatus } from '../../hrmsApi'
import { contractorDisplayName, loadContractorProfiles, type ContractorProfile } from './api'
import { loadWorkspaceSummary } from './workspaceApi'
import { money } from './format'
import { ErrorState, Loading } from './ui'

export default function ContractorOverview() {
  const summary = useAsync('hrms:contractor:summary', loadWorkspaceSummary)
  const profiles = useAsync('hrms:contractor:profiles', loadContractorProfiles)
  if (summary.error !== undefined) return <ErrorState error={summary.error} />
  if (profiles.error !== undefined) return <ErrorState error={profiles.error} />
  if (!summary.data || !profiles.data) return <Loading what="your workspace" />
  const s = summary.data

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Contractor dashboard"
        hideTitle
        subtitle="Your workers, deployments, muster rolls and invoices in one place."
      />

      <section aria-label="Workforce" className="flex flex-col gap-2">
        <Text as="h2" variant="subheading">
          Workforce
        </Text>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatTile label="Active workers" value={String(s.active_workers)} />
          <StatTile label="Deployed today" value={String(s.deployed_workers)} />
          <StatTile label="Awaiting verification" value={String(s.pending_workers)} />
          <StatTile label="Active work orders" value={String(s.active_work_orders)} />
        </div>
      </section>

      <section aria-label="Musters and billing" className="flex flex-col gap-2">
        <Text as="h2" variant="subheading">
          Musters and billing
        </Text>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatTile label="Musters in review" value={String(s.musters_in_review)} />
          <StatTile
            label="Ready to invoice"
            value={money(s.billable_amount)}
            note={`${s.billable_musters} locked muster roll${s.billable_musters === 1 ? '' : 's'}`}
          />
          <StatTile
            label="Outstanding on invoices"
            value={money(s.outstanding_amount)}
            note={`${s.open_invoices} open invoice${s.open_invoices === 1 ? '' : 's'}`}
          />
          <StatTile label="Open replacement requests" value={String(s.open_replacements)} />
        </div>
      </section>

      <section aria-label="Linked contractor accounts" className="flex flex-col gap-2">
        <Text as="h2" variant="subheading">
          Linked contractor accounts
        </Text>
        <DataTable
          columns={
            [
              {
                id: 'account',
                header: 'Contractor',
                render: (profile) => (
                  <div className="space-y-0.5">
                    <div className="font-medium text-foreground-ink">
                      {contractorDisplayName(profile)}
                    </div>
                    {profile.contact_person && profile.contact_person.trim() !== profile.name && (
                      <div className="text-caption text-foreground-muted">{profile.name}</div>
                    )}
                  </div>
                ),
              },
              {
                id: 'trade',
                header: 'Trade',
                render: (profile) => profile.trade,
              },
              {
                id: 'phone',
                header: 'Phone',
                render: (profile) => (
                  <span className="text-foreground-muted">{profile.phone ?? '—'}</span>
                ),
              },
              {
                id: 'status',
                header: 'Status',
                render: (profile) => (
                  <Badge tone={profile.status === 'active' ? 'success' : 'neutral'}>
                    {capitalizeStatus(profile.status)}
                  </Badge>
                ),
              },
            ] satisfies Column<ContractorProfile>[]
          }
          rows={profiles.data}
          rowKey={(profile) => profile.id}
        />
      </section>
    </div>
  )
}
