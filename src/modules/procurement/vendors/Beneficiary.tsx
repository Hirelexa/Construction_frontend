import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, FormField, Input, Modal, Textarea, useToast } from '@shared/components'
import { IntentKeys, operationOf, type rc5 } from '@shared/api/planning'
import { ApiError } from '@shared/api/client'
import {
  actionLabel,
  AuditTrail,
  beneficiaries,
  Boundary,
  describeError,
  docPath,
  EvidenceList,
  EvidenceUpload,
  fieldErrors,
  invalidateProcurement,
  RequestId,
  StatusBadge,
  useAccess,
  useAllClean,
  useOptionLabel,
  useP5Query,
  Workspace,
} from '../core'
import { Facts, Section } from '../setup/kit'

type Beneficiary = rc5.Rc5Beneficiary

export const BENEFICIARY_VIEW = operationOf('rc5GetBeneficiary').permission ?? ''
export const BENEFICIARY_CREATE = operationOf('rc5ProposeBeneficiary').permission ?? ''

export function useBeneficiary(id: string | undefined) {
  const { projectId, can } = useAccess()
  return useP5Query(`ben:${projectId}:${id ?? ''}`, () => beneficiaries.get(projectId, id as string), Boolean(id) && can(BENEFICIARY_VIEW))
}

/** The masked line of one beneficiary: holder, bank and the masked account. Never more. */
export function BeneficiaryLine({ b }: { b: Beneficiary }) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="font-mono">{b.masked_account}</span>
      <span>
        {b.holder} · {b.bank_name}
      </span>
      <StatusBadge status={b.status} />
      <Badge tone={b.verified ? 'success' : 'warning'}>{b.verified ? 'Verified' : 'Not verified'}</Badge>
    </span>
  )
}

/** Route frame for /procurement/vendors/beneficiaries/:id. */
export function BeneficiaryRoute() {
  const { id } = useParams()
  const q = useBeneficiary(id)
  return (
    <Workspace id="P03" record={q.data ? `Beneficiary ${q.data.masked_account}` : 'Beneficiary'}>
      {id ? <BeneficiaryDetail id={id} /> : null}
    </Workspace>
  )
}

/**
 * One beneficiary proposal or active beneficiary, masked: holder, bank, masked account, proof and verification. Submit, verify
 * (with verification evidence), approve, reject and suspend are separate, independent steps. Reusable by the approvals screen.
 */
export function BeneficiaryDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const { can } = useAccess()
  const q = useBeneficiary(id)
  const vendor = useOptionLabel('vendor')
  if (!can(BENEFICIARY_VIEW))
    return <p className="text-caption text-foreground-muted">Your role cannot view beneficiaries.</p>
  return (
    <div className="flex flex-col gap-4">
      <Boundary state={q} what="The beneficiary">
        {(b) => (
          <>
            <Section title="Beneficiary" actions={<BeneficiaryActions b={b} onDone={() => (q.reload(), onChanged?.())} />}>
              <div className="flex flex-col gap-4">
                <Facts
                  items={[
                    ['Status', <StatusBadge key="s" status={b.status} />],
                    ['Version', `v${b.version}`],
                    [
                      'Supplier',
                      <Link key="v" className="text-brand hover:underline" to={docPath('vendor', b.vendor_id)}>
                        {vendor(b.vendor_id)}
                      </Link>,
                    ],
                    ['Account holder', b.holder],
                    ['Bank', b.bank_name],
                    ['Account', <span key="a" className="font-mono">{b.masked_account}</span>],
                    ['Verification', b.verified ? 'Verified with evidence' : 'Not yet verified'],
                    b.approval_id ? ['Open review', b.approval_id.slice(0, 8)] : null,
                  ]}
                />
                <div>
                  <h3 className="mb-1 text-label font-semibold">Proof of account</h3>
                  <EvidenceList ids={[b.proof_id]} />
                </div>
                <p className="text-caption text-foreground-muted">
                  Bank details are shown masked only. A change is a new proposal that needs clean proof, independent verification and
                  independent approval; payment proposals using an older beneficiary are held until then.
                </p>
              </div>
            </Section>
            <AuditTrail subjectId={b.id} />
          </>
        )}
      </Boundary>
    </div>
  )
}

const BEN_DANGER = new Set(['reject', 'suspend'])

