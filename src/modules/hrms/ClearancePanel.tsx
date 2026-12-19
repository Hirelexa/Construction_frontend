import { useEffect, useState, type FormEvent } from 'react'
import { ExternalLink, Link2 } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  FormField,
  Input,
  Modal,
  Segmented,
  Text,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { addDays, fmtDayYear } from '@shared/utils/format'
import OptionField from './OptionField'
import { TableShimmer } from './TableShimmer'
import {
  gatePassUrl,
  issueGatePass,
  loadGatePasses,
  loadReadiness,
  PPE_OPTIONS,
  revokeGatePass,
  saveClearance,
  warningLabel,
  type Clearance,
  type GatePass,
  type GatePassStatus,
  type InductionStatus,
  type MedicalFitness,
} from './clearanceApi'
import { GatePassCard } from './GatePassView'
import ListSearch from './ListSearch'
import { PASS_TONE, printGatePass } from './gatePassPrint'
import { localDate } from './portals/site/today'

type View = 'readiness' | 'passes'

/** Copy the link a pass's QR code opens; says what happened, for a toast. */
async function copyCheckLink(token: string): Promise<string> {
  try {
    await navigator.clipboard.writeText(gatePassUrl(token))
    return 'Gate check link copied.'
  } catch {
    return 'Could not copy the link. Use "Open gate check" instead.'
  }
}

const DOC_TONE: Record<Clearance['document_compliance'], BadgeTone> = {
  compliant: 'success',
  pending: 'warning',
  missing: 'danger',
  expired: 'danger',
}
const INDUCTION_TONE: Record<InductionStatus, BadgeTone> = {
  passed: 'success',
  pending: 'warning',
  expired: 'danger',
}
const MEDICAL_TONE: Record<MedicalFitness, BadgeTone> = {
  fit: 'success',
  pending: 'warning',
  unfit: 'danger',
  expired: 'danger',
}

function Cell({ label, value, tone }: { label: string; value: string; tone: BadgeTone }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] uppercase tracking-wide text-foreground-muted">{label}</span>
      <Badge tone={tone}>{value}</Badge>
    </div>
  )
}

/**
 * The readiness matrix (SITE-013): every deployed worker with documents, induction, medical
 * fitness, PPE and gate pass side by side. A gap is a warning badge, never a block: the worker can
 * still be deployed and marked present while the records catch up.
 */
