import { useState } from 'react'
import { Wrench } from 'lucide-react'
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
import { Problem } from './ui'
import { createTrade, listTrades, updateTrade, type Trade } from './workforceApi'

/** The trades a contractor's workers can have (mason, carpenter...). An archived trade stays on the
 * workers who already have it but cannot be chosen for new ones. */
export default function TradesPage() {
  const canManage = useCan('hrms:manage')
  const toast = useToast()
  const [rev, bump] = useRevision()
  const trades = useAsync(`hrms:trades:${rev}`, () => listTrades())
  const rows = trades.data?.items ?? []

  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [editing, setEditing] = useState<Trade | 'new' | null>(null)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')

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

  const open = (trade: Trade | 'new') => {
    setProblem(null)
    setCode(trade === 'new' ? '' : trade.code)
    setName(trade === 'new' ? '' : trade.name)
    setEditing(trade)
  }

  const columns: Column<Trade>[] = [
    { id: 'code', header: 'Code', width: 140, render: (t) => t.code },
    { id: 'name', header: 'Trade', render: (t) => t.name },
    {
      id: 'status',
      header: 'Status',
      render: (t) => <Badge tone={t.status === 'active' ? 'success' : 'neutral'}>{t.status}</Badge>,
    },
    {
      id: 'actions',
      header: '',
      width: 190,
      render: (t) =>
        canManage ? (
          <div className="flex gap-2">
            <Button size="sm" onClick={() => open(t)}>
              Edit
            </Button>
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(
                  () =>
                    updateTrade(t.id, { status: t.status === 'active' ? 'archived' : 'active' }),
                  t.status === 'active' ? 'Trade archived' : 'Trade restored',
                )
              }
            >
              {t.status === 'active' ? 'Archive' : 'Restore'}
            </Button>
          </div>
        ) : null,
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="HRMS · Trades"
        title="Trades"
        hideTitle
        subtitle="The trades your contract workers can have."
        actions={
          canManage ? (
            <Button variant="primary" onClick={() => open('new')}>
              Add trade
            </Button>
          ) : undefined
        }
        kpis={[
          { label: 'Trades', value: String(rows.length), note: 'In the master' },
          {
            label: 'Active',
            value: String(rows.filter((t) => t.status === 'active').length),
            note: 'Can be chosen',
          },
        ]}
      />
      {trades.error !== undefined && trades.error !== null && (
        <Card role="alert" className="border-danger/40 bg-danger-soft/40">
          <Text variant="body" tone="danger">
            {errorMessage(trades.error)}
          </Text>
        </Card>
      )}
      {rows.length === 0 && !trades.loading ? (
        <EmptyState
          icon={<Wrench size={28} />}
          title="No trades yet"
          description="Add a trade before registering workers."
        />
      ) : (
        <Card padded={false}>
          <DataTable columns={columns} rows={rows} rowKey={(t) => t.id} />
        </Card>
      )}

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add trade' : 'Edit trade'}
        footer={
          <>
            <Button onClick={() => setEditing(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !name.trim() || (editing === 'new' && !code.trim())}
              onClick={() =>
                void run(
                  () =>
                    editing === 'new'
                      ? createTrade({ code: code.trim().toUpperCase(), name: name.trim() })
                      : updateTrade(editing?.id ?? '', { name: name.trim() }),
                  editing === 'new' ? 'Trade added' : 'Trade updated',
                  () => setEditing(null),
                )
              }
            >
              Save trade
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label="Code" required>
            <Input
              aria-label="Trade code"
              value={code}
              disabled={editing !== 'new'}
              onChange={(e) => setCode(e.target.value)}
            />
          </FormField>
          <FormField label="Name" required>
            <Input aria-label="Trade name" value={name} onChange={(e) => setName(e.target.value)} />
          </FormField>
        </div>
      </Modal>
    </div>
  )
}
