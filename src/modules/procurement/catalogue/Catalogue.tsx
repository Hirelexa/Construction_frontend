import { useState } from 'react'
import { Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Button, Card, FormField, Input, Segmented, Tabs, Textarea } from '@shared/components'
import type { rc5 } from '@shared/api/planning'
import {
  ActionBar,
  AuditTrail,
  Boundary,
  DraftFooter,
  OptionSelect,
  qty,
  RecordHeader,
  Register,
  docPath,
  screen,
  useDraft,
  useOptionLabel,
  useRecord,
  Workspace,
  type Status,
} from '../core'
import { ReferenceRegister } from '../setup/References'
import { CodeSelect, DecimalInput, EDITABLE, Facts, RecordRoute, Section, useCanPrepare, yesNo } from '../setup/kit'
import { BalanceTable } from './Balances'

type Item = rc5.Rc5Item
type ItemRecord = rc5.Rc5ItemRecord
type Store = rc5.Rc5Store
type StoreRecord = rc5.Rc5StoreRecord

const MASTER_STATUSES: readonly Status[] = ['draft', 'submitted', 'returned', 'rejected', 'approved', 'active', 'suspended', 'cancelled']
const P04 = screen('P04').path

/** P04 Materials, services and stores. */
export function CataloguePage() {
  return (
    <Routes>
      <Route index element={<CatalogueHome />} />
      <Route path="new" element={<NewItem />} />
      <Route path="stores/new" element={<NewStore />} />
      <Route path="stores/:id" element={<StoreRoute />} />
      <Route path=":id" element={<RecordRoute screenId="P04" kind="item" render={(id) => <ItemDetail id={id} />} />} />
    </Routes>
  )
}

const TABS = [
  { id: 'items', label: 'Materials and services' },
  { id: 'stores', label: 'Stores' },
  { id: 'category', label: 'Categories' },
  { id: 'unit', label: 'Units' },
  { id: 'tax_code', label: 'Tax codes' },
  { id: 'balances', label: 'Balances' },
] as const
type Tab = (typeof TABS)[number]['id']

function CatalogueHome() {
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const tab = (TABS.find((t) => t.id === params.get('tab'))?.id ?? 'items') as Tab
  const prepareItem = useCanPrepare('item')
  const prepareStore = useCanPrepare('store')
  return (
    <Workspace
      id="P04"
      actions={
        tab === 'items' && prepareItem ? (
          <>
            <Button variant="primary" onClick={() => nav(`${P04}/new?kind=material`)}>
              New material
            </Button>
            <Button onClick={() => nav(`${P04}/new?kind=service`)}>New service</Button>
          </>
        ) : tab === 'stores' && prepareStore ? (
          <Button variant="primary" onClick={() => nav(`${P04}/stores/new`)}>
            New store
          </Button>
        ) : undefined
      }
    >
      <Tabs
        label="Catalogue sections"
        items={TABS}
        active={tab}
        onChange={(id) => setParams(new URLSearchParams({ tab: id }), { replace: true })}
      />
      {tab === 'items' && (
        <Register
          kind="item"
          prefix="i."
          statuses={MASTER_STATUSES}
          filters={['status', 'search']}
          empty={{ title: 'No materials or services match', hint: 'A service is listed here too; it never holds stock.' }}
        />
      )}
      {tab === 'stores' && <Register kind="store" prefix="s." statuses={MASTER_STATUSES} filters={['status', 'search']} />}
      {(tab === 'category' || tab === 'unit' || tab === 'tax_code') && <ReferenceRegister kind={tab} />}
      {tab === 'balances' && (
        <>
          <p className="text-caption text-foreground-muted">
            Construction material held in project stores. Property inventory (towers, flats and parking) is separate and not shown here.
          </p>
          <BalanceTable filters />
        </>
      )}
    </Workspace>
  )
}

/** Deactivation of a master still in use is refused by the server; the reason appears among the record's issues above. */
function MasterNote() {
  return (
    <p className="text-caption text-foreground-muted">
      A master that open requisitions, orders, stock or other masters still use cannot be suspended; the server lists what blocks it.
    </p>
  )
}

/* ----------------------------------------------------------------------------------------------------------------- items */

const blankItem = (kind: Item['kind'] | ''): Item => ({
  code: '',
  name: '',
  kind: kind as Item['kind'],
  category_id: '',
  unit: '',
  specification: '',
  reorder_level: kind === 'service' ? '0.000' : '',
  inspection_required: false,
})

