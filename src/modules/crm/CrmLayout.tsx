import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, BookOpen, ChevronDown, FileText, Headset, Search, Settings } from 'lucide-react'
import { Avatar, MenuItem, Popover } from '@shared/components'
import { PROJECTS } from './constants'
import { setProject, useProject } from './store'

const SECTIONS = [
  ['Leads', '/crm/leads'],
  ['Opportunities', '/crm/opportunities'],
  ['Bookings', '/crm/bookings'],
  ['Documents', '/crm/documents'],
] as const

/** Top bar + outlet shared by every CRM page. */
export default function CrmLayout() {
  const { pathname } = useLocation()
  const project = useProject()
  const navigate = useNavigate()
  const current = SECTIONS.find(([, to]) => pathname.startsWith(to))?.[0] ?? 'Leads'
  const icon = (label: string, node: React.ReactNode) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="rounded-control p-2 text-foreground-muted hover:bg-hover"
    >
      {node}
    </button>
  )

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2">
        <div className="flex items-center gap-3">
          <Popover
            trigger={({ toggle }) => (
              <button
                type="button"
                aria-label="Switch CRM section"
                onClick={toggle}
                className="flex items-center gap-1 text-subheading"
              >
                {current} <ChevronDown size={14} />
              </button>
            )}
          >
            {(close) =>
              SECTIONS.map(([label, to]) => (
                <MenuItem key={to} onClick={() => (close(), navigate(to))}>
                  {label}
                </MenuItem>
              ))
            }
          </Popover>
          <label className="relative">
            <Search size={14} className="absolute top-[12px] left-3 text-foreground-muted" />
            <input
              aria-label="Search"
              placeholder="Search"
              className="h-[38px] w-[200px] rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none"
            />
          </label>
        </div>
        <div className="flex items-center gap-1">
          {icon('Docs', <FileText size={18} />)}
          {icon('Guide', <BookOpen size={18} />)}
          {icon('Notifications', <Bell size={18} />)}
          {icon('Settings', <Settings size={18} />)}
          {icon('Support', <Headset size={18} />)}
          <Popover
            align="right"
            trigger={({ toggle }) => (
              <button
                type="button"
                aria-label="Project switcher"
                onClick={toggle}
                className="ml-2 flex items-center gap-2 rounded-control border border-line-input px-2 py-1 text-body"
              >
                <Avatar name={project.name} size={22} /> {project.name} <ChevronDown size={14} />
              </button>
            )}
          >
            {(close) =>
              PROJECTS.map((p) => (
                <MenuItem key={p.id} onClick={() => (close(), setProject(p.id))}>
                  {p.name}
                </MenuItem>
              ))
            }
          </Popover>
        </div>
      </div>
      <div className="no-scroll min-h-0 flex-1 overflow-y-auto p-4">
        <Outlet />
      </div>
    </div>
  )
}
