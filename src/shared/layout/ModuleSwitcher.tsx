import { useLocation } from 'react-router-dom'

type WorkspaceModule = {
  id: 'overview' | 'crm' | 'hrms' | 'projects' | 'alerts' | 'account' | 'setup'
  label: string
}

function resolveActiveModule(pathname: string): WorkspaceModule {
  if (pathname.startsWith('/crm')) return { id: 'crm', label: 'CRM' }
  if (pathname.startsWith('/hrms')) return { id: 'hrms', label: 'HRMS' }
  if (pathname.startsWith('/project-management')) {
    return { id: 'projects', label: 'Project management' }
  }
  if (pathname.startsWith('/notifications')) return { id: 'alerts', label: 'Notifications' }
  if (pathname.startsWith('/profile')) return { id: 'account', label: 'Profile' }
  if (pathname.startsWith('/setup')) return { id: 'setup', label: 'Setup' }
  return { id: 'overview', label: 'Control center' }
}

/**
 * Plain header text label beside the brand mark indicating the active module (CRM, HRMS,
 * Control center, etc.) without a dropdown.
 */
export default function ModuleSwitcher() {
  const { pathname } = useLocation()
  const active = resolveActiveModule(pathname)

  return (
    <div
      aria-label="Active module"
      className="flex items-center gap-2 text-subheading whitespace-nowrap text-foreground-ink"
    >
      <span aria-hidden="true" className="font-normal text-foreground-muted/50">
        /
      </span>
      <span>{active.label}</span>
    </div>
  )
}
