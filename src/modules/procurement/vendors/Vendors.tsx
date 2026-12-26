import { useState } from 'react'
import { Route, Routes, useNavigate } from 'react-router-dom'
import { Button, Card, FormField, Input, Textarea } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import type { rc5 } from '@shared/api/planning'
import {
  ActionBar,
  AuditTrail,
  Boundary,
  DraftFooter,
  EvidenceList,
  EvidenceUpload,
  OptionSelect,
  RecordHeader,
  Register,
  docPath,
  screen,
  useAccess,
  useAllClean,
  useDraft,
  useRecord,
  viewPermission,
  Workspace,
  type Status,
} from '../core'
import { EDITABLE, Facts, IntInput, RecordRoute, Section, useCanPrepare } from '../setup/kit'
import { BENEFICIARY_CREATE, BENEFICIARY_VIEW, BeneficiaryLine, BeneficiaryRoute, ProposeBeneficiaryDialog, useBeneficiary } from './Beneficiary'

type Vendor = rc5.Rc5Vendor
type VendorRecord = rc5.Rc5VendorRecord

const CLASS_LABEL: Record<Vendor['classification'], string> = {
  manufacturer: 'Manufacturer',
  dealer: 'Dealer or distributor',
  service: 'Service provider',
  other: 'Other',
}
const VENDOR_STATUSES: readonly Status[] = ['draft', 'submitted', 'returned', 'rejected', 'approved', 'active', 'suspended', 'cancelled']

/** P03 Suppliers and beneficiaries. */
export function VendorsPage() {
  return (
    <Routes>
      <Route index element={<VendorHome />} />
      <Route path="new" element={<NewVendor />} />
      <Route path="beneficiaries/:id" element={<BeneficiaryRoute />} />
      <Route path=":id" element={<RecordRoute screenId="P03" kind="vendor" render={(id) => <VendorDetail id={id} />} />} />
    </Routes>
  )
}

function VendorHome() {
  const nav = useNavigate()
  const prepare = useCanPrepare('vendor')
  return (
    <Workspace
      id="P03"
      actions={
        prepare ? (
          <Button variant="primary" onClick={() => nav(`${screen('P03').path}/new`)}>
            Register supplier
          </Button>
        ) : undefined
      }
    >
      <Register
        kind="vendor"
        statuses={VENDOR_STATUSES}
        filters={['status', 'search', 'dates']}
        empty={{ title: 'No suppliers match', hint: 'Suppliers registered for this project, and shared ones serving it, appear here.' }}
      />
    </Workspace>
  )
}

const BLANK: Vendor = {
  legal_name: '',
  code: '',
  classification: '' as Vendor['classification'],
  contact: '',
  email: '',
  phone: '',
  address: '',
  payment_days: Number.NaN,
  evidence: [],
}

function NewVendor() {
  const nav = useNavigate()
  return (
    <Workspace id="P03" record="New supplier">
      <Card>
        <VendorEditor initial={BLANK} onSaved={(r) => nav(docPath('vendor', r.id))} onCancel={() => nav(screen('P03').path)} />
      </Card>
    </Workspace>
  )
}

const isDuplicate = (i: rc5.Rc5Variance) => /duplicate/i.test(i.code)

