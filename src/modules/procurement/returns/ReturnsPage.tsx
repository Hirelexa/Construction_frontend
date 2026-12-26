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
import { ReturnDetail } from './ReturnDetail'
import { ReturnEditor } from './ReturnEditor'

const STATUSES: readonly Status[] = ['draft', 'submitted', 'returned', 'rejected', 'approved', 'posted', 'cancelled', 'reversed']
const newLink = 'inline-flex h-[38px] items-center rounded-full bg-brand px-4 text-button font-semibold text-white'

/** P15 Supplier returns: register, new return (`new?inspection=`) and one return (`:id`). */
export function ReturnsPage() {
  return (
    <Routes>
      <Route index element={<List />} />
      <Route path="new" element={<New />} />
      <Route path=":id" element={<One />} />
    </Routes>
  )
}

function List() {
  const { can } = useAccess()
  const vendor = useOptionLabel('vendor')
  return (
    <Workspace
      id="P15"
      actions={
        can(editPermission('return')) && (
          <Link className={newLink} to="new">
            New return
          </Link>
        )
      }
    >
      <Register
        kind="return"
        statuses={STATUSES}
        filters={['status', 'search', 'dates', 'vendor', 'item', 'store', 'source']}
        columns={[{ id: 'vendor', header: 'Supplier', render: (s) => vendor(s.vendor_id) }]}
        empty={{ title: 'No returns match', hint: 'Return accepted or rejected lots from a posted inspection.' }}
      />
    </Workspace>
  )
}

function New() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  return (
    <Workspace id="P15" record="New supplier return">
      <ReturnEditor
        inspectionId={params.get('inspection') ?? undefined}
        onSaved={(r) => navigate(docPath('return', r.id, screen('P15').path))}
        onCancel={() => navigate(screen('P15').path)}
      />
    </Workspace>
  )
}

function One() {
  const { id = '' } = useParams()
  const rec = useRecord('return', id)
  const r = rec.data
  return (
    <Workspace id="P15" record={r?.reference ?? 'Supplier return'} chips={[r && `Version ${r.version}`, r && localDate(r.data.on)]}>
      <ReturnDetail id={id} />
    </Workspace>
  )
}
