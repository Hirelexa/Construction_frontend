import { useState } from 'react'
import { Building2 } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Text,
  useToast,
  type Column,
} from '@shared/components'
import { useRevision } from './helpers'
import OptionField from './OptionField'
import { Problem } from './ui'
import {
  createContractorFull,
  inviteContractorUser,
  listContractorsFull,
  listContractorUsers,
  removeContractorUser,
  revealContractorField,
  updateContractorFull,
  type ContractorFull,
  type ContractorInput,
  type ContractorType,
  type ContractorUser,
} from './contractorsApi'

const TYPES: { value: ContractorType; label: string }[] = [
  { value: 'contractor', label: 'Contractor' },
  { value: 'subcontractor', label: 'Subcontractor' },
  { value: 'labour_supplier', label: 'Labour supplier' },
  { value: 'supplier', label: 'Supplier' },
]

type Form = {
  name: string
  trade: string
  company_name: string
  contractor_type: ContractorType
  phone: string
  email: string
  pan: string
  gstin: string
  bank_beneficiary: string
  bank_name: string
  bank_ifsc: string
  bank_account: string
}
const EMPTY: Form = {
  name: '',
  trade: '',
  company_name: '',
  contractor_type: 'labour_supplier',
  phone: '',
  email: '',
  pan: '',
  gstin: '',
  bank_beneficiary: '',
  bank_name: '',
  bank_ifsc: '',
  bank_account: '',
}

/** Blank fields are left out, so editing one field never clears another. */
function toInput(form: Form): ContractorInput {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(form)) {
    if (value.trim()) out[key] = value.trim()
  }
  return out as ContractorInput
}

/**
 * The contractor master: company, tax and bank details. PAN and bank account numbers show as the
 * last four; "Reveal" needs the sensitive-data permission and is written to the audit log.
 */