function VendorEditor({
  initial,
  existing,
  onSaved,
  onCancel,
  onReload,
}: {
  initial: Vendor
  existing?: VendorRecord
  onSaved: (r: VendorRecord) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const draft = useDraft('vendor', initial, existing ? { id: existing.id, version: existing.version } : null)
  const prepare = useCanPrepare('vendor')
  const d = draft.data
  const e = draft.fields
  const set = (patch: Partial<Vendor>) => draft.setData((x) => ({ ...x, ...patch }))
  const dupes = draft.preview?.issues.filter(isDuplicate) ?? []
  const text = (k: 'legal_name' | 'code' | 'contact' | 'email' | 'phone', label: string, type = 'text') => (
    <FormField label={label} required error={e[k]}>
      <Input type={type} value={d[k]} maxLength={500} onChange={(ev) => set({ [k]: ev.target.value } as Partial<Vendor>)} />
    </FormField>
  )
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {text('legal_name', 'Legal name')}
        <FormField label="Supplier code" required error={e.code}>
          {/* Kept as typed: leading zeros are part of the code. */}
          <Input value={d.code} maxLength={500} spellCheck={false} onChange={(ev) => set({ code: ev.target.value })} />
        </FormField>
        <FormField label="Classification" required error={e.classification}>
          <NamedSelect
            placeholder="Choose…"
            options={Object.entries(CLASS_LABEL).map(([id, label]) => ({ id, label }))}
            value={d.classification}
            onChange={(v) => set({ classification: v as Vendor['classification'] })}
          />
        </FormField>
        <FormField label="Tax registration (GSTIN)" error={e.tax_registration}>
          <Input
            value={d.tax_registration ?? ''}
            maxLength={500}
            spellCheck={false}
            onChange={(ev) => set({ tax_registration: ev.target.value || undefined })}
          />
        </FormField>
        {text('contact', 'Contact person')}
        {text('email', 'Email', 'email')}
        {text('phone', 'Phone', 'tel')}
        <FormField label="Payment terms (days)" required error={e.payment_days}>
          <IntInput value={d.payment_days} onChange={(v) => set({ payment_days: v })} />
        </FormField>
        {existing && (
          <FormField label="Approved beneficiary" error={e.beneficiary_token}>
            <OptionSelect
              kind="beneficiary"
              parentId={existing.id}
              value={d.beneficiary_token ?? ''}
              placeholder="None"
              onChange={(v) => set({ beneficiary_token: v || undefined })}
            />
          </FormField>
        )}
      </div>
      <FormField label="Registered address" required error={e.address}>
        <Textarea maxLength={500} value={d.address} onChange={(ev) => set({ address: ev.target.value })} />
      </FormField>
      <div className="flex flex-col gap-1">
        <span className="text-label font-medium">Registration and identity proofs</span>
        <EvidenceUpload purpose="vendor" value={d.evidence} onChange={(ids) => set({ evidence: ids })} />
        {e.evidence && <p className="text-caption text-danger">{e.evidence}</p>}
      </div>
      {dupes.length > 0 && (
        <div role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
          <p className="font-semibold">Possible duplicate supplier</p>
          <ul className="ml-4 list-disc">
            {dupes.map((i) => (
              <li key={`${i.code}:${i.message}`}>{i.message}</li>
            ))}
          </ul>
          <p>Check the existing record before saving; the same supplier serving another project is reused, not registered again.</p>
        </div>
      )}
      <DraftFooter draft={draft} revising={Boolean(existing)} canEdit={prepare} onReload={onReload} onSaved={(r) => onSaved(r)} />
      {onCancel && (
        <Button variant="ghost" className="self-start" onClick={onCancel}>
          Cancel
        </Button>
      )}
    </div>
  )
}

/** P03 supplier detail: profile, registration, evidence, beneficiaries, holds and history. Reusable by the approvals screen. */
export function VendorDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const q = useRecord('vendor', id)
  const prepare = useCanPrepare('vendor')
  const [editing, setEditing] = useState(false)
  const done = () => {
    q.reload()
    onChanged?.()
  }
  return (
    <div className="flex flex-col gap-4">
      <Boundary state={q} what="The supplier">
        {(r) => (
          <>
            <RecordHeader kind="vendor" record={r} actions={<VendorActions r={r} onDone={done} />}>
              {prepare && EDITABLE.has(r.status) && !editing && (
                <Button size="sm" className="self-start" onClick={() => setEditing(true)}>
                  Edit
                </Button>
              )}
              {editing ? (
                <VendorEditor
                  key={r.version}
                  initial={r.data}
                  existing={r}
                  onCancel={() => setEditing(false)}
                  onReload={done}
                  onSaved={() => {
                    setEditing(false)
                    done()
                  }}
                />
              ) : (
                <>
                  <Facts
                    items={[
                      ['Legal name', r.data.legal_name],
                      ['Supplier code', <span key="c" className="font-mono">{r.data.code}</span>],
                      ['Classification', CLASS_LABEL[r.data.classification] ?? r.data.classification],
                      ['Tax registration', r.data.tax_registration ?? '—'],
                      ['Contact', r.data.contact],
                      ['Email', r.data.email],
                      ['Phone', r.data.phone],
                      ['Payment terms', `${r.data.payment_days} days`],
                      ['Address', r.data.address],
                    ]}
                  />
                  <div>
                    <h3 className="mb-1 text-label font-semibold">Proofs</h3>
                    <EvidenceList ids={r.data.evidence} />
                  </div>
                </>
              )}
            </RecordHeader>
            <Beneficiaries vendor={r} onChanged={done} />
            <Holds vendorId={r.id} />
            <AuditTrail subjectId={r.id} />
          </>
        )}
      </Boundary>
    </div>
  )
}

