import { useState } from 'react'
import { AlertCircle, CheckCircle2, Clock, FileCheck2 } from 'lucide-react'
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
  /** Show the approvals only; they are changed in Project management. */
  readOnly?: boolean
}

/** The permits and clearances the project needs, and where each one stands. */
export default function ApprovalsPage({
  projectId,
  summary,
  onChanged,
  readOnly = false,
}: ApprovalsPageProps) {
  const [tab, setTab] = useState('tracker')
  const [version, setVersion] = useState(0)
  const approvals = useAsync(`foundation-approvals:${projectId}:${version}`, () =>
    loadAllRows(projectId, APPROVALS.path),
  )
  const data = summary?.approvals
  const active = TABS.find((t) => t.id === tab) ?? TABS[0]

  return (
    <FoundationFrame
      look="setup"
      icon={FileCheck2}
      tone="teal"
      title="Liaisoning & Approvals"
      description="Statutory permits, applications & clearance tracking"
      status={data?.status}
      figures={
        data && [
          {
            icon: FileCheck2,
            label: 'Applicable approvals',
            value: String(data.applicable),
            note: 'Required for project',
          },
          {
            icon: CheckCircle2,
            label: 'Approved',
            value: String(data.approved),
            note: `${data.percent_complete}% clearance`,
          },
          {
            icon: Clock,
            label: 'Under review',
            value: String(data.under_review),
            note: 'With the authority',
          },
          {
            icon: AlertCircle,
            label: 'Pending',
            value: String(data.pending),
            note: 'Not yet decided',
          },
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
      <RegisterTable
        look="setup"
        icon={FileCheck2}
        tone="teal"
        tabs={
          <Tabs
            variant="line"
            label="Liaisoning & Approvals sections"
            items={TABS.map(({ id, label }) => ({ id, label }))}
            active={active.id}
            onChange={setTab}
          />
        }
        key={active.id}
        readOnly={readOnly}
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