export default function ClearancePanel({
  canManage,
  projects = [],
}: {
  canManage: boolean
  projects?: readonly { value: string; label: string }[]
}) {
  const toast = useToast()
  const [view, setView] = useState<View>('readiness')
  const [projectId, setProjectId] = useState('')
  const [onlyWarnings, setOnlyWarnings] = useState(false)
  const [passStatus, setPassStatus] = useState<GatePassStatus | ''>('active')
  const [revision, setRevision] = useState(0)
  const [editing, setEditing] = useState<Clearance | null>(null)
  const [issuing, setIssuing] = useState<Clearance | null>(null)
  const [showing, setShowing] = useState<GatePass | null>(null)
  const [revoking, setRevoking] = useState<{ id: string; label: string } | null>(null)
  const bump = () => setRevision((n) => n + 1)

  // Searched on the server (worker name, code or mobile; or a pass number), a moment after
  // typing stops.
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    const wait = window.setTimeout(() => setQ(search.trim()), 300)
    return () => window.clearTimeout(wait)
  }, [search])

  const matrix = useAsync(
    `hrms:clearance:matrix:${projectId}:${onlyWarnings}:${q}:${revision}`,
    () => loadReadiness({ project_id: projectId, only_warnings: onlyWarnings, q }),
    { enabled: view === 'readiness' },
  )
  const passes = useAsync(
    `hrms:clearance:passes:${projectId}:${passStatus}:${q}:${revision}`,
    () => loadGatePasses({ project_id: projectId, pass_status: passStatus, q }),
    { enabled: view === 'passes' },
  )
  const settled = q === search.trim()

  const openPass = async (row: Clearance) => {
    try {
      const page = await loadGatePasses({
        worker_id: row.worker_id,
        project_id: row.project_id,
        pass_status: 'active',
      })
      const found = page.items.find((p) => p.id === row.gate_pass?.id)
      if (found) setShowing(found)
    } catch (error) {
      toast(errorMessage(error))
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <ListSearch
        label="Search clearances and gate passes"
        placeholder={
          view === 'readiness'
            ? 'Search by worker name, code or mobile'
            : 'Search by pass number, worker name or code'
        }
        value={search}
        onChange={setSearch}
        matched={
          !settled ? undefined : view === 'readiness' ? matrix.data?.total : passes.data?.total
        }
        noun={view === 'readiness' ? 'worker' : 'pass'}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<View>
          label="Clearance view"
          options={[
            { id: 'readiness', label: 'Readiness matrix' },
            { id: 'passes', label: 'Gate passes' },
          ]}
          value={view}
          onChange={setView}
        />
        <div className="flex flex-wrap items-center gap-3">
          {projects.length > 0 && (
            <div className="w-[220px]">
              <OptionField
                aria-label="Filter by project"
                value={projectId}
                placeholder="All projects"
                onChange={(e) => setProjectId(e.target.value)}
                options={projects}
              />
            </div>
          )}
          {view === 'readiness' ? (
            <Checkbox
              label="Only workers with warnings"
              checked={onlyWarnings}
              onChange={(e) => setOnlyWarnings(e.target.checked)}
            />
          ) : (
            <div className="w-[160px]">
              <OptionField
                aria-label="Filter by pass status"
                value={passStatus}
                placeholder="Any status"
                onChange={(e) => setPassStatus(e.target.value as GatePassStatus | '')}
                options={(['active', 'expired', 'revoked'] as const).map((s) => ({
                  value: s,
                  label: s[0].toUpperCase() + s.slice(1),
                }))}
              />
            </div>
          )}
        </div>
      </div>

      {view === 'readiness' ? (
        matrix.error !== undefined ? (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {errorMessage(matrix.error)}
          </p>
        ) : !matrix.data ? (
          <TableShimmer
            label="Loading the readiness matrix"
            columns={[
              { id: 'worker', header: 'Worker', width: 160, variant: 'double' },
              { id: 'site', header: 'Site', width: 130 },
              { id: 'clearances', header: 'Clearances', width: 180, variant: 'pill' },
              { id: 'action', header: 'Action', width: 120 },
            ]}
            rows={4}
          />
        ) : matrix.data.items.length === 0 ? (
          <EmptyState
            title={
              q
                ? 'No deployed workers match'
                : onlyWarnings
                  ? 'Every deployed worker is cleared'
                  : 'No workers deployed today'
            }
            description={
              q
                ? "Try part of the worker's name, the worker code or the mobile number."
                : 'Workers allocated to a work order today appear here with their safety readiness.'
            }
          />
        ) : (
          <>
            <Text variant="caption" tone="muted">
              {matrix.data.cleared} of {matrix.data.deployed} deployed workers cleared
              {onlyWarnings &&
                ` · ${matrix.data.total} need${matrix.data.total === 1 ? 's' : ''} attention`}
            </Text>
            <Card padded={false}>
              <ul className="divide-y divide-line">
                {matrix.data.items.map((row) => (
                  <li key={`${row.worker_id}:${row.project_id}`} className="px-4 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-[200px]">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{row.worker_name}</span>
                          <Badge tone={row.readiness === 'cleared' ? 'success' : 'warning'}>
                            {row.readiness === 'cleared'
                              ? 'Cleared'
                              : `${row.warnings.length} to fix`}
                          </Badge>
                        </div>
                        <Text variant="caption" tone="muted">
                          {row.worker_code} · {row.contractor_name} · {row.project_name}
                        </Text>
                      </div>
                      <div className="flex flex-wrap items-end gap-3">
                        <Cell
                          label="Documents"
                          value={row.document_compliance}
                          tone={DOC_TONE[row.document_compliance]}
                        />
                        <Cell
                          label="Induction"
                          value={row.induction_status}
                          tone={INDUCTION_TONE[row.induction_status]}
                        />
                        <Cell
                          label="Medical"
                          value={row.medical_fitness}
                          tone={MEDICAL_TONE[row.medical_fitness]}
                        />
                        <Cell
                          label="PPE"
                          value={row.ppe_issued ? `${row.ppe_items.length} items` : 'Not issued'}
                          tone={row.ppe_issued ? 'success' : 'warning'}
                        />
                        <Cell
                          label="Gate pass"
                          value={
                            row.gate_pass
                              ? `${row.gate_pass.pass_number} · ${row.gate_pass.status}`
                              : 'None'
                          }
                          tone={row.gate_pass ? PASS_TONE[row.gate_pass.status] : 'neutral'}
                        />
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {canManage && (
                        <Button size="sm" onClick={() => setEditing(row)}>
                          Update clearance
                        </Button>
                      )}
                      {row.gate_pass?.status === 'active' ? (
                        <>
                          <Button size="sm" onClick={() => void openPass(row)}>
                            View pass
                          </Button>
                          {canManage && (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() =>
                                setRevoking({
                                  id: row.gate_pass!.id,
                                  label: `${row.gate_pass!.pass_number} · ${row.worker_name}`,
                                })
                              }
                            >
                              Revoke pass
                            </Button>
                          )}
                        </>
                      ) : (
                        canManage && (
                          <Button size="sm" variant="primary" onClick={() => setIssuing(row)}>
                            Issue gate pass
                          </Button>
                        )
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          </>
        )
      ) : passes.error !== undefined ? (
        <p
          role="alert"
          className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
        >
          {errorMessage(passes.error)}
        </p>
      ) : !passes.data ? (
        <TableShimmer
          label="Loading gate passes"
          columns={[
            { id: 'pass', header: 'Pass', width: 130 },
            { id: 'worker', header: 'Worker', width: 160, variant: 'double' },
            { id: 'site', header: 'Site', width: 130 },
            { id: 'valid', header: 'Valid until', width: 120 },
            { id: 'status', header: 'Status', width: 100, variant: 'pill' },
          ]}
          rows={4}
        />
      ) : passes.data.items.length === 0 ? (
        <EmptyState
          title={q ? 'No gate passes match' : 'No gate passes'}
          description={
            q
              ? "Try the pass number (GP-000003) or the worker's name or code."
              : 'Issue a pass from the readiness matrix once a worker is deployed.'
          }
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {passes.data.items.map((pass) => (
              <li
                key={pass.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <div>
                    <span className="font-medium">{pass.pass_number}</span> · {pass.worker_name} ·{' '}
                    {pass.worker_code}
                  </div>
                  <Text variant="caption" tone="muted">
                    {pass.contractor_name} · {pass.project_name}
                    {pass.work_site_name ? ` · ${pass.work_site_name}` : ''} ·{' '}
                    {fmtDayYear(pass.valid_from)} to {fmtDayYear(pass.valid_to)}
                  </Text>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={PASS_TONE[pass.status]}>{pass.status}</Badge>
                  <Button size="sm" onClick={() => setShowing(pass)}>
                    View
                  </Button>
                  {canManage && pass.status === 'active' && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() =>
                        setRevoking({
                          id: pass.id,
                          label: `${pass.pass_number} · ${pass.worker_name}`,
                        })
                      }
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {editing && (
        <ClearanceForm
          row={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            bump()
            toast('Clearance saved.')
          }}
        />
      )}
      {issuing && (
        <IssuePassForm
          row={issuing}
          onClose={() => setIssuing(null)}
          onIssued={(pass) => {
            setIssuing(null)
            bump()
            setShowing(pass)
            toast(`Gate pass ${pass.pass_number} issued.`)
          }}
        />
      )}
      {showing && (
        <Modal
          open
          title={`Gate pass ${showing.pass_number}`}
          onClose={() => setShowing(null)}
          footer={
            <>
              <Button onClick={() => setShowing(null)}>Done</Button>
              <Button
                onClick={() => void copyCheckLink(showing.qr_token).then(toast)}
                title="Copy the link the QR code opens"
              >
                <Link2 size={14} className="mr-1" />
                Copy link
              </Button>
              <Button
                onClick={() => window.open(gatePassUrl(showing.qr_token), '_blank', 'noopener')}
                title="Open the page the gate sees when it scans this pass"
              >
                <ExternalLink size={14} className="mr-1" />
                Open gate check
              </Button>
              <Button variant="primary" onClick={() => void printGatePass(showing)}>
                Print pass
              </Button>
            </>
          }
        >
          <GatePassCard pass={showing} />
        </Modal>
      )}
      {revoking && (
        <RevokeForm
          target={revoking}
          onClose={() => setRevoking(null)}
          onRevoked={() => {
            setRevoking(null)
            bump()
            toast('Gate pass revoked.')
          }}
        />
      )}
    </div>
  )
}

function ClearanceForm({
  row,
  onClose,
  onSaved,
}: {
  row: Clearance
  onClose: () => void
  onSaved: () => void
}) {
  const today = localDate()
  const [induction, setInduction] = useState<InductionStatus>(row.induction_status)
  const [inductionDate, setInductionDate] = useState(row.induction_date ?? today)
  const [medical, setMedical] = useState<MedicalFitness>(row.medical_fitness)
  const [validTo, setValidTo] = useState(row.medical_valid_to ?? addDays(today, 180))
  const [ppeIssued, setPpeIssued] = useState(row.ppe_issued)
  const [items, setItems] = useState<string[]>(
    row.ppe_issued ? row.ppe_items : ['Helmet', 'Safety shoes'],
  )
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const toggle = (item: string) =>
    setItems((list) => (list.includes(item) ? list.filter((i) => i !== item) : [...list, item]))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setProblem(null)
    try {
      await saveClearance(row.worker_id, {
        project_id: row.project_id,
        induction_status: induction,
        induction_date: induction === 'pending' ? null : inductionDate,
        medical_fitness: medical,
        // Only a fit certificate takes the date entered; an expired one keeps the date it ran
        // out on; pending or unfit has none.
        medical_valid_to:
          medical === 'fit' ? validTo : medical === 'expired' ? row.medical_valid_to : null,
        ppe_issued: ppeIssued,
        ppe_items: ppeIssued ? items : [],
      })
      onSaved()
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title={`Safety clearance · ${row.worker_name}`}
      subtitle={`${row.worker_code} · ${row.project_name ?? ''}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="clearance-form" disabled={busy}>
            Save clearance
          </Button>
        </>
      }
    >
      <form id="clearance-form" className="flex flex-col gap-4" onSubmit={(e) => void submit(e)}>
        <Text variant="caption" tone="muted">
          Documents: {row.document_compliance}. Documents are verified on the worker's record.
        </Text>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Safety induction">
            <OptionField
              value={induction}
              onChange={(e) => setInduction(e.target.value as InductionStatus)}
              options={[
                { value: 'pending', label: 'Pending' },
                { value: 'passed', label: 'Passed' },
                { value: 'expired', label: 'Expired' },
              ]}
            />
          </FormField>
          <FormField label="Induction date" required={induction === 'passed'}>
            <Input
              type="date"
              value={inductionDate}
              max={today}
              disabled={induction === 'pending'}
              onChange={(e) => setInductionDate(e.target.value)}
              required={induction === 'passed'}
            />
          </FormField>
          <FormField label="Medical fitness">
            <OptionField
              value={medical}
              onChange={(e) => setMedical(e.target.value as MedicalFitness)}
              options={[
                { value: 'pending', label: 'Pending' },
                { value: 'fit', label: 'Fit' },
                { value: 'unfit', label: 'Unfit' },
                { value: 'expired', label: 'Expired' },
              ]}
            />
          </FormField>
          <FormField label="Medical valid to" required={medical === 'fit'}>
            <Input
              type="date"
              value={validTo}
              min={today}
              disabled={medical !== 'fit'}
              onChange={(e) => setValidTo(e.target.value)}
              required={medical === 'fit'}
            />
          </FormField>
        </div>
        <fieldset className="flex flex-col gap-2">
          <Checkbox
            label="PPE issued"
            checked={ppeIssued}
            onChange={(e) => setPpeIssued(e.target.checked)}
          />
          {ppeIssued && (
            <div className="flex flex-wrap gap-x-4 gap-y-2 pl-6">
              {PPE_OPTIONS.map((item) => (
                <Checkbox
                  key={item}
                  label={item}
                  checked={items.includes(item)}
                  onChange={() => toggle(item)}
                />
              ))}
            </div>
          )}
        </fieldset>
        {problem && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {problem}
          </p>
        )}
      </form>
    </Modal>
  )
}

function IssuePassForm({
  row,
  onClose,
  onIssued,
}: {
  row: Clearance
  onClose: () => void
  onIssued: (pass: GatePass) => void
}) {
  const today = localDate()
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(
    row.medical_valid_to &&
      row.medical_valid_to > today &&
      row.medical_valid_to < addDays(today, 90)
      ? row.medical_valid_to
      : addDays(today, 30),
  )
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setProblem(null)
    try {
      onIssued(
        await issueGatePass({
          worker_id: row.worker_id,
          project_id: row.project_id,
          valid_from: from,
          valid_to: to,
        }),
      )
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title={`Issue gate pass · ${row.worker_name}`}
      subtitle={`${row.worker_code} · ${row.project_name ?? ''}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="gate-pass-form" disabled={busy}>
            Issue pass
          </Button>
        </>
      }
    >
      <form id="gate-pass-form" className="flex flex-col gap-4" onSubmit={(e) => void submit(e)}>
        {row.warnings.length > 0 && (
          <div className="rounded-control bg-warning-soft px-3 py-2 text-caption text-warning">
            Not fully cleared: {row.warnings.map(warningLabel).join(', ')}. You can still issue the
            pass; the warnings show on it until they are fixed.
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Valid from" required>
            <Input
              type="date"
              value={from}
              min={today}
              onChange={(e) => setFrom(e.target.value)}
              required
            />
          </FormField>
          <FormField label="Valid to" required>
            <Input
              type="date"
              value={to}
              min={from}
              max={addDays(from, 366)}
              onChange={(e) => setTo(e.target.value)}
              required
            />
          </FormField>
        </div>
        {problem && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {problem}
          </p>
        )}
      </form>
    </Modal>
  )
}

function RevokeForm({
  target,
  onClose,
  onRevoked,
}: {
  target: { id: string; label: string }
  onClose: () => void
  onRevoked: () => void
}) {
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setProblem(null)
    try {
      await revokeGatePass(target.id, reason.trim())
      onRevoked()
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title="Revoke gate pass"
      subtitle={target.label}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Keep it</Button>
          <Button variant="danger" type="submit" form="revoke-pass-form" disabled={busy}>
            Revoke pass
          </Button>
        </>
      }
    >
      <form id="revoke-pass-form" className="flex flex-col gap-3" onSubmit={(e) => void submit(e)}>
        <FormField label="Reason" required>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="For example: left the site, failed medical"
            minLength={3}
            maxLength={300}
            required
          />
        </FormField>
        {problem && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {problem}
          </p>
        )}
      </form>
    </Modal>
  )
}
