import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  editPermission,
  localDate,
  Register,
  screen,
  useAccess,
  useOptionLabel,
  useRecord,
  Workspace,
  type Status,
} from '../core'
import { ReceiptDetail } from './ReceiptDetail'
import { ReceiptEditor } from './ReceiptEditor'

const RECEIPT_STATUSES: readonly Status[] = ['draft', 'submitted', 'returned', 'rejected', 'approved', 'posted', 'cancelled', 'reversed']

const newLink = 'inline-flex h-[38px] items-center rounded-full bg-brand px-4 text-button font-semibold text-white'

/** P12 Goods receipt and gate entry: register, new receipt (`new?order=`) and one receipt (`:id`). */
export function ReceiptsPage() {
  return (
    <Routes>
      <Route index element={<List id="P12" />} />
      <Route path="new" element={<New id="P12" />} />
      <Route path=":id" element={<One id="P12" />} />
    </Routes>
  )
}

/** P13 Service acceptance: register, new acceptance (`new?order=`) and one acceptance (`:id`). No store movement. */
export function ServicesPage() {
  return (
    <Routes>
      <Route index element={<List id="P13" />} />
      <Route path="new" element={<New id="P13" />} />
      <Route path=":id" element={<One id="P13" />} />
    </Routes>
  )
}

function List({ id }: { id: 'P12' | 'P13' }) {
  const { can } = useAccess()
  const vendor = useOptionLabel('vendor')
  const goods = id === 'P12'
  return (
    <Workspace
      id={id}
      actions={
        can(editPermission('receipt')) && (
          <Link className={newLink} to="new">
            {goods ? 'Record goods receipt' : 'Accept services'}
          </Link>
        )
      }
    >
      <p role="note" className="text-caption text-foreground-muted">
        Goods receipts and service acceptances share one register: the server list does not separate them. Each opens on its own
        screen.
      </p>
      <Register
        kind="receipt"
        statuses={RECEIPT_STATUSES}
        filters={goods ? ['status', 'search', 'dates', 'vendor', 'item', 'store', 'source'] : ['status', 'search', 'dates', 'vendor', 'item', 'source']}
        columns={[{ id: 'vendor', header: 'Supplier', render: (s) => vendor(s.vendor_id) }]}
        open={(s, from) => `${screen(id).path}/${s.id}?from=${encodeURIComponent(from)}`}
        empty={{ title: 'No receipts match', hint: goods ? 'Receipts are recorded against an issued order.' : 'Services are accepted against an issued service order.' }}
      />
    </Workspace>
  )
}

function New({ id }: { id: 'P12' | 'P13' }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const goods = id === 'P12'
  return (
    <Workspace id={id} record={goods ? 'New goods receipt' : 'New service acceptance'}>
      <ReceiptEditor
        kind={goods ? 'goods' : 'service'}
        orderId={params.get('order') ?? undefined}
        onSaved={(r) => navigate(`${screen(id).path}/${r.id}?from=${encodeURIComponent(screen(id).path)}`)}
        onCancel={() => navigate(screen(id).path)}
      />
    </Workspace>
  )
}

function One({ id }: { id: 'P12' | 'P13' }) {
  const { id: recordId = '' } = useParams()
  const rec = useRecord('receipt', recordId)
  const r = rec.data
  return (
    <Workspace id={id} record={r?.reference ?? 'Receipt'} chips={[r && `Version ${r.version}`, r && localDate(r.data.received_on)]}>
      <ReceiptDetail id={recordId} screenId={id} />
    </Workspace>
  )
}
