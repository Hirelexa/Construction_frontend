import { useState } from 'react'
import { Archive, ArchiveRestore, Check, MessageSquareText, Pencil, Plus, X } from 'lucide-react'
import { APPROVAL_LABEL, decideTemplate } from '@shared/api/campaignContent'
import { ApiError, errorMessage } from '@shared/api/client'
import {
  TEMPLATE_CHANNELS,
  listTemplates,
  outreachChannelLabel,
  updateTemplate,
  type MessageTemplate,
  type TemplateApproval,
  type TemplateChannel,
} from '@shared/api/outreach'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  FormField,
  Modal,
  PageHeader,
  Segmented,
  Textarea,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { fmtDay } from '@shared/utils/format'
import ContentLibrary from './ContentLibrary'
import SendingSettings from './SendingSettings'
import TemplateDrawer from './TemplateDrawer'

type Props = { projectId: string; projectName: string }
type Filter = TemplateChannel | 'all'

const APPROVAL_TONE: Record<TemplateApproval, BadgeTone> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
}

const FILTERS: readonly { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  ...TEMPLATE_CHANNELS,
]

/** Message templates for campaigns: WhatsApp, SMS and email texts with placeholders. */
export default function TemplatesPage({ projectId, projectName }: Props) {
  const canEdit = useCan('marketing:campaign')
  const toast = useToast()
  const [channel, setChannel] = useState<Filter>('all')
  const [archived, setArchived] = useState(false)
  const [rev, setRev] = useState(0)
  const [open, setOpen] = useState<MessageTemplate | 'new' | null>(null)
  const [rejecting, setRejecting] = useState<MessageTemplate | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const loaded = useAsync(`templates:${projectId}:${channel}:${archived}:${rev}`, () =>
    listTemplates(projectId, { channel: channel === 'all' ? null : channel, archived }),
  )
  const refresh = () => setRev((r) => r + 1)

  const shelve = async (t: MessageTemplate) => {
    try {
      await updateTemplate(projectId, t.id, t.version, { archived: !t.archived })
      toast(t.archived ? `Template "${t.name}" restored` : `Template "${t.name}" archived`)
    } catch (e) {
      // A 409 means someone changed it meanwhile: the reload shows where it stands.
      toast(e instanceof ApiError && e.status === 409 ? e.message : errorMessage(e))
    }
    refresh()
  }

  /** The person who last wrote the template cannot approve it: the server says so (409). */
  const decide = async (t: MessageTemplate, decision: 'approve' | 'reject', why = '') => {
    setBusy(true)
    try {
      await decideTemplate(projectId, t.id, t.version, decision, why)
      toast(
        decision === 'approve' ? `Template "${t.name}" approved` : `Template "${t.name}" rejected`,
      )
      setRejecting(null)
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy(false)
    }
    refresh()
  }

  const create = canEdit ? (
    <Button variant="primary" size="lg" onClick={() => setOpen('new')}>
      <Plus size={14} className="mr-2" /> New template
    </Button>
  ) : undefined

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={`Campaign · ${projectName}`}
        title="Templates"
        subtitle="Messages a running campaign can send. Placeholders such as {first_name} fill in each lead's details."
        actions={loaded.data && (loaded.data.length > 0 || archived) ? create : undefined}
      />
      <div className="flex flex-wrap items-center gap-4">
        <Segmented label="Channel" options={FILTERS} value={channel} onChange={setChannel} />
        <Checkbox
          label="Show archived"
          checked={archived}
          onChange={(e) => setArchived(e.target.checked)}
        />
      </div>
      {loaded.error ? (
        <EmptyState title="Could not load the templates" description={errorMessage(loaded.error)} />
      ) : !loaded.data ? (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading templates…
          </p>
        </Card>
      ) : loaded.data.length === 0 ? (
        <EmptyState
          icon={<MessageSquareText size={28} aria-hidden="true" />}
          title={archived ? 'No archived templates' : 'No templates yet'}
          description={
            archived
              ? 'Templates you archive show here.'
              : 'Write the WhatsApp, SMS or email messages your campaigns send.'
          }
          action={archived ? undefined : create}
        />
      ) : (
        <section aria-label="Templates" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {loaded.data.map((t) => (
            <TemplateCard
              key={t.id}
              template={t}
              onEdit={canEdit && !t.archived ? () => setOpen(t) : undefined}
              onShelve={canEdit ? () => void shelve(t) : undefined}
              onApprove={
                canEdit && !t.archived && t.approval !== 'approved' && !busy
                  ? () => void decide(t, 'approve')
                  : undefined
              }
              onReject={
                canEdit && !t.archived && t.approval === 'pending'
                  ? () => {
                      setNote('')
                      setRejecting(t)
                    }
                  : undefined
              }
            />
          ))}
        </section>
      )}
      <ContentLibrary projectId={projectId} canEdit={canEdit} />
      <SendingSettings projectId={projectId} canEdit={canEdit} />
      <Modal
        closeOnBackdrop={false}
        open={!!rejecting}
        title="Reject template"
        subtitle={rejecting?.name}
        onClose={() => setRejecting(null)}
        footer={
          <>
            <Button onClick={() => setRejecting(null)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => rejecting && void decide(rejecting, 'reject', note.trim())}
            >
              Reject
            </Button>
          </>
        }
      >
        <FormField label="What needs to change">
          <Textarea
            aria-label="Rejection note"
            value={note}
            maxLength={300}
            placeholder="Mention the RERA number in the message."
            onChange={(e) => setNote(e.target.value)}
          />
        </FormField>
      </Modal>
      {open && (
        <TemplateDrawer
          projectId={projectId}
          template={open === 'new' ? undefined : open}
          onClose={() => setOpen(null)}
          onSaved={(t) => {
            toast(open === 'new' ? `Template "${t.name}" created` : 'Template saved')
            setOpen(null)
            refresh()
          }}
        />
      )}
    </div>
  )
}

