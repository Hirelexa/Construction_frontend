import { useMemo, useState } from 'react'
import { addMembers, loadMembers, type AddResult, type MemberRow } from '@shared/api/audiences'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Button, Checkbox, Modal } from '@shared/components'
import AudienceFilterBar from './AudienceFilterBar'
import { sortMembers, type MemberSort } from './audienceFilters'
import { useDebounced } from './useDebounced'

type Props = {
  projectId: string
  listId: string
  listName: string
  onClose: () => void
  onAdded: (result: AddResult) => void
}

/** Find leads by name, phone, email, channel type, or label and add the ticked ones. */
export default function AddLeadsModal({ projectId, listId, listName, onClose, onAdded }: Props) {
  const [text, setText] = useState('')
  const [sourceKind, setSourceKind] = useState('')
  const [labelText, setLabelText] = useState('')
  const [sort, setSort] = useState<MemberSort>('newest')
  const q = useDebounced(text.trim(), 300)
  const label = useDebounced(labelText.trim(), 300)
  const found = useAsync(`pick:${projectId}:${q}:${sourceKind}:${label}`, () =>
    loadMembers(projectId, {
      q,
      ...(sourceKind ? { sourceKind: [sourceKind] } : {}),
      ...(label ? { labels: [label] } : {}),
      limit: 20,
    }),
  )
  const [picked, setPicked] = useState<Map<string, MemberRow>>(new Map())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const rawRows = found.data?.items
  const rows = useMemo(() => sortMembers(rawRows ?? [], sort), [rawRows, sort])

  const toggle = (row: MemberRow) =>
    setPicked((current) => {
      const next = new Map(current)
      if (!next.delete(row.id)) next.set(row.id, row)
      return next
    })

  const selectAllShown = () =>
    setPicked((current) => {
      const next = new Map(current)
      for (const row of rows) next.set(row.id, row)
      return next
    })

  const add = async () => {
    setBusy(true)
    setError('')
    try {
      onAdded(await addMembers(projectId, listId, [...picked.keys()]))
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title="Add leads"
      subtitle={`To ${listName}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={picked.size === 0 || busy} onClick={() => void add()}>
            {picked.size === 1 ? 'Add 1 lead' : `Add ${picked.size} leads`}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <AudienceFilterBar
          search={text}
          onSearchChange={setText}
          searchLabel="Find leads"
          searchPlaceholder="Name, phone or email"
          sourceKind={sourceKind}
          onSourceKindChange={setSourceKind}
          labelQuery={labelText}
          onLabelQueryChange={setLabelText}
          sort={sort}
          onSortChange={setSort}
        />
        {rows.length > 0 && (
          <div className="flex items-center justify-between text-caption text-foreground-muted">
            <span>Showing {rows.length} leads</span>
            <button
              type="button"
              className="font-medium text-brand hover:underline"
              onClick={selectAllShown}
            >
              Select all shown
            </button>
          </div>
        )}
        <div className="thin-scroll flex max-h-[320px] flex-col overflow-y-auto">
          {found.error ? (
            <p role="alert" className="text-caption text-danger">
              {errorMessage(found.error)}
            </p>
          ) : found.loading && !found.data ? (
            <p role="status" className="text-caption text-foreground-muted">
              Searching…
            </p>
          ) : rows.length === 0 ? (
            <p className="text-caption text-foreground-muted">No leads found.</p>
          ) : (
            rows.map((row) => (
              <Checkbox
                key={row.id}
                checked={picked.has(row.id)}
                onChange={() => toggle(row)}
                className="rounded-control px-2 py-[6px] hover:bg-hover"
                label={
                  <span className="flex flex-col">
                    <span className="text-foreground-ink">{row.name}</span>
                    <span className="text-caption text-foreground-muted">
                      {[row.number, row.phone ?? row.email].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                }
              />
            ))
          )}
        </div>
        <p className="text-caption text-foreground-muted">
          {picked.size > 0 ? `${picked.size} selected. ` : ''}A lead that is already in the list is
          not added twice.
        </p>
        {error && (
          <p role="alert" className="text-caption text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
