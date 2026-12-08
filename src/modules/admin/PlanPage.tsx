import { Layers } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { authedFetch } from '@shared/auth/authedFetch'
import {
  Badge,
  Card,
  DataTable,
  EmptyState,
  PageHeader,
  Text,
  type Column,
} from '@shared/components'

type PlanModule = {
  id: string
  name: string
  built: boolean
  status: 'active' | 'suspended' | 'not_enabled'
}

const STATUS: Record<
  PlanModule['status'],
  { label: string; tone: 'success' | 'warning' | 'neutral' }
> = {
  active: { label: 'Enabled', tone: 'success' },
  suspended: { label: 'Suspended', tone: 'warning' },
  not_enabled: { label: 'Not enabled', tone: 'neutral' },
}

/** The modules the product has and which of them this company has. Read-only: support changes them. */
export default function PlanPage() {
  const plan = useAsync('admin:plan', () => authedFetch<PlanModule[]>('/admin/plan'))
  const rows = plan.data ?? []

  const columns: Column<PlanModule>[] = [
    { id: 'name', header: 'Module', render: (m) => m.name },
    {
      id: 'built',
      header: 'Product',
      render: (m) => (m.built ? 'Available' : 'Not built yet'),
    },
    {
      id: 'status',
      header: 'Your company',
      render: (m) => <Badge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Badge>,
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Admin"
        title="Your plan"
        subtitle="The modules your company has. To switch a module on or off, contact support."
      />
      {plan.error !== undefined && plan.error !== null && (
        <Card role="alert" className="border-danger/40 bg-danger-soft/40">
          <Text variant="body" tone="danger">
            {errorMessage(plan.error)}
          </Text>
        </Card>
      )}
      {rows.length === 0 && !plan.loading ? (
        <EmptyState icon={<Layers size={28} />} title="No modules found" />
      ) : (
        <Card padded={false}>
          <DataTable columns={columns} rows={rows} rowKey={(m) => m.id} />
        </Card>
      )}
    </div>
  )
}