export default function ContractorsPage() {
  const canWrite = useCan('hrms:labour')
  const canReveal = useCan('hrms:sensitive_reveal')
  const toast = useToast()
  const [rev, bump] = useRevision()
  const contractors = useAsync(`hrms:contractors:${rev}`, () => listContractorsFull())
  const rows = contractors.data?.items ?? []

  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [editing, setEditing] = useState<ContractorFull | 'new' | null>(null)
  const [form, setForm] = useState<Form>(EMPTY)
  const canManageUsers = useCan('hrms:manage')
  const [usersFor, setUsersFor] = useState<ContractorFull | null>(null)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteName, setInviteName] = useState('')
  const users = useAsync(
    `hrms:contractor-users:${usersFor?.id ?? ''}:${rev}`,
    () => listContractorUsers(usersFor?.id ?? ''),
    { enabled: !!usersFor && canManageUsers },
  )
  const [revealed, setRevealed] = useState<{ title: string; value: string } | null>(null)
  const set = (key: keyof Form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  const run = async (work: () => Promise<unknown>, done: string, close?: () => void) => {
    setBusy(true)
    setProblem(null)
    try {
      await work()
      toast(done)
      close?.()
      bump()
    } catch (err) {
      setProblem(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const reveal = async (c: ContractorFull, field: 'pan' | 'bank_account') => {
    setProblem(null)
    try {
      const result = await revealContractorField(c.id, field)
      setRevealed({
        title: `${c.name} · ${field === 'pan' ? 'PAN' : 'Bank account'}`,
        value: result.value,
      })
    } catch (err) {
      toast(errorMessage(err))
    }
  }

  const open = (c: ContractorFull | 'new') => {
    setProblem(null)
    setForm(
      c === 'new'
        ? EMPTY
        : {
            ...EMPTY,
            name: c.name,
            trade: c.trade,
            company_name: c.company_name ?? '',
            contractor_type: c.contractor_type ?? 'labour_supplier',
            phone: c.phone ?? '',
            email: c.email ?? '',
            gstin: c.gstin ?? '',
            bank_beneficiary: c.bank_beneficiary ?? '',
            bank_name: c.bank_name ?? '',
            bank_ifsc: c.bank_ifsc ?? '',
          },
    )
    setEditing(c)
  }

  const columns: Column<ContractorFull>[] = [
    { id: 'code', header: 'Code', width: 100, render: (c) => c.contractor_code ?? '—' },
    { id: 'name', header: 'Contractor', render: (c) => c.name },
    { id: 'trade', header: 'Trade', render: (c) => c.trade },
    {
      id: 'type',
      header: 'Type',
      render: (c) => TYPES.find((t) => t.value === c.contractor_type)?.label ?? '—',
    },
    { id: 'gstin', header: 'GSTIN', render: (c) => c.gstin ?? '—' },
    {
      id: 'pan',
      header: 'PAN',
      render: (c) =>
        c.pan_last4 ? (
          <span className="flex items-center gap-2">
            •••••{c.pan_last4}
            {canReveal && (
              <Button size="sm" onClick={() => void reveal(c, 'pan')}>
                Reveal PAN
              </Button>
            )}
          </span>
        ) : (
          '—'
        ),
    },
    {
      id: 'bank',
      header: 'Bank account',
      render: (c) =>
        c.bank_account_last4 ? (
          <span className="flex items-center gap-2">
            ••••{c.bank_account_last4}
            {canReveal && (
              <Button size="sm" onClick={() => void reveal(c, 'bank_account')}>
                Reveal account
              </Button>
            )}
          </span>
        ) : (
          '—'
        ),
    },
    {
      id: 'status',
      header: 'Status',
      render: (c) => <Badge tone={c.status === 'active' ? 'success' : 'neutral'}>{c.status}</Badge>,
    },
    {
      id: 'actions',
      header: '',
      width: 150,
      render: (c) => (
        <div className="flex gap-2">
          {canWrite && (
            <Button size="sm" onClick={() => open(c)}>
              Edit
            </Button>
          )}
          {canManageUsers && (
            <Button
              size="sm"
              onClick={() => {
                setProblem(null)
                setInviteEmail('')
                setInviteName('')
                setUsersFor(c)
              }}
            >
              Users
            </Button>
          )}
        </div>
      ),
    },
  ]

  const save = () => {
    const input = toInput(form)
    if (editing === 'new') {
      return run(
        () => createContractorFull({ ...input, name: form.name.trim(), trade: form.trade.trim() }),
        'Contractor added',
        () => setEditing(null),
      )
    }
    return run(
      () => updateContractorFull(editing?.id ?? '', input),
      'Contractor updated',
      () => setEditing(null),
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="HRMS · Contractors"
        title="Contractors"
        hideTitle
        subtitle="Company, registration, tax and bank details. PAN and bank account numbers are stored sealed."
        actions={
          canWrite ? (
            <Button variant="primary" onClick={() => open('new')}>
              Add contractor
            </Button>
          ) : undefined
        }
        kpis={[
          { label: 'Contractors', value: String(rows.length), note: 'In the master' },
          {
            label: 'Active',
            value: String(rows.filter((c) => c.status === 'active').length),
            note: 'Can be given work',
          },
        ]}
      />

      {contractors.error !== undefined && contractors.error !== null && (
        <Card role="alert" className="border-danger/40 bg-danger-soft/40">
          <Text variant="body" tone="danger">
            {errorMessage(contractors.error)}
          </Text>
        </Card>
      )}

      {rows.length === 0 && !contractors.loading ? (
        <EmptyState
          icon={<Building2 size={28} />}
          title="No contractors yet"
          description="Add the labour contractors you work with. Workers, work orders and invoices belong to a contractor."
        />
      ) : (
        <Card padded={false}>
          <DataTable columns={columns} rows={rows} rowKey={(c) => c.id} />
        </Card>
      )}

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add contractor' : 'Edit contractor'}
        footer={
          <>
            <Button onClick={() => setEditing(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !form.name.trim() || !form.trade.trim()}
              onClick={() => void save()}
            >
              Save contractor
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Name" required>
              <Input aria-label="Contractor name" value={form.name} onChange={set('name')} />
            </FormField>
            <FormField label="Trade" required>
              <Input aria-label="Contractor trade" value={form.trade} onChange={set('trade')} />
            </FormField>
            <FormField label="Company name">
              <Input
                aria-label="Company name"
                value={form.company_name}
                onChange={set('company_name')}
              />
            </FormField>
            <FormField label="Type">
              <OptionField
                aria-label="Contractor type"
                value={form.contractor_type}
                onChange={set('contractor_type')}
                options={TYPES}
              />
            </FormField>
            <FormField label="Phone">
              <Input aria-label="Contractor phone" value={form.phone} onChange={set('phone')} />
            </FormField>
            <FormField label="Email">
              <Input aria-label="Contractor email" value={form.email} onChange={set('email')} />
            </FormField>
            <FormField label="PAN">
              <Input
                aria-label="Contractor PAN"
                autoComplete="off"
                placeholder={editing !== 'new' ? 'Leave blank to keep' : undefined}
                value={form.pan}
                onChange={set('pan')}
              />
            </FormField>
            <FormField label="GSTIN">
              <Input aria-label="Contractor GSTIN" value={form.gstin} onChange={set('gstin')} />
            </FormField>
            <FormField label="Bank beneficiary">
              <Input
                aria-label="Bank beneficiary"
                value={form.bank_beneficiary}
                onChange={set('bank_beneficiary')}
              />
            </FormField>
            <FormField label="Bank name">
              <Input aria-label="Bank name" value={form.bank_name} onChange={set('bank_name')} />
            </FormField>
            <FormField label="IFSC">
              <Input aria-label="Bank IFSC" value={form.bank_ifsc} onChange={set('bank_ifsc')} />
            </FormField>
            <FormField label="Account number">
              <Input
                aria-label="Bank account number"
                autoComplete="off"
                placeholder={editing !== 'new' ? 'Leave blank to keep' : undefined}
                value={form.bank_account}
                onChange={set('bank_account')}
              />
            </FormField>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!usersFor}
        onClose={() => setUsersFor(null)}
        title={`Users · ${usersFor?.name ?? ''}`}
        footer={<Button onClick={() => setUsersFor(null)}>Close</Button>}
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <DataTable
            columns={[
              { id: 'name', header: 'Name', render: (u: ContractorUser) => u.name },
              { id: 'email', header: 'Email', render: (u: ContractorUser) => u.email },
              {
                id: 'status',
                header: 'Status',
                render: (u: ContractorUser) => (
                  <Badge tone={u.status === 'active' ? 'success' : 'neutral'}>{u.status}</Badge>
                ),
              },
              {
                id: 'actions',
                header: '',
                render: (u: ContractorUser) =>
                  u.status === 'active' ? (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => removeContractorUser(usersFor?.id ?? '', u.account_id),
                          'User removed. Their access ends on their next request.',
                        )
                      }
                    >
                      Remove
                    </Button>
                  ) : null,
              },
            ]}
            rows={users.data ?? []}
            rowKey={(u) => u.account_id}
            emptyMessage="No one acts for this contractor yet."
          />
          <div className="flex flex-col gap-3 border-t border-line pt-3">
            <Text variant="caption" tone="muted">
              Invite someone to act for this contractor
            </Text>
            <div className="grid grid-cols-2 gap-3">
              <Input
                aria-label="Invite name"
                placeholder="Name"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
              />
              <Input
                aria-label="Invite email"
                placeholder="Email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
              />
            </div>
            <div>
              <Button
                variant="primary"
                disabled={busy || !inviteEmail.trim() || !inviteName.trim()}
                onClick={() =>
                  void run(
                    () =>
                      inviteContractorUser(usersFor?.id ?? '', {
                        email: inviteEmail.trim(),
                        name: inviteName.trim(),
                      }),
                    'Invitation sent',
                    () => {
                      setInviteEmail('')
                      setInviteName('')
                    },
                  )
                }
              >
                Send invitation
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!revealed}
        onClose={() => setRevealed(null)}
        title={revealed?.title ?? ''}
        footer={<Button onClick={() => setRevealed(null)}>Close</Button>}
      >
        <Text variant="body">
          <strong data-testid="revealed-value">{revealed?.value}</strong>
        </Text>
        <Text variant="caption" tone="muted">
          This view was written to the audit log.
        </Text>
      </Modal>
    </div>
  )
}
