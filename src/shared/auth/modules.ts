import { useSession, type ModuleId, type SessionUser } from './session'

export const MODULE_IDS: readonly ModuleId[] = ['crm', 'hrms']

export const MODULE_LABEL: Record<ModuleId, string> = { crm: 'CRM', hrms: 'HRMS' }

/** Where each module opens. */
export const MODULE_HOME: Record<ModuleId, string> = { crm: '/crm/dashboard', hrms: '/hrms' }

/**
 * Whether this person can open a module: it is enabled for the company and they hold a role in it. A
 * session without the module list (older server) hides nothing. The server checks every request.
 */
export const canOpenModule = (user: SessionUser | null | undefined, id: ModuleId): boolean =>
  Boolean(user) && (!user!.modules || user!.modules.includes(id))

/** Whether a module is enabled for the company; unknown counts as yes. */
export const isEnabled = (user: SessionUser | null | undefined, id: ModuleId): boolean =>
  !user?.enabledModules || user.enabledModules.includes(id)

export const useCanOpenModule = (id: ModuleId): boolean => canOpenModule(useSession(), id)

/** The first module this person can open, or null when they have none. */
export const firstOpenModule = (user: SessionUser | null | undefined): ModuleId | null =>
  MODULE_IDS.find((id) => canOpenModule(user, id)) ?? null

/** The module a path belongs to, if any. */
export const moduleOfPath = (pathname: string): ModuleId | null =>
  MODULE_IDS.find((id) => pathname === `/${id}` || pathname.startsWith(`/${id}/`)) ?? null
