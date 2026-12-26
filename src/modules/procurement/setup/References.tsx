import { useRef, useState } from 'react'
import { Badge, Button, Card, Checkbox, DataTable, Drawer, FormField, Input, Textarea, useToast } from '@shared/components'
import { IntentKeys, operationOf, type rc5 } from '@shared/api/planning'
import { ApiError } from '@shared/api/client'
import { Boundary, ErrorNote, fieldErrors, invalidateProcurement, LoadMore, references, useAccess, useP5Pages } from '../core'
import { asPercent, FractionInput } from './kit'

type RefKind = rc5.Rc5Register['kind']
type Row = rc5.Rc5RegisterRow

export const REF_LABEL: Record<RefKind, string> = { category: 'Categories', unit: 'Units', tax_code: 'Tax codes' }
const ONE: Record<RefKind, string> = { category: 'category', unit: 'unit', tax_code: 'tax code' }

/**
 * Approved reference values of one kind (rc5ListReferences): categories, units and tax codes. Each change is a new version
 * (rc5UpdateReference) with a reason; the server refuses deactivating a value an active master still uses and says why.
 */
export function ReferenceRegister({ kind }: { kind: RefKind }) {
  const { projectId, can } = useAccess()
  const manage = can(operationOf('rc5CreateReference').permission ?? '')
  const view = can(operationOf('rc5ListReferences').permission ?? '')
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const pages = useP5Pages(
    `refs:${projectId}:${kind}`,
    (cursor) => references.list(projectId, { kind, cursor, limit: 50 }),
    view,
  )
  if (!view) return <Card><p className="text-caption text-foreground-muted">Your role cannot view reference data.</p></Card>
  return (
    <Card padded={false}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <h2 className="text-subheading font-semibold">{REF_LABEL[kind]}</h2>
          <p className="text-caption text-foreground-muted">
            Approved values with their versions. A change is saved as a new version; masters keep the version they were approved with.
          </p>
        </div>
        {manage && (
          <Button size="sm" variant="primary" onClick={() => setEditing('new')}>
            Add {ONE[kind]}
          </Button>
        )}
      </div>
      <Boundary state={pages.query} what={REF_LABEL[kind]} isEmpty={(d) => d.items.length === 0}>
        {() => (
          <>
            <div className="hidden md:block">
              <DataTable
                embedded
                rowKey={(r) => r.id}
                rows={pages.items}
                columns={[
                  { id: 'c', header: 'Code', render: (r) => <span className="font-mono">{r.data.code}</span> },
                  { id: 'l', header: 'Label', render: (r) => r.data.label },
                  { id: 'x', header: 'Finance reference', render: (r) => r.data.external_reference ?? '—' },
                  ...(kind === 'tax_code'
                    ? [{ id: 'r', header: 'Rate', render: (r: Row) => (r.data.rate ? (asPercent(r.data.rate) ?? r.data.rate) : '—') }]
                    : []),
                  { id: 'v', header: 'Version', render: (r) => `v${r.version}` },
                  { id: 'a', header: 'State', render: (r) => <Badge tone={r.active ? 'success' : 'neutral'}>{r.active ? 'Active' : 'Inactive'}</Badge> },
                  ...(manage
                    ? [
                        {
                          id: 'e',
                          header: '',
                          render: (r: Row) => (
                            <Button size="sm" onClick={() => setEditing(r)}>
                              New version
                            </Button>
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            </div>
            <ul className="flex flex-col divide-y divide-line md:hidden">
              {pages.items.map((r) => (
                <li key={r.id} className="flex flex-col gap-1 px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">
                      {r.data.label} <span className="font-mono text-caption">({r.data.code})</span>
                    </span>
                    <Badge tone={r.active ? 'success' : 'neutral'}>{r.active ? 'Active' : 'Inactive'}</Badge>
                  </div>
                  <p className="text-caption text-foreground-muted">
                    v{r.version}
                    {kind === 'tax_code' && r.data.rate ? ` · ${asPercent(r.data.rate) ?? r.data.rate}` : ''}
                  </p>
                  {manage && (
                    <Button size="sm" className="self-start" onClick={() => setEditing(r)}>
                      New version
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <LoadMore pages={pages} />
          </>
        )}
      </Boundary>
      {editing && (
        <ReferenceDrawer
          kind={kind}
          row={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            pages.query.reload()
          }}
        />
      )}
    </Card>
  )
}

function ReferenceDrawer({ kind, row, onClose, onSaved }: { kind: RefKind; row: Row | null; onClose: () => void; onSaved: () => void }) {
  const { projectId } = useAccess()
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [data, setData] = useState<rc5.Rc5Register>(row?.data ?? { kind, code: '', label: '' })
  const [active, setActive] = useState(row?.active ?? true)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const fe = fieldErrors(error)
  const f = (k: string) => fe[`data.${k}`] ?? fe[k]
  // Optional fields are left out when blank, never sent as empty strings.
  const clean: rc5.Rc5Register = {
    kind,
    code: data.code,
    label: data.label,
    ...(data.external_reference ? { external_reference: data.external_reference } : {}),
    ...(kind === 'tax_code' && data.rate ? { rate: data.rate } : {}),
  }
  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      if (row) {
        const body: rc5.Rc5RegisterUpdate = { expected_version: row.version, data: clean, active, reason: reason.trim() }
        await references.update(projectId, keys.current.keyFor(`ref:${row.id}`, body), row.id, body)
        keys.current.settle(`ref:${row.id}`)
      } else {
        await references.create(projectId, keys.current.keyFor('ref:new', clean), clean)
        keys.current.settle('ref:new')
      }
      invalidateProcurement()
      toast(row ? 'New version saved' : 'Reference added')
      onSaved()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  const stale = error instanceof ApiError && error.status === 409
  const ok = data.code.trim() && data.label.trim() && (!row || reason.trim().length >= 3)
  return (
    <Drawer
      open
      onClose={onClose}
      closeOnBackdrop={!busy}
      title={row ? `New version of ${row.data.code}` : `Add ${ONE[kind]}`}
      subtitle={row ? `Currently version ${row.version}` : undefined}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !ok || stale} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label="Code" required error={f('code')}>
          <Input value={data.code} maxLength={500} onChange={(e) => setData({ ...data, code: e.target.value })} />
        </FormField>
        <FormField label="Label" required error={f('label')}>
          <Input value={data.label} maxLength={500} onChange={(e) => setData({ ...data, label: e.target.value })} />
        </FormField>
        <FormField label="Approved Finance reference" error={f('external_reference')}>
          <Input
            value={data.external_reference ?? ''}
            maxLength={500}
            onChange={(e) => setData({ ...data, external_reference: e.target.value })}
          />
        </FormField>
        {kind === 'tax_code' && (
          <FormField label="Rate (fraction, 0.18 is 18%)" error={f('rate')}>
            <FractionInput value={data.rate ?? ''} onChange={(v) => setData({ ...data, rate: v })} />
          </FormField>
        )}
        {row && (
          <>
            <Checkbox
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              label="Active (clearing this deactivates the value; refused while an active master still uses it)"
            />
            <FormField label="Reason for this version" required error={f('reason')}>
              <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
            </FormField>
          </>
        )}
        <ErrorNote error={error} />
        {stale && <p className="text-caption text-warning">Someone saved a newer version. Close and open it again.</p>}
      </div>
    </Drawer>
  )
}
