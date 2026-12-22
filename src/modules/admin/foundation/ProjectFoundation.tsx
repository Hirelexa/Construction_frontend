import { useState } from 'react'
import {
  ArrowLeft,
  Building2,
  FileCheck2,
  Home,
  Map as MapIcon,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react'
import { Link, NavLink, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { PageShimmer } from '@shared/components/LoadingShimmer'
import { setProject } from '@shared/project/project'
import { cn } from '@shared/utils/cn'
import ApprovalsPage from './ApprovalsPage'
import GeneralInformationPage from './GeneralInformationPage'
import LandPage from './LandPage'
import LegalPage from './LegalPage'
import { STATUSES, labelOf } from './generalOptions'
import { IconTile } from './setupLook'
import {
  STATUS_WORDS,
  loadGeneral,
  loadSummary,
  projectCode,
  type FoundationSummary,
  type GeneralInfo,
  type PageStatus,
} from './foundationApi'

const DOT: Record<PageStatus, string> = {
  complete: 'bg-success',
  in_progress: 'bg-info',
  not_started: 'bg-line-input',
}

type PageId = keyof FoundationSummary

const PAGES: readonly { id: PageId; path: string; label: string; icon: LucideIcon }[] = [
  { id: 'general', path: 'general', label: 'General Information', icon: Home },
  { id: 'land', path: 'land', label: 'Land & Ownership', icon: MapIcon },
  { id: 'legal', path: 'legal', label: 'Legal Documentation', icon: ShieldCheck },
  { id: 'approvals', path: 'approvals', label: 'Liaisoning & Approvals', icon: FileCheck2 },
]

/**
 * The line at the top of each page here: the details are shown, and changed in Project
 * management. The link also chooses this project in the top bar, so the page it opens is this one.
 */
function ViewOnly({ projectId, path }: { projectId: string; path: string }) {
  return (
    <p className="flex flex-wrap items-center gap-1 rounded-control bg-info-soft px-3 py-2 text-caption text-info">
      <span>View only. The project details are entered in Project setup.</span>
      <Link
        to={`/project-management/${path}`}
        onClick={() => setProject(projectId)}
        className="font-semibold underline"
      >
        Edit in Project setup
      </Link>
    </p>
  )
}

/**
 * A project's foundation, to look at: the pages that describe the project itself. Reached from the
 * Projects list; for the people who manage projects only (the server checks it too). The details
 * are entered in Project management, so nothing here changes them.
 */
export default function ProjectFoundation() {
  const { projectId = '' } = useParams()
  // Absolute: a relative link inside this wildcard route would pile up on the address.
  const base = `/admin/projects/${projectId}`
  const canManage = useCan('roles:manage')
  const [version, setVersion] = useState(0)
  const [saved, setSaved] = useState<GeneralInfo | null>(null)
  const loaded = useAsync(
    `foundation-general:${projectId}:${version}`,
    () => loadGeneral(projectId),
    {
      enabled: canManage,
    },
  )
  const summary = useAsync(
    `foundation-summary:${projectId}:${version}`,
    () => loadSummary(projectId),
    {
      enabled: canManage,
    },
  ).data
  const info = saved?.id === projectId ? saved : loaded.data

  if (!canManage) {
    return (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
        Only the people who manage projects can open the project foundation.
      </p>
    )
  }
  if (loaded.error !== undefined && !info) {
    return (
      <div className="flex flex-col gap-3">
        <Link to="/admin/projects" className="text-body font-semibold text-brand">
          Back to projects
        </Link>
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
          Could not load this project. {errorMessage(loaded.error)}
        </p>
      </div>
    )
  }
  if (!info) return <PageShimmer label="Loading project foundation" />

  /** Something on a page changed: ask again for the figures and the dots. */
  const refresh = () => setVersion((v) => v + 1)
  const generalChanged = (next: GeneralInfo) => {
    setSaved(next)
    refresh()
  }
  const statusOf = (id: PageId): PageStatus => {
    if (id === 'general' && !summary) return info.missing.length === 0 ? 'complete' : 'in_progress'
    return summary?.[id].status ?? 'not_started'
  }

  const done = PAGES.filter(({ id }) => statusOf(id) === 'complete').length
  const percent = Math.round((done / PAGES.length) * 100)

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link
          to="/admin/projects"
          className="inline-flex items-center gap-1 text-caption font-medium text-foreground-body hover:text-foreground-ink"
        >
          <ArrowLeft size={14} /> Projects
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-4 rounded-card border border-line bg-surface px-4 py-3 shadow-sm">
        <IconTile icon={Building2} tone="blue" size={46} />
        <div className="min-w-0">
          <h1 className="text-heading">{info.name}</h1>
          <p className="text-caption text-foreground-muted">
            {projectCode(info.project_number)} · {info.code}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-6">
          <div>
            <p className="text-caption text-foreground-muted">Status</p>
            <p className="text-body font-semibold">
              {info.status === 'archived' ? 'Archived' : labelOf(STATUSES, info.status)}
            </p>
          </div>
          <div className="min-w-[120px]">
            <p className="flex justify-between text-caption text-foreground-muted">
              <span>Foundation</span>
              <span>{percent}%</span>
            </p>
            <div
              role="progressbar"
              aria-label="Foundation steps complete"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="mt-1 h-[6px] overflow-hidden rounded-full bg-neutral-soft"
            >
              <div className="h-full rounded-full bg-brand" style={{ width: `${percent}%` }} />
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-4 lg:flex-row">
        <nav
          aria-label="Project foundation"
          className="shrink-0 self-start rounded-card border border-line bg-surface p-2 shadow-sm lg:w-[230px]"
        >
          <p className="mb-1 px-3 pt-2 text-label font-semibold uppercase text-foreground-muted">
            Project foundation
          </p>
          <div className="flex gap-1 overflow-x-auto lg:flex-col">
            {PAGES.map(({ id, path, label, icon: Icon }) => (
              <NavLink
                key={path}
                to={`${base}/${path}`}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2 rounded-control px-3 py-2 text-body whitespace-nowrap',
                    isActive
                      ? 'bg-pale font-semibold text-brand'
                      : 'text-foreground-body hover:bg-hover',
                  )
                }
              >
                <Icon size={16} />
                <span className="flex-1">{label}</span>
                <span
                  role="img"
                  aria-label={STATUS_WORDS[statusOf(id)]}
                  className={cn('h-2 w-2 rounded-full', DOT[statusOf(id)])}
                />
              </NavLink>
            ))}
          </div>
        </nav>
        <div className="min-w-0 flex-1">
          <Routes>
            <Route index element={<Navigate to={`${base}/general`} replace />} />
            <Route
              path="general"
              element={
                <div className="flex flex-col gap-4">
                  <ViewOnly projectId={info.id} path="general" />
                  <GeneralInformationPage
                    key={info.id}
                    info={info}
                    onSaved={generalChanged}
                    readOnly
                  />
                </div>
              }
            />
            <Route
              path="land"
              element={
                <div className="flex flex-col gap-4">
                  <ViewOnly projectId={info.id} path="land" />
                  <LandPage
                    key={info.id}
                    projectId={info.id}
                    summary={summary}
                    onChanged={refresh}
                    readOnly
                  />
                </div>
              }
            />
            <Route
              path="legal"
              element={
                <div className="flex flex-col gap-4">
                  <ViewOnly projectId={info.id} path="legal" />
                  <LegalPage
                    key={info.id}
                    projectId={info.id}
                    summary={summary}
                    onChanged={refresh}
                    readOnly
                  />
                </div>
              }
            />
            <Route
              path="approvals"
              element={
                <div className="flex flex-col gap-4">
                  <ViewOnly projectId={info.id} path="approvals" />
                  <ApprovalsPage
                    key={info.id}
                    projectId={info.id}
                    summary={summary}
                    onChanged={refresh}
                    readOnly
                  />
                </div>
              }
            />
            <Route path="*" element={<Navigate to={`${base}/general`} replace />} />
          </Routes>
        </div>
      </div>
    </div>
  )
}
