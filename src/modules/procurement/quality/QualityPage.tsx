import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Card } from '@shared/components'
import {
  docPath,
  editPermission,
  localDate,
  Register,
  screen,
  useAccess,
  useRecord,
  Workspace,
  type Status,
} from '../core'
import { InspectionDetail } from './InspectionDetail'
import { InspectionEditor } from './InspectionEditor'

const STATUSES: readonly Status[] = ['draft', 'submitted', 'returned', 'rejected', 'approved', 'posted', 'cancelled', 'reversed']
const newLink = 'inline-flex h-[38px] items-center rounded-full bg-brand px-4 text-button font-semibold text-white'

/** P14 Quality inspection: receipts awaiting inspection and the register (`index`), new (`new?receipt=`), one (`:id`). */
export function QualityPage() {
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
  const canNew = can(editPermission('inspection'))
  return (
    <Workspace
      id="P14"
      actions={
        canNew && (
          <Link className={newLink} to="new">
            New inspection
          </Link>
        )
      }
    >
      <Register
        kind="receipt"
        prefix="r."
        statuses={['posted']}
        fixed={{ status: 'posted' }}
        filters={['search', 'dates', 'vendor', 'store']}
        title={
          <div>
            <h2 className="text-subheading font-semibold">Posted receipts</h2>
            <p className="text-caption text-foreground-muted">
              Goods in quarantine wait here for inspection. Open one to see what is still unchecked, or start an inspection from it.
            </p>
          </div>
        }
        open={(s, from) => (canNew ? `new?receipt=${s.id}` : `${docPath('receipt', s.id, from)}`)}
        empty={{ title: 'No posted receipts match' }}
      />
      <Register
        kind="inspection"
        statuses={STATUSES}
        filters={['status', 'search', 'dates', 'vendor', 'item', 'store', 'source']}
        title={<h2 className="text-subheading font-semibold">Inspections</h2>}
        empty={{ title: 'No inspections match' }}
      />
    </Workspace>
  )
}

function New() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  return (
    <Workspace id="P14" record="New inspection">
      <InspectionEditor
        receiptId={params.get('receipt') ?? undefined}
        onSaved={(r) => navigate(docPath('inspection', r.id, screen('P14').path))}
        onCancel={() => navigate(screen('P14').path)}
      />
      <Card>
        <p className="text-caption text-foreground-muted">
          Only posted goods receipts can be inspected. Services are accepted on their own receipt in {screen('P13').title.toLowerCase()}.
        </p>
      </Card>
    </Workspace>
  )
}

function One() {
  const { id = '' } = useParams()
  const rec = useRecord('inspection', id)
  const r = rec.data
  return (
    <Workspace id="P14" record={r?.reference ?? 'Inspection'} chips={[r && `Version ${r.version}`, r && localDate(r.data.inspected_on)]}>
      <InspectionDetail id={id} />
    </Workspace>
  )
}
