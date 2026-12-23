import { useState } from 'react'
import { Badge, Button, DataTable, Drawer, FormField, Textarea } from '@shared/components'
import { fpna, type rc4, type rc4_3_1 } from '@shared/api/planning'
import { QueryBoundary } from '@shared/planning'
import { useSession } from '@shared/auth/session'
import ActionDialog from '../../spcf/ActionDialog'
import { useFpna } from '../fpnaState'
import { LookupField } from '../LookupField'
import { useUserNames } from '../lookupApi'
import { StatusBadge } from '../ui'
import { actionWord, isHeld, useMatchHistory } from '../matchOwnership'

/** The person who holds an open match. */
export function HeldBy({ match }: { match: rc4.Rc4Match }) {
  const name = useUserNames()
  const h = useMatchHistory(match, isHeld(match))
  if (!isHeld(match)) return <span className="text-foreground-muted">—</span>
  if (h.status === 'ready') return <span>{name(h.data.owner_id)}</span>
  return <span className="text-foreground-muted">…</span>
}

/**
 * The buttons of one match row: Correct for its owner only, Reassign for a holder of the reassign grant, History for
 * everyone who can read the match. What a person may do is the server's list (`actions`) plus ownership: the screen
 * never offers Correct to anyone but the owner.
 */
export function OwnershipActions({
  match,
  onEdit,
  onReassign,
  onHistory,
}: {
  match: rc4.Rc4Match
  onEdit: () => void
  onReassign: () => void
  onHistory: () => void
}) {
  const { can } = useFpna()
  const me = useSession()
  const open = match.status === 'draft' || match.status === 'returned'
  const h = useMatchHistory(match, open)
  const owner = h.status === 'ready' ? h.data.owner_id : null
  return (
    <div className="flex flex-wrap gap-1">
      {open && can('fpna_bank:match') && owner !== null && owner === me?.id && (
        <Button size="sm" variant="outline" onClick={onEdit}>
          Edit
        </Button>
      )}
      {open && can('fpna_bank:assign') && (
        <Button size="sm" variant="outline" onClick={onReassign}>
          Reassign
        </Button>
      )}
      <Button size="sm" variant="outline" onClick={onHistory}>
        History
      </Button>
    </div>
  )
}

export function ReassignDialog({
  match,
  onClose,
  onDone,
}: {
  match: rc4.Rc4Match
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useFpna()
  const me = useSession()
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  const self = to !== '' && to === me?.id
  const body = { expected_version: match.version, to_user_id: to, reason: reason.trim() }
  return (
    <ActionDialog
      title="Reassign this match"
      subtitle="The new owner continues the draft. The previous owner can no longer correct or send it, and the reason is kept in its history."
      intent={`reassign-match-${match.id}-${match.version}`}
      body={body}
      canConfirm={to !== '' && !self && reason.trim().length >= 3}
      confirmLabel="Reassign"
      run={(key) => fpna.bank.reassign(projectId, key, match.id, body)}
      onClose={onClose}
      onDone={onDone}
    >
      <LookupField kind="user" label="New owner" required value={to} onChange={(id) => setTo(id)} />
      {self && (
        <p role="alert" className="text-body text-danger">
          Choose someone else: a supervisor does not take a match for themselves.
        </p>
      )}
      <FormField label="Reason for the reassignment" required>
        <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
      <p className="text-caption text-foreground-muted">
        The new owner must be someone who may prepare matches. A person who sent the match or has
        prepared it cannot approve it afterwards.
      </p>
    </ActionDialog>
  )
}

export function HistoryDrawer({ match, onClose }: { match: rc4.Rc4Match; onClose: () => void }) {
  const name = useUserNames()
  const h = useMatchHistory(match)
  return (
    <Drawer open title="Match history" subtitle={`Status: ${match.status}`} onClose={onClose}>
      <QueryBoundary query={h} what="Match history" operations={['rc431MatchHistory']}>
        {(d) => (
          <div className="flex flex-col gap-3">
            <p className="text-body">
              <StatusBadge status={d.status} /> · held by{' '}
              <span className="font-medium">{name(d.owner_id)}</span>
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-body">
              <dt className="text-foreground-muted">Created by</dt>
              <dd>{name(d.created_by)}</dd>
              <dt className="text-foreground-muted">Sent by</dt>
              <dd>{d.submitted_by ? name(d.submitted_by) : 'Not sent yet'}</dd>
            </dl>
            <p className="text-caption text-foreground-muted">
              The history is final: an entry is never changed or removed.
            </p>
            <DataTable
              embedded
              rowKey={(e) => String(e.version) + e.action + e.at}
              rows={[...d.entries].reverse()}
              columns={[
                {
                  id: 'a',
                  header: 'What happened',
                  render: (e: rc4_3_1.Rc431Entry) => (
                    <Badge tone={e.action === 'assigned' ? 'info' : 'neutral'}>
                      {actionWord(e.action)}
                    </Badge>
                  ),
                },
                {
                  id: 'b',
                  header: 'By',
                  render: (e: rc4_3_1.Rc431Entry) => name(e.actor_id),
                },
                {
                  id: 't',
                  header: 'Handed to',
                  render: (e: rc4_3_1.Rc431Entry) => (e.to_owner_id ? name(e.to_owner_id) : '—'),
                },
                {
                  id: 'r',
                  header: 'Reason',
                  render: (e: rc4_3_1.Rc431Entry) => e.reason ?? '—',
                },
                {
                  id: 'w',
                  header: 'When',
                  render: (e: rc4_3_1.Rc431Entry) => new Date(e.at).toLocaleString('en-IN'),
                },
              ]}
            />
          </div>
        )}
      </QueryBoundary>
    </Drawer>
  )
}