/** Submit only once every proof is clean; other actions as the server lists them. */
function VendorActions({ r, onDone }: { r: VendorRecord; onDone: () => void }) {
  const clean = useAllClean(r.data.evidence)
  return (
    <div className="flex flex-col gap-1">
      <ActionBar kind="vendor" record={r} onDone={onDone} hide={clean === true ? [] : ['submit']} />
      {r.actions.includes('submit') && clean !== true && (
        <p className="text-caption text-foreground-muted">
          {clean === null ? 'Submit is offered once every proof has finished scanning.' : 'A proof is not clean: replace it before submitting.'}
        </p>
      )}
    </div>
  )
}

function Beneficiaries({ vendor, onChanged }: { vendor: VendorRecord; onChanged: () => void }) {
  const { can } = useAccess()
  const [proposing, setProposing] = useState(false)
  const token = vendor.data.beneficiary_token
  const current = useBeneficiary(token)
  if (!can(BENEFICIARY_VIEW) && !can(BENEFICIARY_CREATE)) return null
  return (
    <Section
      title="Bank beneficiary"
      actions={
        can(BENEFICIARY_CREATE) ? (
          <Button size="sm" onClick={() => setProposing(true)}>
            {token ? 'Propose a bank change' : 'Propose a beneficiary'}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        {can(BENEFICIARY_VIEW) && (
          <div>
            <h3 className="mb-1 text-label font-semibold">In use</h3>
            {!token ? (
              <p className="text-caption text-foreground-muted">No approved beneficiary is linked to this supplier.</p>
            ) : (
              <Boundary state={current} what="The beneficiary">
                {(b) => <BeneficiaryLine b={b} />}
              </Boundary>
            )}
          </div>
        )}
        {can(BENEFICIARY_VIEW) && (
          <Register
            kind="beneficiary"
            prefix="b."
            fixed={{ vendor_id: vendor.id }}
            filters={['status']}
            statuses={['draft', 'submitted', 'approved', 'active', 'rejected', 'suspended', 'superseded']}
            title={<h3 className="text-label font-semibold">Proposals and history (including suspensions)</h3>}
            empty={{ title: 'No beneficiary proposals' }}
          />
        )}
      </div>
      {proposing && (
        <ProposeBeneficiaryDialog
          vendorId={vendor.id}
          replacesId={token}
          onClose={() => {
            setProposing(false)
            onChanged()
          }}
        />
      )}
    </Section>
  )
}

/** Payment proposals for this supplier that are on hold (for instance after a bank change). */
function Holds({ vendorId }: { vendorId: string }) {
  const { can } = useAccess()
  if (!can(viewPermission('payment'))) return null
  return (
    <Register
      kind="payment"
      prefix="h."
      fixed={{ vendor_id: vendorId, status: 'held' }}
      filters={[]}
      title={<h2 className="text-subheading font-semibold">Payment holds</h2>}
      empty={{ title: 'No payment proposal is on hold for this supplier' }}
    />
  )
}