function BeneficiaryActions({ b, onDone }: { b: Beneficiary; onDone: () => void }) {
  const { canAction } = useAccess()
  const [open, setOpen] = useState<Beneficiary['actions'][number] | null>(null)
  if (b.actions.length === 0) return null
  const rows = b.actions.map((a) => [a, canAction('beneficiary', b, a)] as const)
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Beneficiary actions">
        {rows.map(([a, v]) => (
          <Button
            key={a}
            size="sm"
            variant={a === 'approve' ? 'primary' : BEN_DANGER.has(a) ? 'danger' : 'outline'}
            disabled={!v.ok}
            title={v.reason ?? undefined}
            onClick={() => setOpen(a)}
          >
            {actionLabel(a)}
          </Button>
        ))}
      </div>
      {rows.some(([, v]) => !v.ok) && (
        <p className="text-caption text-foreground-muted">
          {rows
            .filter(([, v]) => v.reason)
            .map(([a, v]) => `${actionLabel(a)}: ${v.reason}`)
            .join(' · ')}
        </p>
      )}
      {open && (
        <BeneficiaryActionDialog
          b={b}
          action={open as rc5.Rc5BeneficiaryAction['action']}
          onClose={() => setOpen(null)}
          onDone={() => {
            setOpen(null)
            onDone()
          }}
        />
      )}
    </div>
  )
}

const BEN_EFFECT: Record<string, string> = {
  submit: 'Sends this proposal for verification and approval. It cannot be changed while under review.',
  verify: 'Records that you checked the account against independent evidence. Attach that evidence.',
  approve: 'Approves the verified beneficiary. Payment proposals may then use it.',
  reject: 'Rejects the proposal. The current beneficiary, if any, stays as it is.',
  suspend: 'Suspends the beneficiary. Payment proposals using it are held.',
}

