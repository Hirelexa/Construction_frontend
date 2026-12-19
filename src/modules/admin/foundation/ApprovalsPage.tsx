import { useState } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { Card, ProgressBar, Tabs } from '@shared/components'
import FoundationFrame from './FoundationFrame'
import { loadAllRows, type FoundationSummary } from './foundationApi'
import RegisterTable from './RegisterTable'
import { APPROVALS, FOLLOW_UPS, type Register } from './registers'

const TABS: readonly { id: string; label: string; spec: Register }[] = [
  { id: 'tracker', label: 'Approval tracker', spec: APPROVALS },
  { id: 'follow-ups', label: 'Follow-ups', spec: FOLLOW_UPS },
]

type ApprovalsPageProps = {
  projectId: string
  summary: FoundationSummary | undefined
  onChanged: () => void
}

/** The permits and clearances the project needs, and where each one stands. */
export default function ApprovalsPage({ projectId, summary, onChanged }: ApprovalsPageProps) {
  const [tab, setTab] = useState('tracker')
  const [version, setVersion] = useState(0)
  const approvals = useAsync(`foundation-approvals:${projectId}:${version}`, () =>
    loadAllRows(projectId, APPROVALS.path),
  )
  const data = summary?.approvals
  const active = TABS.find((t) => t.id === tab) ?? TABS[0]

  return (
    <FoundationFrame
      title="Liaisoning & Approvals"
      description="Statutory permits, applications & clearance tracking"
      status={data?.status}
      figures={
        data && [
          {
            label: 'Applicable approvals',
            value: String(data.applicable),
            note: 'Required for project',
          },
          {
            label: 'Approved',
            value: String(data.approved),
            note: `${data.percent_complete}% clearance`,
          },
          { label: 'Under review', value: String(data.under_review), note: 'With the authority' },
          { label: 'Pending', value: String(data.pending), note: 'Not yet decided' },
        ]
      }
      note="Which approvals apply depends on the place and the kind of project. Check that the required clearances are in place before work that depends on them starts."
    >
      {data && (
        <Card className="flex flex-col gap-2">
          <div>
            <h3 className="text-subheading">Statutory clearance progress</h3>
            <p className="text-caption text-foreground-muted">Completion by applicable approval</p>
          </div>
          <ProgressBar value={data.percent_complete} tone="mint" label="Approvals cleared" />
          <p className="text-body font-semibold">
            {data.approved} of {data.applicable} required approvals complete
          </p>
        </Card>
      )}
      <Tabs
        variant="line"
        label="Liaisoning & Approvals sections"
        items={TABS.map(({ id, label }) => ({ id, label }))}
        active={active.id}
        onChange={setTab}
      />
      <RegisterTable
        key={active.id}
        projectId={projectId}
        spec={active.spec}
        ctx={{ parcels: [], approvals: approvals.data ?? [] }}
        onChanged={() => {
          setVersion((v) => v + 1)
          onChanged()
        }}
      />
    </FoundationFrame>
  )
}
