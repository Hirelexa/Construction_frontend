import { Link } from 'react-router-dom'
import { Building2, CalendarDays, MapPin } from 'lucide-react'
import { Badge, Button, Card, ProgressBar, Text } from '@shared/components'
import type { BadgeTone } from '@shared/components'
import { relativeTime } from '@shared/notifications/relativeTime'
import type { ProjectDetail, ProjectStatus } from '@shared/projects/projectsApi'
import { fmtDayYear } from '@shared/utils/format'
import { timelineProgress } from '../data'

const STATUS: Record<ProjectStatus, { label: string; tone: BadgeTone }> = {
  active: { label: 'Active', tone: 'success' },
  planning: { label: 'Planning', tone: 'info' },
  completed: { label: 'Completed', tone: 'neutral' },
  archived: { label: 'Archived', tone: 'outline' },
}

/**
 * One project of the workspace. Everything shown is something the server stores about it; the
 * picture is a placeholder until projects can hold one.
 */
export default function ProjectCard({
  project,
  onOpenCrm,
  manageTo,
}: {
  project: ProjectDetail
  /** Present when the CRM is on for this person. */
  onOpenCrm?: () => void
  /** Present when this person can manage projects. */
  manageTo?: string
}) {
  const status = STATUS[project.status]
  const progress = timelineProgress(project.launch_date, project.possession_date)
  const updated = relativeTime(project.updated_at)
  return (
    <Card padded={false} className="flex h-full flex-col overflow-hidden">
      <div className="relative flex h-[64px] items-center justify-between bg-gradient-to-br from-pale to-neutral-soft px-card">
        <Building2 size={28} strokeWidth={1.5} className="text-brand/45" aria-hidden="true" />
        <Badge tone={status.tone} className="bg-surface/80">
          {status.label}
        </Badge>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-card">
        <div className="min-w-0">
          <Text as="h3" variant="cardTitle" className="truncate">
            {project.name}
          </Text>
          <Text variant="caption" tone="muted" className="mt-[2px] flex items-center gap-1">
            <MapPin size={12} aria-hidden="true" className="shrink-0" />
            <span className="truncate">
              {project.city ? `${project.code} · ${project.city}` : project.code}
            </span>
          </Text>
        </div>
        {(project.launch_date || project.possession_date) && (
          <Text variant="caption" tone="body" className="flex items-start gap-1">
            <CalendarDays size={12} aria-hidden="true" className="mt-[3px] shrink-0" />
            <span>
              {project.launch_date && `Launch ${fmtDayYear(project.launch_date)}`}
              {project.launch_date && project.possession_date && ' · '}
              {project.possession_date && `Possession ${fmtDayYear(project.possession_date)}`}
            </span>
          </Text>
        )}
        {progress !== undefined && (
          <div>
            <div className="mb-1 flex items-center justify-between text-caption text-foreground-muted">
              <span>Timeline elapsed</span>
              <span className="tabular-nums">{progress}%</span>
            </div>
            <ProgressBar value={progress} label={`${project.name} timeline elapsed`} />
          </div>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          {onOpenCrm && (
            <Button size="sm" variant="primary" onClick={onOpenCrm}>
              Open CRM
            </Button>
          )}
          {manageTo && (
            <Link to={manageTo}>
              <Button size="sm">Manage</Button>
            </Link>
          )}
          {updated && (
            <Text as="span" variant="caption" tone="muted" className="ml-auto">
              Updated {updated}
            </Text>
          )}
        </div>
      </div>
    </Card>
  )
}
