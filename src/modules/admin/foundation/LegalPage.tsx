import { useState } from 'react'
import { AlertTriangle, Clock, FileText, ShieldCheck } from 'lucide-react'
import { Tabs } from '@shared/components'
import FoundationFrame from './FoundationFrame'
import type { FoundationSummary } from './foundationApi'
import { useAsync } from '@shared/api/useAsync'
import { loadAllRows } from './foundationApi'
import RegisterTable from './RegisterTable'
import { LEGAL_RECORDS, LEGAL_RISKS, OBLIGATIONS, PARCELS, type Register } from './registers'

const TABS: readonly { id: string; label: string; spec: Register }[] = [
  { id: 'register', label: 'Legal register', spec: LEGAL_RECORDS },
  { id: 'risks', label: 'Litigation & encumbrances', spec: LEGAL_RISKS },
  { id: 'obligations', label: 'Contract obligations', spec: OBLIGATIONS },
]

type LegalPageProps = {
  projectId: string
  summary: FoundationSummary | undefined
  onChanged: () => void
  /** Show the records only; they are changed in Project management. */
  readOnly?: boolean
}

/** Title checks, agreements, cases and obligations: the project's legal record. */
export default function LegalPage({
  projectId,
  summary,
  onChanged,
  readOnly = false,
}: LegalPageProps) {
  const [tab, setTab] = useState('register')
  const parcels = useAsync(`foundation-parcels:${projectId}:legal`, () =>
    loadAllRows(projectId, PARCELS.path),
  )
  const legal = summary?.legal
  const active = TABS.find((t) => t.id === tab) ?? TABS[0]

  return (
    <FoundationFrame
      look="setup"
      icon={ShieldCheck}
      tone="purple"
      title="Legal Documentation"
      description="Title verification, agreements & legal risks"
      status={legal?.status}
      figures={
        legal && [
          {
            icon: FileText,
            label: 'Legal records',
            value: String(legal.records),
            note: 'Active project records',
          },
          {
            icon: ShieldCheck,
            label: 'Verified',
            value: String(legal.verified),
            note: 'Title & agreements',
          },
          {
            icon: Clock,
            label: 'Under review',
            value: String(legal.under_review),
            note: 'Awaiting legal counsel',
          },
          {
            icon: AlertTriangle,
            label: 'Open observations',
            value: String(legal.open_observations),
            note: 'Requires correction',
          },
        ]
      }
      note="A record is cleared once it is uploaded, assigned to a reviewer, verified and any observations are corrected. Keep each version, its validity and who may see it."
    >
      <RegisterTable
        look="setup"
        icon={ShieldCheck}
        tone="purple"
        tabs={
          <Tabs
            variant="line"
            label="Legal Documentation sections"
            items={TABS.map(({ id, label }) => ({ id, label }))}
            active={active.id}
            onChange={setTab}
          />
        }
        key={active.id}
        readOnly={readOnly}
        projectId={projectId}
        spec={active.spec}
        ctx={{ parcels: parcels.data ?? [], approvals: [] }}
        onChanged={onChanged}
      />
    </FoundationFrame>
  )
}
