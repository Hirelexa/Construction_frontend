import type { PropsWithChildren } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Lock } from 'lucide-react'
import {
  canOpenModule,
  firstOpenModule,
  isEnabled,
  MODULE_HOME,
  MODULE_LABEL,
  moduleOfPath,
} from '../auth/modules'
import { useSession, type ModuleId } from '../auth/session'
import { canAdminister } from '../auth/useCan'
import { EmptyState } from '../components'

const linkClass = 'text-body font-semibold text-brand hover:underline'

/** The ways out of a page the person cannot use: a module they can open, their profile, settings. */
function WayOut() {
  const session = useSession()
  const open = firstOpenModule(session)
  return (
    <div className="mt-2 flex flex-wrap items-center justify-center gap-4">
      {open && (
        <Link to={MODULE_HOME[open]} className={linkClass}>
          Open {MODULE_LABEL[open]}
        </Link>
      )}
      {canAdminister(session) && (
        <Link to="/overview" className={linkClass}>
          Control center
        </Link>
      )}
      <Link to="/profile" className={linkClass}>
        Your profile
      </Link>
    </div>
  )
}

/** Shown on a module's page when the module is not enabled or the person has no role in it. */
export function NoModuleAccess({ module }: { module: ModuleId }) {
  const session = useSession()
  const label = MODULE_LABEL[module]
  const enabled = isEnabled(session, module)
  return (
    <EmptyState
      icon={<Lock size={22} />}
      title={
        enabled ? `You don't have access to ${label}` : `${label} isn't enabled for your company`
      }
      description={
        enabled
          ? `Ask an org admin to give you a ${label} role.`
          : `Your company has not added ${label}. Ask your administrator if you need it.`
      }
      action={<WayOut />}
    />
  )
}

/** For someone who can open no module at all: they can still see their profile and sign out. */
export function NoModules() {
  return (
    <EmptyState
      icon={<Lock size={22} />}
      title="No modules yet"
      description="Your account is set up, but you have not been given a role in any module. Ask an org admin to give you access."
      action={<WayOut />}
    />
  )
}

/** The pages of a module only render for someone who can open that module. */
export function ModuleGate({ children }: PropsWithChildren) {
  const session = useSession()
  const module = moduleOfPath(useLocation().pathname)
  if (module && !canOpenModule(session, module)) return <NoModuleAccess module={module} />
  return <>{children}</>
}

/** `/`: the first module this person can open; the control center for an admin with none. */
export function HomeRedirect() {
  const session = useSession()
  const open = firstOpenModule(session)
  if (open) return <Navigate to={MODULE_HOME[open]} replace />
  if (canAdminister(session)) return <Navigate to="/overview" replace />
  return <NoModules />
}
