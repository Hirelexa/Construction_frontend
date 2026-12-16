import { Link } from 'react-router-dom'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Card, PageHeader, StatTile, Text } from '@shared/components'
import { contractorDisplayName, loadContractorProfiles } from './api'
import { loadWorkspaceSummary, type WorkspaceSummary } from './workspaceApi'
import { money } from './format'
import { ErrorState, Loading } from './ui'

type Attention = { to: string; text: string }

/** What needs the contractor's action today, most urgent first. */
function attention(s: WorkspaceSummary): Attention[] {
  const items: Attention[] = []
  if (s.billable_musters > 0) {
    items.push({
      to: '/hrms/contractor/invoices',
      text: `${s.billable_musters} locked muster roll${s.billable_musters === 1 ? '' : 's'} ready to invoice (${money(s.billable_amount)})`,
    })
  }
  if (s.documents_to_renew > 0) {
    items.push({
      to: '/hrms/contractor/documents',
      text: `${s.documents_to_renew} worker document${s.documents_to_renew === 1 ? ' is' : 's are'} expired or expiring within 30 days`,
    })
  }
  if (s.pending_workers > 0) {
    items.push({
      to: '/hrms/contractor/workers',
      text: `${s.pending_workers} worker${s.pending_workers === 1 ? ' is' : 's are'} waiting for HR verification`,
    })
  }
  if (s.open_replacements > 0) {
    items.push({
      to: '/hrms/contractor/replacements',
      text: `${s.open_replacements} replacement request${s.open_replacements === 1 ? '' : 's'} waiting for HR`,
    })
  }
  if (s.open_disputes > 0) {
    items.push({
      to: '/hrms/contractor/disputes',
      text: `${s.open_disputes} attendance dispute${s.open_disputes === 1 ? '' : 's'} waiting for a decision`,
    })
  }
  return items
}

export default function ContractorOverview() {
  const summary = useAsync('hrms:contractor:summary', loadWorkspaceSummary)
  const profiles = useAsync('hrms:contractor:profiles', loadContractorProfiles)
  if (summary.error !== undefined) return <ErrorState error={summary.error} />
  if (profiles.error !== undefined) return <ErrorState error={profiles.error} />
  if (!summary.data || !profiles.data) return <Loading what="your workspace" />
  const s = summary.data
  const todo = attention(s)
  const title =
    profiles.data.length === 1 ? contractorDisplayName(profiles.data[0]) : 'Contractor workspace'

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Labour contractor"
        title={title}
        subtitle="Your workers, deployments, muster rolls and invoices in one place."
      />

      <Card>
        <Text as="h2" variant="subheading">
          Needs your attention
        </Text>
        {todo.length === 0 ? (
          <p className="mt-2 text-body text-foreground-muted">Nothing is waiting on you.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {todo.map((item) => (
              <li key={item.to} className="flex items-start justify-between gap-3 py-3">
                <span className="min-w-0 flex-1 text-body">{item.text}</span>
                <Link
                  className="shrink-0 rounded-control px-2 py-1 text-caption font-semibold text-brand no-underline hover:bg-pale"
                  to={item.to}
                >
                  Open
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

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

      <Card>
        <Text as="h2" variant="subheading">
          Linked contractor accounts
        </Text>
        <ul className="mt-3 divide-y divide-line">
          {profiles.data.map((profile) => (
            <li key={profile.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>
                {contractorDisplayName(profile)} · {profile.trade}
              </span>
              <Badge tone={profile.status === 'active' ? 'success' : 'neutral'}>
                {profile.status}
              </Badge>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