function TemplateCard({
  template: t,
  onEdit,
  onShelve,
  onApprove,
  onReject,
}: {
  template: MessageTemplate
  onEdit?: () => void
  onShelve?: () => void
  onApprove?: () => void
  onReject?: () => void
}) {
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 truncate text-subheading">{t.name}</h3>
        <span className="flex shrink-0 gap-1">
          {t.archived && <Badge tone="outline">Archived</Badge>}
          <Badge tone="info">{outreachChannelLabel(t.channel)}</Badge>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={APPROVAL_TONE[t.approval]}>{APPROVAL_LABEL[t.approval]}</Badge>
        {t.assetIds.length > 0 && (
          <Badge tone="outline">
            {t.assetIds.length} {t.assetIds.length === 1 ? 'link' : 'links'}
          </Badge>
        )}
        {t.usesVisit && <Badge tone="outline">Site visit only</Badge>}
      </div>
      {t.approval !== 'pending' && t.approvedByName && (
        <p className="text-caption text-foreground-muted">
          {t.approval === 'approved' ? 'Approved' : 'Rejected'} by {t.approvedByName}
          {t.approvedAt ? ` on ${fmtDay(t.approvedAt)}` : ''}
          {t.approvalNote ? `: ${t.approvalNote}` : ''}
        </p>
      )}
      {t.approval === 'pending' && t.changedByName && (
        <p className="text-caption text-foreground-muted">
          Written by {t.changedByName}. Someone else has to approve it.
        </p>
      )}
      {t.subject && <p className="text-body font-medium text-foreground-ink">{t.subject}</p>}
      <p className="line-clamp-3 whitespace-pre-wrap text-caption text-foreground-body">{t.body}</p>
      <p className="mt-auto text-caption text-foreground-muted">
        Updated {fmtDay(t.updatedAt)}
        {t.createdByName ? ` · by ${t.createdByName}` : ''}
      </p>
      {(onEdit || onShelve || onApprove || onReject) && (
        <div className="flex flex-wrap gap-2">
          {onApprove && (
            <Button
              size="sm"
              variant="primary"
              aria-label={`Approve ${t.name}`}
              onClick={onApprove}
            >
              <Check size={14} className="mr-2" /> Approve
            </Button>
          )}
          {onReject && (
            <Button size="sm" aria-label={`Reject ${t.name}`} onClick={onReject}>
              <X size={14} className="mr-2" /> Reject
            </Button>
          )}
          {onEdit && (
            <Button size="sm" aria-label={`Edit ${t.name}`} onClick={onEdit}>
              <Pencil size={14} className="mr-2" /> Edit
            </Button>
          )}
          {onShelve && (
            <Button
              size="sm"
              variant="ghost"
              aria-label={`${t.archived ? 'Restore' : 'Archive'} ${t.name}`}
              onClick={onShelve}
            >
              {t.archived ? (
                <ArchiveRestore size={14} className="mr-2" />
              ) : (
                <Archive size={14} className="mr-2" />
              )}
              {t.archived ? 'Restore' : 'Archive'}
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}