function NewItem() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const k = params.get('kind')
  const kind = k === 'service' || k === 'material' ? k : ''
  return (
    <Workspace id="P04" record={kind === 'service' ? 'New service' : 'New material'}>
      <Card>
        <ItemEditor initial={blankItem(kind)} onSaved={(r) => nav(docPath('item', r.id))} onCancel={() => nav(P04)} />
      </Card>
    </Workspace>
  )
}

function ItemEditor({
  initial,
  existing,
  onSaved,
  onCancel,
  onReload,
}: {
  initial: Item
  existing?: ItemRecord
  onSaved: (r: ItemRecord) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const draft = useDraft('item', initial, existing ? { id: existing.id, version: existing.version } : null)
  const prepare = useCanPrepare('item')
  const d = draft.data
  const e = draft.fields
  const set = (patch: Partial<Item>) => draft.setData((x) => ({ ...x, ...patch }))
  const service = d.kind === 'service'
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <span className="text-label font-medium">Type</span>
        <Segmented
          label="Item type"
          options={[
            { id: 'material', label: 'Material' },
            { id: 'service', label: 'Service' },
          ]}
          value={d.kind}
          onChange={(k) => set(k === 'service' ? { kind: k, reorder_level: '0.000' } : { kind: k })}
        />
        {e.kind && <span className="text-caption text-danger">{e.kind}</span>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <FormField label="Code" required error={e.code}>
          <Input value={d.code} maxLength={500} spellCheck={false} onChange={(ev) => set({ code: ev.target.value })} />
        </FormField>
        <FormField label="Name" required error={e.name}>
          <Input value={d.name} maxLength={500} onChange={(ev) => set({ name: ev.target.value })} />
        </FormField>
        <FormField label="Category" required error={e.category_id}>
          <OptionSelect kind="category" value={d.category_id} onChange={(v) => set({ category_id: v })} />
        </FormField>
        <FormField label="Base unit of measure" required error={e.unit}>
          <CodeSelect kind="uom" value={d.unit} onChange={(v) => set({ unit: v })} />
        </FormField>
        <FormField label="Tax code" error={e.tax_code}>
          <CodeSelect kind="tax_code" value={d.tax_code ?? ''} placeholder="None" onChange={(v) => set({ tax_code: v || undefined })} />
        </FormField>
        <FormField label={service ? 'Reorder level (a service holds no stock)' : 'Reorder level'} required error={e.reorder_level}>
          <DecimalInput places={3} value={d.reorder_level} disabled={service} onChange={(v) => set({ reorder_level: v })} />
        </FormField>
      </div>
      <FormField label="Specification" required error={e.specification}>
        <Textarea maxLength={500} value={d.specification} onChange={(ev) => set({ specification: ev.target.value })} />
      </FormField>
      <label className="flex items-center gap-2 text-body">
        <input type="checkbox" checked={d.inspection_required} onChange={(ev) => set({ inspection_required: ev.target.checked })} />
        {service ? 'Acceptance needs a documented quality check' : 'Receipts need a quality inspection before stock is accepted'}
      </label>
      <DraftFooter draft={draft} revising={Boolean(existing)} canEdit={prepare} onReload={onReload} onSaved={(r) => onSaved(r)} />
      {onCancel && (
        <Button variant="ghost" className="self-start" onClick={onCancel}>
          Cancel
        </Button>
      )}
    </div>
  )
}

/** P04 item or service detail; reusable by the approvals screen. */
export function ItemDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const q = useRecord('item', id)
  const prepare = useCanPrepare('item')
  const category = useOptionLabel('category')
  const [editing, setEditing] = useState(false)
  const done = () => {
    q.reload()
    onChanged?.()
  }
  return (
    <div className="flex flex-col gap-4">
      <Boundary state={q} what="The item">
        {(r) => (
          <>
            <RecordHeader kind="item" record={r} actions={<ActionBar kind="item" record={r} onDone={done} />}>
              {prepare && EDITABLE.has(r.status) && !editing && (
                <Button size="sm" className="self-start" onClick={() => setEditing(true)}>
                  Edit
                </Button>
              )}
              {editing ? (
                <ItemEditor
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
                <Facts
                  items={[
                    ['Type', r.data.kind === 'service' ? 'Service' : 'Material'],
                    ['Code', <span key="c" className="font-mono">{r.data.code}</span>],
                    ['Name', r.data.name],
                    ['Category', category(r.data.category_id)],
                    ['Base unit', r.data.unit],
                    ['Tax code', r.data.tax_code ?? '—'],
                    r.data.kind === 'material' && ['Reorder level', qty(r.data.reorder_level, r.data.unit)],
                    ['Inspection required', yesNo(r.data.inspection_required)],
                    ['Specification', r.data.specification],
                  ]}
                />
              )}
              <MasterNote />
            </RecordHeader>
            {r.data.kind === 'service' ? (
              <Card>
                <p className="text-body">A service has no physical on-hand quantity. It is accepted against the order, never stocked.</p>
              </Card>
            ) : (
              <Section title="Stock availability">
                <BalanceTable itemId={r.id} />
              </Section>
            )}
            <AuditTrail subjectId={r.id} />
          </>
        )}
      </Boundary>
    </div>
  )
}