function BeneficiaryActionDialog({
  b,
  action,
  onClose,
  onDone,
}: {
  b: Beneficiary
  action: rc5.Rc5BeneficiaryAction['action']
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useAccess()
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [reason, setReason] = useState('')
  const [evidence, setEvidence] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const clean = useAllClean(evidence)
  const decision = action === 'approve' || action === 'reject'
  const missingApproval = decision && !b.approval_id
  const needsEvidence = action === 'verify'
  const evidenceOk = !needsEvidence || (evidence.length === 1 && clean === true)
  const stale = error instanceof ApiError && error.status === 409
  const body: rc5.Rc5BeneficiaryAction = {
    expected_version: b.version,
    action,
    reason: reason.trim(),
    ...(decision && b.approval_id ? { approval_id: b.approval_id } : {}),
    ...(needsEvidence && evidence[0] ? { verification_evidence_id: evidence[0] } : {}),
  }
  const go = async () => {
    setBusy(true)
    setError(null)
    const intent = `ben:${b.id}:${b.version}:${action}`
    try {
      await beneficiaries.act(projectId, keys.current.keyFor(intent, body), b.id, body)
      keys.current.settle(intent)
      invalidateProcurement()
      toast(`${actionLabel(action)}: done`)
      onDone()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  const fe = fieldErrors(error)
  return (
    <Modal
      open
      onClose={onClose}
      closeOnBackdrop={!busy}
      title={actionLabel(action)}
      subtitle={`Beneficiary ${b.masked_account} · version ${b.version}`}
      footer={
        <>
          <Button onClick={onClose}>{stale ? 'Close and reload' : 'Cancel'}</Button>
          <Button
            variant={BEN_DANGER.has(action) ? 'danger' : 'primary'}
            disabled={busy || stale || missingApproval || !evidenceOk || reason.trim().length < 3}
            onClick={() => void go()}
          >
            {busy ? 'Working…' : 'Confirm'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-body">{BEN_EFFECT[action]}</p>
        {missingApproval && (
          <p role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
            There is no open review for this version, so no decision can be recorded.
          </p>
        )}
        {needsEvidence && (
          <div className="flex flex-col gap-1">
            <span className="text-label font-medium">Verification evidence (one clean file) *</span>
            <EvidenceUpload purpose="vendor" value={evidence} onChange={(ids) => setEvidence(ids.slice(-1))} label="Attach verification evidence" />
            {evidence.length === 1 && clean === null && <p className="text-caption text-foreground-muted">Waiting for the scan…</p>}
            {evidence.length === 1 && clean === false && <p className="text-caption text-danger">This file is not clean and cannot be used.</p>}
            {fe.verification_evidence_id && <p className="text-caption text-danger">{fe.verification_evidence_id}</p>}
          </div>
        )}
        <FormField label="Reason" required error={fe.reason}>
          <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
        {error ? (
          <div role="alert" className="text-body text-danger">
            {describeError(error)}
            <RequestId error={error} />
          </div>
        ) : null}
      </div>
    </Modal>
  )
}

/**
 * Propose a new or replacement beneficiary. The account details live only in this dialog's own state: never prefilled, never
 * echoed, never in the URL, a draft or browser storage, and gone when the dialog closes. The idempotency key is kept apart from
 * the details (it is renewed whenever an entry changes), so nothing sensitive is held for a retry either.
 */
export function ProposeBeneficiaryDialog({
  vendorId,
  replacesId,
  onClose,
}: {
  vendorId: string
  replacesId?: string
  onClose: () => void
}) {
  const { projectId } = useAccess()
  const toast = useToast()
  const nav = useNavigate()
  const key = useRef<string | null>(null)
  const [holder, setHolder] = useState('')
  const [bank, setBank] = useState('')
  const [routing, setRouting] = useState('')
  const [account, setAccount] = useState('')
  const [again, setAgain] = useState('')
  const [proof, setProof] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const [replace, setReplace] = useState(Boolean(replacesId))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const clean = useAllClean(proof)
  const touch = <T,>(set: (v: T) => void) => (v: T) => {
    key.current = null
    set(v)
  }
  const wipe = () => {
    setHolder('')
    setBank('')
    setRouting('')
    setAccount('')
    setAgain('')
    key.current = null
  }
  const close = () => {
    wipe()
    onClose()
  }
  const mismatch = again.length > 0 && again !== account
  const ok =
    holder.trim() && bank.trim() && routing.trim() && account.trim() && again === account && proof.length === 1 && clean === true && reason.trim().length >= 3
  const go = async () => {
    setBusy(true)
    setError(null)
    key.current ??= crypto.randomUUID()
    try {
      const b = await beneficiaries.propose(projectId, key.current, {
        vendor_id: vendorId,
        holder: holder.trim(),
        bank_name: bank.trim(),
        routing_code: routing.trim(),
        account_number: account.trim(),
        proof_id: proof[0],
        ...(replace && replacesId ? { replaces_id: replacesId } : {}),
        reason: reason.trim(),
      })
      wipe()
      invalidateProcurement()
      toast('Beneficiary proposed. Submit it for verification next.')
      onClose()
      nav(docPath('beneficiary', b.id))
    } catch (e) {
      // What was typed stays in this dialog so it can be corrected; nothing is copied anywhere else.
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  const fe = fieldErrors(error)
  const secret = { autoComplete: 'off', spellCheck: false, autoCorrect: 'off', autoCapitalize: 'off' } as const
  return (
    <Modal
      open
      onClose={close}
      closeOnBackdrop={false}
      title={replacesId ? 'Propose a bank change' : 'Propose a beneficiary'}
      subtitle="Write-only: these details are never shown again, only a masked form."
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" disabled={busy || !ok} onClick={() => void go()}>
            {busy ? 'Sending…' : 'Propose'}
          </Button>
        </>
      }
    >
      <form className="flex flex-col gap-3" autoComplete="off" onSubmit={(e) => e.preventDefault()}>
        <FormField label="Account holder" required error={fe.holder}>
          <Input {...secret} value={holder} maxLength={500} onChange={(e) => touch(setHolder)(e.target.value)} />
        </FormField>
        <FormField label="Bank" required error={fe.bank_name}>
          <Input {...secret} value={bank} maxLength={500} onChange={(e) => touch(setBank)(e.target.value)} />
        </FormField>
        <FormField label="Routing code (IFSC)" required error={fe.routing_code}>
          <Input {...secret} type="password" value={routing} maxLength={500} onChange={(e) => touch(setRouting)(e.target.value)} />
        </FormField>
        <FormField label="Account number" required error={fe.account_number}>
          <Input {...secret} type="password" value={account} maxLength={500} onChange={(e) => touch(setAccount)(e.target.value)} />
        </FormField>
        <FormField label="Re-enter account number" required error={mismatch ? 'The two entries differ' : undefined}>
          <Input {...secret} type="password" value={again} maxLength={500} onChange={(e) => touch(setAgain)(e.target.value)} />
        </FormField>
        <div className="flex flex-col gap-1">
          <span className="text-label font-medium">Proof of account (one clean file) *</span>
          <EvidenceUpload purpose="vendor" value={proof} onChange={(ids) => touch(setProof)(ids.slice(-1))} label="Attach a cancelled cheque or bank letter" />
          {proof.length === 1 && clean === null && <p className="text-caption text-foreground-muted">Waiting for the scan…</p>}
          {proof.length === 1 && clean === false && <p className="text-caption text-danger">This file is not clean and cannot be used.</p>}
          {fe.proof_id && <p className="text-caption text-danger">{fe.proof_id}</p>}
        </div>
        {replacesId && (
          <label className="flex items-center gap-2 text-body">
            <input type="checkbox" checked={replace} onChange={(e) => touch(setReplace)(e.target.checked)} />
            Replaces the current beneficiary (it stays in use until the new one is approved)
          </label>
        )}
        <FormField label="Reason" required error={fe.reason}>
          <Textarea maxLength={1000} value={reason} onChange={(e) => touch(setReason)(e.target.value)} />
        </FormField>
        {error ? (
          <div role="alert" className="text-body text-danger">
            {describeError(error)}
            <RequestId error={error} />
          </div>
        ) : null}
      </form>
    </Modal>
  )
}
