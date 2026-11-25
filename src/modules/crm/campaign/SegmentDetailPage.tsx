import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import { deleteSegment, getSegment, type Segment } from '@shared/api/audiences'
import { ApiError, errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { Badge, Button, Card, EmptyState, Modal, PageHeader, useToast } from '@shared/components'
import MembersTable from './MembersTable'
import SegmentBuilder from './SegmentBuilder'
import { count, describeRules, matchText } from './rules'
import { useLookups } from './useLookups'

const Back = () => (
  <Link
    to="/campaign/segments"
    className="inline-flex w-fit items-center gap-1 text-caption text-foreground-muted hover:text-brand"
  >
    <ArrowLeft size={14} aria-hidden="true" /> All segments
  </Link>
)

export default function SegmentDetailPage({ projectId }: { projectId: string }) {
  const { segmentId = '' } = useParams()
  const [rev, setRev] = useState(0)
  const loaded = useAsync(`segment:${projectId}:${segmentId}:${rev}`, () =>
    getSegment(projectId, segmentId),
  )
  const segment = loaded.data?.id === segmentId ? loaded.data : undefined

  if (loaded.error && !segment) {
    const gone = loaded.error instanceof ApiError && loaded.error.status === 404
    return (
      <div className="flex flex-col gap-4">
        <Back />
        <EmptyState
          title={gone ? 'This segment does not exist' : 'Could not load the segment'}
          description={gone ? 'It may have been deleted.' : errorMessage(loaded.error)}
        />
      </div>
    )
  }
  if (!segment) {
    return (
      <Card>
        <p role="status" className="text-body text-foreground-muted">
          Loading segment…
        </p>
      </Card>
    )
  }
  return (
    <SegmentView
      projectId={projectId}
      segment={segment}
      rev={rev}
      refresh={() => setRev((r) => r + 1)}
    />
  )
}

type ViewProps = { projectId: string; segment: Segment; rev: number; refresh: () => void }

function SegmentView({ projectId, segment, rev, refresh }: ViewProps) {
  const canEdit = useCan('marketing:campaign')
  const toast = useToast()
  const navigate = useNavigate()
  const lookups = useLookups(projectId)
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null)
  const [busy, setBusy] = useState(false)

  const destroy = async () => {
    setBusy(true)
    try {
      await deleteSegment(projectId, segment.id)
      toast(`Segment "${segment.name}" deleted`)
      navigate('/campaign/segments')
    } catch (error) {
      toast(errorMessage(error))
      setBusy(false)
    }
  }

  const matches = `${count(segment.memberCount)} ${segment.memberCount === 1 ? 'lead matches' : 'leads match'} right now`
  return (
    <div className="flex flex-col gap-4">
      <Back />
      <PageHeader
        eyebrow="Segment"
        title={segment.name}
        subtitle={segment.description ? `${matches}. ${segment.description}` : matches}
        actions={
          canEdit ? (
            <>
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
      <Card className="flex flex-col gap-2">
        <h2 className="text-subheading text-foreground-ink">
          Conditions ({matchText(segment.rules)})
        </h2>
        <ul aria-label="Conditions" className="flex flex-wrap gap-2">
          {describeRules(segment.rules, lookups).map((rule) => (
            <li key={rule}>
              <Badge tone="outline">{rule}</Badge>
            </li>
          ))}
        </ul>
      </Card>
      <MembersTable
        projectId={projectId}
        segmentId={segment.id}
        rev={rev}
        emptyMessage="No lead matches these conditions right now."
      />
      {open === 'edit' && (
        <SegmentBuilder
          projectId={projectId}
          lookups={lookups}
          segment={segment}
          onClose={() => setOpen(null)}
          onSaved={() => {
            toast('Segment saved')
            setOpen(null)
            refresh()
          }}
        />
      )}
      <Modal
        open={open === 'delete'}
        title="Delete segment"
        subtitle={segment.name}
        onClose={() => setOpen(null)}
        footer={
          <>
            <Button onClick={() => setOpen(null)}>Cancel</Button>
            <Button variant="danger" disabled={busy} onClick={() => void destroy()}>
              Delete segment
            </Button>
          </>
        }
      >
        <p className="text-body">
          Delete the segment “{segment.name}”? No lead is changed; only the rules go.
        </p>
      </Modal>
    </div>
  )
}
