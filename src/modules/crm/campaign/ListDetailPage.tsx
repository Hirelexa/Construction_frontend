import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import {
  addedMessage,
  categoryLabel,
  deleteList,
  getList,
  removeMembers,
  type LeadList,
} from '@shared/api/audiences'
import { bulkConsentMessage } from '@shared/api/campaignContent'
import { ApiError, errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { Button, Card, EmptyState, Modal, PageHeader, useToast } from '@shared/components'
import AddLeadsModal from './AddLeadsModal'
import BulkConsentModal from './BulkConsentModal'
import ListFormDrawer from './ListFormDrawer'
import MembersTable from './MembersTable'
import { count } from './rules'

const Back = () => (
  <Link
    to="/crm/campaign/lists"
    className="inline-flex w-fit items-center gap-1 text-caption text-foreground-muted hover:text-brand"
  >
    <ArrowLeft size={14} aria-hidden="true" /> All lists
  </Link>
)

export default function ListDetailPage({ projectId }: { projectId: string }) {
  const { listId = '' } = useParams()
  const [rev, setRev] = useState(0)
  const loaded = useAsync(`list:${projectId}:${listId}:${rev}`, () => getList(projectId, listId))
  const list = loaded.data?.id === listId ? loaded.data : undefined

  if (loaded.error && !list) {
    const gone = loaded.error instanceof ApiError && loaded.error.status === 404
    return (
      <div className="flex flex-col gap-4">
        <Back />
        <EmptyState
          title={gone ? 'This list does not exist' : 'Could not load the list'}
          description={gone ? 'It may have been deleted.' : errorMessage(loaded.error)}
        />
      </div>
    )
  }
  if (!list) {
    return (
      <Card>
        <p role="status" className="text-body text-foreground-muted">
          Loading list…
        </p>
      </Card>
    )
  }
  return (
    <ListView projectId={projectId} list={list} rev={rev} refresh={() => setRev((r) => r + 1)} />
  )
}

type ViewProps = { projectId: string; list: LeadList; rev: number; refresh: () => void }

function ListView({ projectId, list, rev, refresh }: ViewProps) {
  const canEdit = useCan('marketing:campaign')
  const toast = useToast()
  const navigate = useNavigate()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [open, setOpen] = useState<
    'add' | 'edit' | 'delete' | 'consent-list' | 'consent-selected' | null
  >(null)
  const [busy, setBusy] = useState(false)

  const remove = async () => {
    setBusy(true)
    try {
      const removed = await removeMembers(projectId, list.id, [...selected])
      toast(`${removed === 1 ? '1 lead' : `${removed} leads`} removed from ${list.name}`)
      setSelected(new Set())
      refresh()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const destroy = async () => {
    setBusy(true)
    try {
      await deleteList(projectId, list.id)
      toast(`List "${list.name}" deleted`)
      navigate('/crm/campaign/lists')
    } catch (error) {
      toast(errorMessage(error))
      setBusy(false)
    }
  }

  const summary = [
    categoryLabel(list.category),
    `${count(list.memberCount)} ${list.memberCount === 1 ? 'lead' : 'leads'}`,
    list.createdByName ? `created by ${list.createdByName}` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="flex flex-col gap-4">
      <Back />
      <PageHeader
        eyebrow="List"
        title={list.name}
        subtitle={list.description ? `${summary}. ${list.description}` : summary}
        actions={
          canEdit ? (
            <>
              <Button variant="primary" onClick={() => setOpen('add')}>
                <Plus size={14} className="mr-2" /> Add leads
              </Button>
              <Button onClick={() => setOpen('consent-list')}>
                <ShieldCheck size={14} className="mr-2" /> Record consent
              </Button>
              <Button onClick={() => setOpen('edit')}>
                <Pencil size={14} className="mr-2" /> Edit
              </Button>
              <Button variant="ghost" onClick={() => setOpen('delete')}>
                <Trash2 size={14} className="mr-2" /> Delete
              </Button>
            </>
          ) : undefined
        }
      />
      {canEdit && selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-card border border-line bg-pale px-4 py-2">
          <span className="text-body text-foreground-ink">{selected.size} selected</span>
          <Button size="sm" variant="danger" disabled={busy} onClick={() => void remove()}>
            Remove from list
          </Button>
          <Button size="sm" onClick={() => setOpen('consent-selected')}>
            Record consent
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
        </div>
      )}
      <MembersTable
        projectId={projectId}
        listId={list.id}
        rev={rev}
        selected={canEdit ? selected : undefined}
        onSelectedChange={canEdit ? setSelected : undefined}
        emptyMessage="No leads in this list yet."
      />
      {canEdit && (
        <p className="text-caption text-foreground-muted">
          To bring in a file of leads, use Bulk import in Sales → Leads and choose this list. People
          who are already leads are matched, not created again.
        </p>
      )}
      {open === 'add' && (
        <AddLeadsModal
          projectId={projectId}
          listId={list.id}
          listName={list.name}
          onClose={() => setOpen(null)}
          onAdded={(result) => {
            toast(addedMessage(result))
            setOpen(null)
            refresh()
          }}
        />
      )}
      {(open === 'consent-list' || open === 'consent-selected') && (
        <BulkConsentModal
          projectId={projectId}
          target={
            open === 'consent-list'
              ? { listId: list.id, listName: list.name }
              : { leadIds: [...selected] }
          }
          onClose={() => setOpen(null)}
          onDone={(result) => {
            toast(bulkConsentMessage(result))
            setOpen(null)
          }}
        />
      )}
      {open === 'edit' && (
        <ListFormDrawer
          projectId={projectId}
          list={list}
          onClose={() => setOpen(null)}
          onSaved={() => {
            toast('List saved')
            setOpen(null)
            refresh()
          }}
        />
      )}
      <Modal
        closeOnBackdrop={false}
        open={open === 'delete'}
        title="Delete list"
        subtitle={list.name}
        onClose={() => setOpen(null)}
        footer={
          <>
            <Button onClick={() => setOpen(null)}>Cancel</Button>
            <Button variant="danger" disabled={busy} onClick={() => void destroy()}>
              Delete list
            </Button>
          </>
        }
      >
        <p className="text-body">
          Delete the list “{list.name}”? Its leads stay in Sales; only the list goes.
        </p>
      </Modal>
    </div>
  )
}
