import { useEffect, useState } from 'react'
import {
  Briefcase,
  ChevronDown,
  ClipboardList,
  Globe,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  StickyNote,
  User as UserIcon,
  Workflow,
} from 'lucide-react'
import {
  Badge,
  Button,
  MenuItem,
  MultiSelect,
  Popover,
  Timeline,
  type TimelineGroup,
} from '@shared/components'
import { ACTIVITY_TYPES } from '../constants'
import { fmtDate, fmtDateTime } from '../format'
import { listActivities } from '../services/activityService'
import { isServerId, loadActivities } from '../leadsApi'
import { liveProjectId } from '../liveLeads'
import { mutate, useDb } from '../store'
import type { ActivityType } from '../types'

const ICONS: Record<ActivityType, React.ReactNode> = {
  'Calls Logged': <Phone size={16} />,
  'Whatsapp Activity': <MessageCircle size={16} />,
  'Status Changes': <Workflow size={16} />,
  'Site Visits': <MapPin size={16} />,
  'Profile Updates': <UserIcon size={16} />,
  'Opportunities Created': <Briefcase size={16} />,
  'Re-engaged': <RefreshCw size={16} />,
  Notes: <StickyNote size={16} />,
  'Tasks Activity': <ClipboardList size={16} />,
}

export type CreateKind = 'note' | 'task' | 'call' | 'sitevisit'

export function CreateMenu({ onCreate }: { onCreate: (k: CreateKind) => void }) {
  const items: [CreateKind, string][] = [
    ['note', 'Note'],
    ['task', 'Task'],
    ['call', 'Call log'],
    ['sitevisit', 'Site visit'],
  ]
  return (
    <Popover
      align="right"
      trigger={({ toggle }) => (
        <Button variant="primary" onClick={toggle}>
          <Plus size={14} className="mr-1" /> Create
        </Button>
      )}
    >
      {(close) =>
        items.map(([k, label]) => (
          <MenuItem key={k} onClick={() => (close(), onCreate(k))}>
            {label}
          </MenuItem>
        ))
      }
    </Popover>
  )
}

export default function ActivitiesTab({
  leadId,
  onCreate,
}: {
  leadId: string
  onCreate: (k: CreateKind) => void
}) {
  const db = useDb()
  useEffect(() => {
    const projectId = liveProjectId()
    if (!projectId || !isServerId(leadId)) return
    let current = true
    void loadActivities(projectId, leadId)
      .then((fresh) => {
        if (!current) return
        mutate((draft) => {
          draft.activities = [...draft.activities.filter((a) => a.entityId !== leadId), ...fresh]
        })
      })
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [leadId])
  const [types, setTypes] = useState<string[]>([])
  const [draft, setDraft] = useState<string[]>([])
  const activities = listActivities(db, leadId, types)

  const groups: TimelineGroup[] = []
  activities.forEach((a) => {
    const date = fmtDate(a.createdAt)
    let g = groups.find((x) => x.date === date)
    if (!g) groups.push((g = { date, items: [] }))
    g.items.push({
      id: a.id,
      icon: ICONS[a.type],
      content: (
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-body font-semibold text-foreground-ink">{a.title}</p>
            <p className="text-caption text-foreground-muted">{fmtDateTime(a.createdAt)}</p>
            {a.body && <p className="mt-1 text-body">{a.body}</p>}
            {a.chips && (
              <p className="mt-1 flex flex-wrap items-center gap-1">
                {a.chips.map((c, i) => (
                  <span key={c} className="flex items-center gap-1">
                    {i > 0 && '→'}
                    <Badge>{c}</Badge>
                  </span>
                ))}
              </p>
            )}
          </div>
          <Globe size={14} className="shrink-0 text-foreground-muted" />
        </div>
      ),
    })
  })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-heading">Activities</h3>
        <div className="flex gap-2">
          <Popover
            align="right"
            className="w-[280px]"
            trigger={({ toggle }) => (
              <Button onClick={() => (setDraft(types), toggle())}>
                {types.length ? `${types.length} activity types` : 'All Activity Types'}{' '}
                <ChevronDown size={14} className="ml-2" />
              </Button>
            )}
          >
            {(close) => (
              <div className="flex flex-col gap-2">
                <MultiSelect options={ACTIVITY_TYPES} value={draft} onChange={setDraft} />
                <div className="flex justify-end gap-2">
                  <Button onClick={close}>Cancel</Button>
                  <Button variant="primary" onClick={() => (setTypes(draft), close())}>
                    Apply
                  </Button>
                </div>
              </div>
            )}
          </Popover>
          <CreateMenu onCreate={onCreate} />
        </div>
      </div>
      <Timeline groups={groups} endLabel="No more activities found." />
    </div>
  )
}
