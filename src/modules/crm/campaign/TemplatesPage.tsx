import { useState } from 'react'
import { Archive, ArchiveRestore, MessageSquareText, Pencil, Plus } from 'lucide-react'
import { ApiError, errorMessage } from '@shared/api/client'
import {
  TEMPLATE_CHANNELS,
  listTemplates,
  outreachChannelLabel,
  updateTemplate,
  type MessageTemplate,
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
  PageHeader,
  Segmented,
  useToast,
} from '@shared/components'
import { fmtDay } from '@shared/utils/format'
import TemplateDrawer from './TemplateDrawer'

type Props = { projectId: string; projectName: string }
type Filter = TemplateChannel | 'all'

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
        actions={create}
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
            />
          ))}
        </section>
      )}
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
}: {
  template: MessageTemplate
  onEdit?: () => void
  onShelve?: () => void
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
      {t.subject && <p className="text-body font-medium text-foreground-ink">{t.subject}</p>}
      <p className="line-clamp-3 whitespace-pre-wrap text-caption text-foreground-body">{t.body}</p>
      <p className="mt-auto text-caption text-foreground-muted">
        Updated {fmtDay(t.updatedAt)}
        {t.createdByName ? ` · by ${t.createdByName}` : ''}
      </p>
      {(onEdit || onShelve) && (
        <div className="flex gap-2">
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