/* ---------------------------------------------------------------------------------------------------------------- stores */

const BLANK_STORE: Store = { code: '', name: '', location: '', custodian_id: '' }

function NewStore() {
  const nav = useNavigate()
  return (
    <Workspace id="P04" record="New store">
      <Card>
        <StoreEditor initial={BLANK_STORE} onSaved={(r) => nav(docPath('store', r.id))} onCancel={() => nav(`${P04}?tab=stores`)} />
      </Card>
    </Workspace>
  )
}

function StoreRoute() {
  const { id } = useParams()
  const q = useRecord('store', id)
  return (
    <Workspace id="P04" record={q.data?.reference ?? 'Store'} chips={q.data ? [`Version ${q.data.version}`] : undefined}>
      {id ? <StoreDetail id={id} /> : null}
    </Workspace>
  )
}

function StoreEditor({
  initial,
  existing,
  onSaved,
  onCancel,
  onReload,
}: {
  initial: Store
  existing?: StoreRecord
  onSaved: (r: StoreRecord) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const draft = useDraft('store', initial, existing ? { id: existing.id, version: existing.version } : null)
  const prepare = useCanPrepare('store')
  const d = draft.data
  const e = draft.fields
  const set = (patch: Partial<Store>) => draft.setData((x) => ({ ...x, ...patch }))
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Code" required error={e.code}>
          <Input value={d.code} maxLength={500} spellCheck={false} onChange={(ev) => set({ code: ev.target.value })} />
        </FormField>
        <FormField label="Name" required error={e.name}>
          <Input value={d.name} maxLength={500} onChange={(ev) => set({ name: ev.target.value })} />
        </FormField>
        <FormField label="Site and location" required error={e.location}>
          <Input value={d.location} maxLength={500} onChange={(ev) => set({ location: ev.target.value })} />
        </FormField>
        <FormField label="Custodian" required error={e.custodian_id}>
          <OptionSelect kind="user" value={d.custodian_id} onChange={(v) => set({ custodian_id: v })} />
        </FormField>
      </div>
      <DraftFooter draft={draft} revising={Boolean(existing)} canEdit={prepare} onReload={onReload} onSaved={(r) => onSaved(r)} />
      {onCancel && (
        <Button variant="ghost" className="self-start" onClick={onCancel}>
          Cancel
        </Button>
      )}
    </div>
  )
}

/** P04 store detail: site, custodian and what it holds; reusable by the approvals screen. */
export function StoreDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const q = useRecord('store', id)
  const prepare = useCanPrepare('store')
  const user = useOptionLabel('user')
  const [editing, setEditing] = useState(false)
  const done = () => {
    q.reload()
    onChanged?.()
  }
  return (
    <div className="flex flex-col gap-4">
      <Boundary state={q} what="The store">
        {(r) => (
          <>
            <RecordHeader kind="store" record={r} actions={<ActionBar kind="store" record={r} onDone={done} />}>
              {prepare && EDITABLE.has(r.status) && !editing && (
                <Button size="sm" className="self-start" onClick={() => setEditing(true)}>
                  Edit
                </Button>
              )}
              {editing ? (
                <StoreEditor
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
                <Facts
                  items={[
                    ['Code', <span key="c" className="font-mono">{r.data.code}</span>],
                    ['Name', r.data.name],
                    ['Site and location', r.data.location],
                    ['Custodian', user(r.data.custodian_id)],
                  ]}
                />
              )}
              <MasterNote />
            </RecordHeader>
            <Section title="Stock held">
              <BalanceTable storeId={r.id} />
            </Section>
            <AuditTrail subjectId={r.id} />
          </>
        )}
      </Boundary>
    </div>
  )
}
