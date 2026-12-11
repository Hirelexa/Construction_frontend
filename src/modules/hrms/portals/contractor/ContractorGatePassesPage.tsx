import { useState } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Button, Card, EmptyState, Modal, PageHeader, Text } from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import {
  loadContractorClearances,
  loadContractorGatePasses,
  warningLabel,
  type GatePass,
} from '../../clearanceApi'
import { GatePassCard } from '../../GatePassView'
import { PASS_TONE, printGatePass } from '../../gatePassPrint'
import { ErrorState, Loading } from './ui'

/** Which of the contractor's deployed workers are safety-cleared, and their printable gate passes. */
export default function ContractorGatePassesPage() {
  const clearances = useAsync('hrms:contractor:clearances', loadContractorClearances)
  const passes = useAsync('hrms:contractor:gate-passes', () => loadContractorGatePasses())
  const [showing, setShowing] = useState<GatePass | null>(null)
  if (clearances.error !== undefined) return <ErrorState error={clearances.error} />
  if (passes.error !== undefined) return <ErrorState error={passes.error} />
  if (!clearances.data || !passes.data) return <Loading what="gate passes and clearances" />
  const cleared = clearances.data.items.filter((c) => c.readiness === 'cleared').length

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Contractor workspace"
        title="Gate passes & clearance"
        subtitle="Site safety readiness of your deployed workers. The site team records induction, medical fitness and PPE; print each worker's pass for the gate."
      />
      <Card padded={false}>
        <div className="px-4 py-3">
          <Text as="h2" variant="subheading">
            Safety clearance
          </Text>
          <Text variant="caption" tone="muted">
            {cleared} of {clearances.data.total} deployed workers cleared
          </Text>
        </div>
        {clearances.data.items.length === 0 ? (
          <p className="px-4 pb-4 text-foreground-muted">None of your workers is deployed today.</p>
        ) : (
          <ul className="divide-y divide-line">
            {clearances.data.items.map((c) => (
              <li key={`${c.worker_id}:${c.project_id}`} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-medium">{c.worker_name}</span>{' '}
                    <span className="text-foreground-muted">
                      · {c.worker_code} · {c.project_name}
                    </span>
                  </span>
                  <Badge tone={c.readiness === 'cleared' ? 'success' : 'warning'}>
                    {c.readiness === 'cleared' ? 'Cleared' : 'Not cleared'}
                  </Badge>
                </div>
                {c.warnings.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {c.warnings.map((w) => (
                      <Badge key={w} tone="warning">
                        {warningLabel(w)}
                      </Badge>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {passes.data.items.length === 0 ? (
        <EmptyState
          title="No gate passes yet"
          description="The site team issues a pass once a worker is deployed. It appears here to print."
        />
      ) : (
        <Card padded={false}>
          <div className="px-4 py-3">
            <Text as="h2" variant="subheading">
              Gate passes
            </Text>
          </div>
          <ul className="divide-y divide-line">
            {passes.data.items.map((pass) => (
              <li
                key={pass.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <div>
                    <span className="font-medium">{pass.pass_number}</span> · {pass.worker_name}
                  </div>
                  <Text variant="caption" tone="muted">
                    {pass.project_name}
                    {pass.work_site_name ? ` · ${pass.work_site_name}` : ''} ·{' '}
                    {fmtDayYear(pass.valid_from)} to {fmtDayYear(pass.valid_to)}
                  </Text>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={PASS_TONE[pass.status]}>{pass.status}</Badge>
                  <Button size="sm" onClick={() => setShowing(pass)}>
                    View
                  </Button>
                  {pass.status === 'active' && (
                    <Button size="sm" variant="primary" onClick={() => void printGatePass(pass)}>
                      Print
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {showing && (
        <Modal
          open
          title={`Gate pass ${showing.pass_number}`}
          onClose={() => setShowing(null)}
          footer={<Button onClick={() => setShowing(null)}>Done</Button>}
        >
          <GatePassCard pass={showing} />
        </Modal>
      )}
    </div>
  )
}
