import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  DataTable,
  Drawer,
  FormField,
  Input,
  Select,
  StatTile,
  Textarea,
} from '@shared/components'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { adjustments, certificates, rc3, everyPage } from '@shared/api/planning'
import {
  PickerField,
  QueryBoundary,
  displayMoney,
  milestoneOptions,
  towerOptions,
  unitOptions,
  useCanAny,
  useRc2Query,
} from '@shared/planning'
import ActionDialog from '../finance/spcf/ActionDialog'
import { billableIds, certificateName, certifiedTowers, stageNames } from './billing'

const label = (s: string) => s.replaceAll('_', ' ')
const today = () => new Date().toISOString().slice(0, 10)

function ReadyToBill({ id }: { id: string }) {
  return (
    <Link
      className="text-brand hover:underline"
      to={`/crm/milestones?tab=billing&focus=${encodeURIComponent(id)}`}
    >
      Ready to bill
    </Link>
  )
}

/**
 * Construction certificates release billing. Preview shows what a certificate, a revision or a
 * revocation would release or over-bill before anything is saved; a revoked or revised certificate
 * that already released invoices leaves adjustments to review, never silent changes.
 */
export default function CertificatesTab({ projectId }: { projectId: string }) {
  const canCertify = useCanAny(['certification:certify'])
  const canBill = useCan('finance:invoice')
  const [creating, setCreating] = useState(false)
  const [open, setOpen] = useState<rc3.Certificate | null>(null)
  const q = useRc2Query(`certs:${projectId}`, () =>
    everyPage((cursor, limit) => certificates.list(projectId, { cursor, limit })),
  )
  const adj = useRc2Query(`adjustments:${projectId}`, () =>
    everyPage((cursor, limit) => adjustments.list(projectId, { cursor, limit })),
  )
  // Older versions stay in the list as certified; only the current one releases billing.
  const billable = canBill ? billableIds(q.data?.items ?? []) : new Set<string>()
  const towerIds = certifiedTowers(q.data?.items ?? [])
  const stages = useAsync(
    `cert-stages:${projectId}:${towerIds.join(',')}`,
    () => stageNames(projectId, towerIds),
    { enabled: towerIds.length > 0 },
  )
  const nameOf = (c: rc3.Certificate) => certificateName(c, stages.data ?? new Map())
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-[640px] text-desc text-foreground-muted">
          A certificate says a construction stage is complete and releases billing for it. Revising
          or revoking one shows its effect on invoices already raised.
        </p>
        <Button
          variant="primary"
          disabled={!canCertify}
          title={canCertify ? undefined : 'Your role cannot certify milestones'}
          onClick={() => setCreating(true)}
        >
          <Plus size={14} aria-hidden="true" /> New certificate
        </Button>
      </div>
      <QueryBoundary
        query={q}
        what="Certificates"
        operations={['listCertificates']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No certificates yet"
        emptyHint="Certify an approved milestone to release billing."
      >
        {(d) => (
          <Card padded={false}>
            <DataTable
              rowKey={(c) => c.id}
              rows={d.items}
              columns={[
                {
                  id: 'ref',
                  header: 'Reference',
                  render: (c) => (
                    <button
                      className="text-left text-brand hover:underline"
                      onClick={() => setOpen(c)}
                    >
                      {nameOf(c)}
                    </button>
                  ),
                },
                { id: 'scope', header: 'Scope', render: (c) => c.scope.kind },
                { id: 'on', header: 'Certified on', render: (c) => c.certified_on },
                { id: 'v', header: 'Version', render: (c) => c.version },
                {
                  id: 'st',
                  header: 'Status',
                  render: (c) => (
                    <Badge tone={c.status === 'certified' ? 'success' : 'danger'}>{c.status}</Badge>
                  ),
                },
                ...(canBill
                  ? [
                      {
                        id: 'bill',
                        header: 'Billing',
                        render: (c: rc3.Certificate) =>
                          billable.has(c.id) ? <ReadyToBill id={c.id} /> : '—',
                      },
                    ]
                  : []),
              ]}
            />
          </Card>
        )}
      </QueryBoundary>
      {adj.status === 'ready' && adj.data.items.length > 0 && (
        <Card padded={false}>
          <h3 className="px-4 pt-3 text-label font-medium">Adjustments to review</h3>
          <DataTable
            embedded
            rowKey={(a) => a.id}
            rows={adj.data.items}
            columns={[
              { id: 'amt', header: 'Amount', render: (a) => displayMoney(a.amount) },
              { id: 'why', header: 'Reason', render: (a) => a.reason },
              { id: 'st', header: 'Status', render: (a) => <Badge>{label(a.status)}</Badge> },
              {
                id: 'act',
                header: 'Action',
                render: (a) => (
                  <AdjustmentActions projectId={projectId} a={a} onDone={adj.reload} />
                ),
              },
            ]}
          />
        </Card>
      )}
      {creating && (
        <CreateDialog
          projectId={projectId}
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false)
            q.reload()
          }}
        />
      )}
      {open && (
        <CertificateDrawer
          projectId={projectId}
          cert={open}
          name={nameOf(open)}
          billable={billable.has(open.id)}
          onClose={() => setOpen(null)}
          onChanged={() => {
            setOpen(null)
            q.reload()
            adj.reload()
          }}
        />
      )}
    </div>
  )
}

