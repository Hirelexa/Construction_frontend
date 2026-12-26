import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Tabs } from '@shared/components'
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
import { Balances, Movements } from './Ledger'
import { StockDetail } from './StockDetail'
import { StockEditor, STOCK_KIND } from './StockEditor'

const STATUSES: readonly Status[] = ['draft', 'submitted', 'returned', 'rejected', 'approved', 'posted', 'cancelled', 'reversed']
const TABS = [
  { id: 'balances', label: 'Balances' },
  { id: 'movements', label: 'Movement history' },
  { id: 'documents', label: 'Issues, transfers and adjustments' },
] as const
const newLink = 'inline-flex h-[38px] items-center rounded-full bg-brand px-4 text-button font-semibold text-white'

/** P16 Stock ledger and site issues: balances, movements and stock documents (`index`), new (`new?kind=`), one (`:id`). */
export function StockPage() {
  return (
    <Routes>
      <Route index element={<Ledger />} />
      <Route path="new" element={<New />} />
      <Route path=":id" element={<One />} />
    </Routes>
  )
}

function Ledger() {
  const { can } = useAccess()
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.id === params.get('tab')) ? (params.get('tab') as (typeof TABS)[number]['id']) : 'balances'
  return (
    <Workspace
      id="P16"
      actions={
        can(editPermission('stock')) && (
          <Link className={newLink} to="new">
            New stock document
          </Link>
        )
      }
    >
      <Tabs
        label="Stock views"
        items={TABS}
        active={tab}
        onChange={(id) =>
          setParams(
            (p) => {
              const n = new URLSearchParams(p)
              n.set('tab', id)
              return n
            },
            { replace: true },
          )
        }
      />
      {tab === 'balances' && <Balances />}
      {tab === 'movements' && <Movements />}
      {tab === 'documents' && (
        <Register
          kind="stock"
          prefix="d."
          statuses={STATUSES}
          filters={['status', 'search', 'dates', 'item', 'store']}
          empty={{ title: 'No stock documents match', hint: 'Openings, site issues, transfers, site returns and adjustments appear here.' }}
        />
      )}
    </Workspace>
  )
}

function New() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const k = params.get('kind')
  const kind = k && k in STOCK_KIND ? (k as keyof typeof STOCK_KIND) : 'issue'
  return (
    <Workspace id="P16" record="New stock document">
      <StockEditor
        kind={kind}
        onSaved={(r) => navigate(docPath('stock', r.id, `${screen('P16').path}?tab=documents`))}
        onCancel={() => navigate(screen('P16').path)}
      />
    </Workspace>
  )
}

function One() {
  const { id = '' } = useParams()
  const rec = useRecord('stock', id)
  const r = rec.data
  return (
    <Workspace
      id="P16"
      record={r?.reference ?? 'Stock document'}
      chips={[r && STOCK_KIND[r.data.kind].title, r && `Version ${r.version}`, r && localDate(r.data.on)]}
    >
      <StockDetail id={id} />
    </Workspace>
  )
}
