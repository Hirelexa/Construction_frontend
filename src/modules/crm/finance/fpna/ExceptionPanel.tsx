import { useState } from 'react'
import { Badge, Button, DataTable, FormField, Textarea } from '@shared/components'
import { fpna, type rc4 } from '@shared/api/planning'
import { QueryBoundary } from '@shared/planning'
import { prose } from './humanize'
import { useFpna } from './fpnaState'
import { LookupField } from './LookupField'
import { useUserNames } from './lookupApi'
import { usePagedList } from './usePagedList'
import ActionDialog from '../spcf/ActionDialog'
import { LoadMore, SourceList, StatusBadge } from './ui'
import { label } from './format'
import { monthLabel } from '@shared/planning'

/**
 * Open variances and who owns them. An exception is closed only with a reason and, where the source
 * must be corrected first, after it has been; a closed exception never hides an imbalance, and a
 * blocking one stops month close.
 */
export default function ExceptionPanel({
  kind,
  start,
  end,
}: {
  kind: rc4.Rc4Exception['kind']
  start: string
  end: string
}) {
  const { projectId, can } = useFpna()
  const userName = useUserNames()
  const list = usePagedList(`fpna-exc:${projectId}:${kind}:${start}:${end}`, (cursor) =>
    fpna.exceptions.list(projectId, { start, end, kind, limit: 50, cursor }),
  )
  const [act, setAct] = useState<{
    e: rc4.Rc4Exception
    action: rc4.Rc4Resolution['action']
  } | null>(null)
  return (
    <QueryBoundary
      query={list.query}
      what="Exceptions"
      operations={['rc4ListExceptions']}
      isEmpty={(d) => d.items.length === 0}
      emptyTitle="No exceptions in this range"
    >
      {() => (
        <>
          <DataTable
            embedded
            rowKey={(e) => e.id}
            rows={list.items}
            columns={[
              { id: 'm', header: 'Month', render: (e) => monthLabel(e.month) },
              {
                id: 'd',
                header: 'What',
                render: (e) => (
                  <span>
                    {prose(e.detail)} {e.blocking && <Badge tone="danger">Blocks close</Badge>}
                  </span>
                ),
              },
              { id: 's', header: 'State', render: (e) => <StatusBadge status={e.state} /> },
              { id: 'o', header: 'Owner', render: (e) => userName(e.owner_id) },
              { id: 'r', header: 'Records', render: (e) => <SourceList sources={[e.source]} /> },
              {
                id: 'a',
                header: 'Actions',
                render: (e) => (
                  <div className="flex flex-wrap gap-1">
                    {(e.state === 'resolved'
                      ? (['reopen'] as const)
                      : (['assign', 'resolve'] as const)
                    ).map((a) => (
                      <Button
                        key={a}
                        size="sm"
                        disabled={!can('fpna_reconcile:resolve')}
                        title={
                          can('fpna_reconcile:resolve')
                            ? undefined
                            : 'Your role cannot resolve exceptions'
                        }
                        onClick={() => setAct({ e, action: a })}
                      >
                        {label(a)}
                      </Button>
                    ))}
                  </div>
                ),
              },
            ]}
          />
          <LoadMore list={list} />
          {act && (
            <Resolve
              e={act.e}
              action={act.action}
              onClose={() => setAct(null)}
              onDone={() => {
                setAct(null)
                list.reload()
              }}
            />
          )}
        </>
      )}
    </QueryBoundary>
  )
}

function Resolve({
  e,
  action,
  onClose,
  onDone,
}: {
  e: rc4.Rc4Exception
  action: rc4.Rc4Resolution['action']
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useFpna()
  const [reason, setReason] = useState('')
  const [owner, setOwner] = useState('')
  const body: rc4.Rc4Resolution = {
    expected_version: e.version,
    reason: reason.trim(),
    action,
    source: e.source,
    ...(action === 'assign' ? { owner_id: owner } : {}),
  }
  return (
    <ActionDialog
      title={`${label(action)} exception`}
      subtitle={prose(e.detail)}
      intent={`exc:${e.id}:${action}`}
      body={body}
      run={(key) => fpna.exceptions.act(projectId, key, e.id, body)}
      canConfirm={reason.trim().length >= 3 && (action !== 'assign' || Boolean(owner))}
      onClose={onClose}
      onDone={onDone}
    >
      {action === 'assign' && (
        <LookupField kind="user" label="Owner" required value={owner} onChange={setOwner} />
      )}
      {action === 'resolve' && (
        <p className="text-body">
          Resolve only after the source is corrected or an authorized disposition is documented in
          the reason.
        </p>
      )}
      <FormField label="Reason" required>
        <Textarea maxLength={1000} value={reason} onChange={(ev) => setReason(ev.target.value)} />
      </FormField>
    </ActionDialog>
  )
}