function AdjustmentActions({
  projectId,
  a,
  onDone,
}: {
  projectId: string
  a: rc3.Adjustment
  onDone: () => void
}) {
  const [act, setAct] = useState<rc3.AdjustmentAction['action'] | null>(null)
  const [reason, setReason] = useState('')
  const can = useCanAny(['certification:adjust'])
  if (a.status !== 'proposed') return <span className="text-foreground-muted">—</span>
  const body = { action: act ?? 'dismiss', expected_version: a.version, reason: reason.trim() }
  return (
    <>
      <div className="flex gap-1">
        {(['mark_applied', 'dismiss'] as const).map((x) => (
          <Button
            key={x}
            size="sm"
            disabled={!can || !a.allowed_actions.includes(x)}
            onClick={() => setAct(x)}
          >
            {label(x)}
          </Button>
        ))}
      </div>
      {act && (
        <ActionDialog
          title={label(act)}
          subtitle={displayMoney(a.amount)}
          intent={`adjustment:${a.id}:${act}`}
          body={body}
          run={(key) => adjustments.act(projectId, key, a.id, body)}
          canConfirm={reason.trim().length >= 3}
          onClose={() => setAct(null)}
          onDone={() => {
            setAct(null)
            onDone()
          }}
        >
          <FormField label="Reason" required>
            <Textarea maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          </FormField>
        </ActionDialog>
      )}
    </>
  )
}

