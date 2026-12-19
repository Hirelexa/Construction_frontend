import { useState } from 'react'
import {
  ArrowLeft,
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
import { cn } from '@shared/utils/cn'
import ApprovalsPage from './ApprovalsPage'
import GeneralInformationPage from './GeneralInformationPage'
import LandPage from './LandPage'
import LegalPage from './LegalPage'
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
 * A project's foundation: the pages that describe the project itself. Reached from the Projects
 * list; for the people who manage projects only (the server checks it too).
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
  if (!info) return <p className="text-body text-foreground-muted">Loading project…</p>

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

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link
          to="/admin/projects"
          className="inline-flex items-center gap-1 text-caption font-medium text-foreground-body hover:text-foreground-ink"
        >
          <ArrowLeft size={14} /> Projects
        </Link>
        <h1 className="text-heading">{info.name}</h1>
        <p className="text-caption text-foreground-muted">
          {projectCode(info.project_number)} · {info.code}
        </p>
      </div>
      <div className="flex flex-col gap-4 lg:flex-row">
        <nav aria-label="Project foundation" className="shrink-0 lg:w-[230px]">
          <p className="mb-2 px-3 text-label font-semibold uppercase text-foreground-muted">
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
                <GeneralInformationPage key={info.id} info={info} onSaved={generalChanged} />
              }
            />
            <Route
              path="land"
              element={
                <LandPage key={info.id} projectId={info.id} summary={summary} onChanged={refresh} />
              }
            />
            <Route
              path="legal"
              element={
                <LegalPage
                  key={info.id}
                  projectId={info.id}
                  summary={summary}
                  onChanged={refresh}
                />
              }
            />
            <Route
              path="approvals"
              element={
                <ApprovalsPage
                  key={info.id}
                  projectId={info.id}
                  summary={summary}
                  onChanged={refresh}
                />
              }
            />
            <Route path="*" element={<Navigate to={`${base}/general`} replace />} />
          </Routes>
        </div>
      </div>
    </div>
  )
}
