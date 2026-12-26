import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  docPath,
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
import { OrderDetail } from './OrderDetail'
import { OrderEditor } from './OrderEditor'

export const ORDER_STATUSES: readonly Status[] = [
  'draft',
  'submitted',
  'returned',
  'rejected',
  'approved',
  'issued',
  'partial',
  'fulfilled',
  'closed',
  'cancelled',
  'superseded',
]

/** P10 Purchase orders: register (`index`), new order (`new`, from `?award=` or `?requisition=`) and one order (`:id`). */
export function OrdersPage() {
  return (
    <Routes>
      <Route index element={<OrderList />} />
      <Route path="new" element={<NewOrder />} />
      <Route path=":id" element={<OrderPage />} />
    </Routes>
  )
}

function OrderList() {
  const { can } = useAccess()
  const vendor = useOptionLabel('vendor')
  return (
    <Workspace
      id="P10"
      actions={
        can(editPermission('order')) && (
          <Link className="inline-flex h-[38px] items-center rounded-full bg-brand px-4 text-button font-semibold text-white" to="new">
            New purchase order
          </Link>
        )
      }
    >
      <Register
        kind="order"
        statuses={ORDER_STATUSES}
        filters={['status', 'search', 'dates', 'vendor', 'item', 'store', 'source']}
        columns={[{ id: 'vendor', header: 'Supplier', render: (s) => vendor(s.vendor_id) }]}
        empty={{ title: 'No purchase orders match', hint: 'Orders are prepared from an approved award or a reviewed direct requisition.' }}
      />
    </Workspace>
  )
}

function NewOrder() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const award = params.get('award') ?? undefined
  const requisition = params.get('requisition') ?? undefined
  return (
    <Workspace id="P10" record="New purchase order" chips={[award && 'From an approved award', requisition && 'Direct purchase']}>
      <OrderEditor
        award={award}
        requisition={requisition}
        onSaved={(r) => navigate(docPath('order', r.id, screen('P10').path))}
        onCancel={() => navigate(screen('P10').path)}
      />
    </Workspace>
  )
}

function OrderPage() {
  const { id = '' } = useParams()
  const rec = useRecord('order', id)
  const r = rec.data
  return (
    <Workspace id="P10" record={r?.reference ?? 'Purchase order'} chips={[r && `Version ${r.version}`, r && `Ordered ${localDate(r.data.ordered_on)}`]}>
      <OrderDetail id={id} />
    </Workspace>
  )
}