function CreateDialog({
  projectId,
  onClose,
  onDone,
}: {
  projectId: string
  onClose: () => void
  onDone: () => void
}) {
  const [f, setF] = useState({
    reference: '',
    certified_on: today(),
    kind: 'project',
    tower_id: '',
    unit_id: '',
    milestone_id: '',
  })
  const body: rc3.CertificateDraft = {
    reference: f.reference.trim(),
    certified_on: f.certified_on,
    scope: {
      kind: f.kind as 'project' | 'tower' | 'unit',
      ...(f.kind === 'tower' ? { tower_id: f.tower_id } : {}),
      ...(f.kind === 'unit' ? { unit_id: f.unit_id } : {}),
    },
    ...(f.milestone_id ? { milestone_id: f.milestone_id } : {}),
  }
  const impact = useRc2Query(
    `cert-preview:${projectId}:${JSON.stringify(body)}`,
    // A preview has no side effects; its own key is derived from the draft.
    () =>
      certificates.preview(projectId, `preview-${btoa(JSON.stringify(body)).slice(0, 40)}`, body),
    f.reference.trim().length >= 2 &&
      (f.kind === 'project' || Boolean(f.kind === 'tower' ? f.tower_id : f.unit_id)),
  )
  const problems = [
    f.reference.trim().length < 2 && 'Enter the certificate reference.',
    !f.certified_on && 'Enter the certification date.',
    f.kind === 'tower' && !f.tower_id && 'Choose the tower.',
    f.kind === 'unit' && !f.unit_id && 'Choose the unit.',
  ].filter(Boolean) as string[]
  return (
    <ActionDialog
      title="Certify a stage"
      subtitle="Releases billing for the scope. Preview first."
      intent="create-certificate"
      body={body}
      run={(key) => certificates.create(projectId, key, body)}
      canConfirm={problems.length === 0}
      doneMessage="Certificate issued"
      onClose={onClose}
      onDone={onDone}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Reference" required>
          <Input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} />
        </FormField>
        <FormField label="Certified on" required>
          <Input
            type="date"
            value={f.certified_on}
            onChange={(e) => setF({ ...f, certified_on: e.target.value })}
          />
        </FormField>
        <FormField label="Scope">
          <Select
            options={['project', 'tower', 'unit']}
            value={f.kind}
            onChange={(e) =>
              setF({ ...f, kind: e.target.value, tower_id: '', unit_id: '', milestone_id: '' })
            }
          />
        </FormField>
        {f.kind === 'tower' && (
          <PickerField
            label="Tower"
            required
            value={f.tower_id}
            onChange={(id) => setF({ ...f, tower_id: id, milestone_id: '' })}
            load={towerOptions(projectId)}
          />
        )}
        {f.kind === 'unit' && (
          <PickerField
            label="Unit"
            required
            value={f.unit_id}
            onChange={(id) => setF({ ...f, unit_id: id, milestone_id: '' })}
            load={unitOptions(projectId)}
          />
        )}
        <PickerField
          label="Approved milestone"
          value={f.milestone_id}
          onChange={(id) => setF({ ...f, milestone_id: id })}
          load={milestoneOptions(projectId, {
            approvedOnly: true,
            towerId: f.tower_id || undefined,
            unitId: f.unit_id || undefined,
          })}
        />
      </div>
      {impact.status === 'ready' && <ImpactView impact={impact.data} />}
      {problems.length > 0 && (
        <ul className="list-disc pl-5 text-caption text-foreground-muted">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </ActionDialog>
  )
}

function ImpactView({ impact }: { impact: rc3.CertificateImpact }) {
  return (
    <div className="flex flex-col gap-2" aria-label="Impact preview">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Agreements" value={String(impact.totals.agreements)} />
        <StatTile
          label="Newly billable"
          value={displayMoney(impact.totals.newly_billable, impact.currency)}
        />
        <StatTile
          label="Already billed"
          value={displayMoney(impact.totals.already_billed, impact.currency)}
        />
        <StatTile
          label="Over-billed if revoked"
          value={displayMoney(impact.totals.over_billed_if_revoked, impact.currency)}
        />
      </div>
      {impact.issues.map((i, n) => (
        <p key={n} className="text-caption text-warning">
          {i.message}
        </p>
      ))}
    </div>
  )
}

function CertificateDrawer({
  projectId,
  cert,
  name,
  billable,
  onClose,
  onChanged,
}: {
  projectId: string
  cert: rc3.Certificate
  name: string
  /** The current certified version, and this person may preview billing. */
  billable: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const can = useCanAny(['certification:revoke'])
  const [revoking, setRevoking] = useState(false)
  const [reason, setReason] = useState('')
  const impact = useRc2Query(`cert-impact:${projectId}:${cert.id}:${cert.version}`, () =>
    certificates.impact(projectId, cert.id),
  )
  const body: rc3.CertificateAction = {
    action: 'revoke',
    expected_version: cert.version,
    reason: reason.trim(),
  }
  return (
    <Drawer
      open
      title={name}
      subtitle={`Version ${cert.version} · ${cert.status}`}
      onClose={onClose}
    >
      <div className="flex flex-col gap-4">
        <p className="text-body">
          {cert.scope.kind} scope, certified on {cert.certified_on}.
        </p>
        {billable && (
          <p className="text-body">
            <ReadyToBill id={cert.id} />
          </p>
        )}
        {impact.status === 'ready' && <ImpactView impact={impact.data} />}
        {cert.status === 'certified' && cert.allowed_actions.includes('revoke') && (
          <Button variant="danger" disabled={!can} onClick={() => setRevoking(true)}>
            Revoke certificate
          </Button>
        )}
        <section aria-label="History">
          <h3 className="text-label font-medium">History</h3>
          <ol className="mt-1 flex flex-col gap-1 text-body">
            {cert.history.map((h) => (
              <li key={h.id}>
                {label(h.action)} · {new Date(h.occurred_at).toLocaleString('en-IN')}
                {h.reason ? ` · ${h.reason}` : ''}
              </li>
            ))}
          </ol>
        </section>
      </div>
      {revoking && (
        <ActionDialog
          title="Revoke certificate"
          subtitle="Invoices it released become adjustments to review."
          intent={`cert:${cert.id}:revoke`}
          body={body}
          run={(key) => certificates.act(projectId, key, cert.id, body)}
          canConfirm={reason.trim().length >= 3}
          danger
          onClose={() => setRevoking(false)}
          onDone={onChanged}
        >
          <FormField label="Reason" required>
            <Textarea maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          </FormField>
        </ActionDialog>
      )}
    </Drawer>
  )
}
