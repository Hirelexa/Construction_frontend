import { ApiError, apiFetch } from '../api/client'
import { createStore } from '../data/createStore'
import { resetPalette } from '../theme/palette'

/** The signed-in person, as the app uses them. Built from the backend's `GET /auth/me` shape. */
export type SessionUser = {
  id: string
  name: string
  email: string
  /** Display label, for example "Administrator". */
  roleLabel: string
  organization: string
  /** The organization this session is signed in to; switching organization starts a new session. */
  organizationId?: string
  /**
   * Version of the organization's logo; `null` or missing means it has none. It changes every time
   * the logo changes, so it doubles as a cache key for the image.
   */
  logoVersion?: number | null
  /**
   * Display text for the projects the person can open. The project switcher lists the real ones:
   * the server only returns projects this person is a member of.
   */
  projects: string
  /** `module:action` keys the role holds right now, for example `finance:payments`. */
  permissions: string[]
  /** The organization-wide Administrator role. */
  isSystemRole?: boolean
  /** Active module memberships reported by the backend, scoped to the current organization. */
  modules?: readonly ModuleId[] | null
  /** Permissions held by each active module role, independently of the organization role. */
  modulePermissions?: Record<ModuleId, readonly string[]>
  /** The name of the person's role in each module, for example `hrms: "HR Manager"`. */
  moduleRoles?: Partial<Record<ModuleId, string>>
}

/** The business modules a membership can grant. */
export type ModuleId = 'crm' | 'hrms'
export const MODULE_IDS: readonly ModuleId[] = ['crm', 'hrms']

type ApiUser = {
  id: string
  name: string
  email: string
  role: { name: string; is_system?: boolean }
  organization: { id?: string; name: string; logo_version?: number | null }
  permissions: string[]
  /** Modules this person can open in this organization, when the server reports them. */
  modules?: string[] | null
  /** What the person's role in each module lets them do there (`crm`, `hrms`), when reported. */
  module_permissions?: Record<string, string[]> | null
  /** The person's role name in each module, when reported. */
  module_roles?: Record<string, string> | null
}

/** What `POST /auth/login` and `POST /auth/refresh` return. */
export type ApiSession = { access_token: string; expires_in: number; user: ApiUser }

/**
 * A backend from before scoped access sends neither `modules` nor `module_permissions`. Treating
 * that as "no modules" would switch CRM and HRMS off for everyone, so derive them from the
 * permissions the way the app always did. Any backend that sends the field, even as null or an
 * empty list, is still trusted: that fails closed.
 */
function legacyModuleAccess(user: ApiUser): Pick<SessionUser, 'modules' | 'modulePermissions'> {
  const hrms = user.permissions.filter((p) => p.startsWith('hrms:'))
  const crm = user.permissions.filter((p) => !p.startsWith('hrms:'))
  const system = user.role.is_system === true
  return {
    modules: MODULE_IDS.filter((id) => system || (id === 'hrms' ? hrms : crm).length > 0),
    modulePermissions: { crm, hrms },
  }
}

/** The permissions that belong to the organization role, not to any module. */
const ORGANIZATION_PERMISSIONS: readonly string[] = [
  'users:invite',
  'users:manage',
  'roles:manage',
  'audit:view',
]

/**
 * What the screens may offer. The server checks module pages (CRM, HRMS) against the person's role
 * in that module, not their organization role, so when it reports module permissions the screens
 * follow them: the organization-level permissions from the organization role, plus whatever the
 * module roles grant. A server that does not report them keeps the organization role's list.
 */
function effectivePermissions(user: ApiUser): string[] {
  const byModule = user.module_permissions
  if (!byModule) return user.permissions
  const own = user.permissions.filter((p) => ORGANIZATION_PERMISSIONS.includes(p))
  const scoped = MODULE_IDS.flatMap((id) => byModule[id] ?? [])
  return [...new Set([...own, ...scoped])]
}

export function toSessionUser(user: ApiUser): SessionUser {
  const scoped =
    user.modules === undefined && user.module_permissions === undefined
      ? legacyModuleAccess(user)
      : null
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    roleLabel: user.role.name,
    organization: user.organization.name,
    organizationId: user.organization.id,
    logoVersion: user.organization.logo_version ?? null,
    projects: 'Projects you are a member of',
    permissions: effectivePermissions(user),
    isSystemRole: user.role.is_system === true,
    modules:
      scoped?.modules ??
      (Array.isArray(user.modules) ? MODULE_IDS.filter((id) => user.modules?.includes(id)) : []),
    moduleRoles: Object.fromEntries(
      MODULE_IDS.flatMap((id) => {
        const name = user.module_roles?.[id]
        return name ? [[id, name]] : []
      }),
    ),
    modulePermissions: scoped?.modulePermissions ?? {
      crm: Array.isArray(user.module_permissions?.crm) ? user.module_permissions.crm : [],
      hrms: Array.isArray(user.module_permissions?.hrms) ? user.module_permissions.hrms : [],
    },
  }
}

/**
 * The role to show beside the person's name. Inside a module (for example `/hrms`) it is their role
 * in that module; a person with one module only shows that role too. Otherwise it is their
 * organization role, and the Administrator always shows as Administrator.
 */
export function displayRole(user: SessionUser, pathname = ''): string {
  if (user.isSystemRole) return user.roleLabel
  const roles = user.moduleRoles ?? {}
  const inModule = MODULE_IDS.find((id) => pathname === `/${id}` || pathname.startsWith(`/${id}/`))
  if (inModule && roles[inModule]) return roles[inModule]
  const held = MODULE_IDS.filter((id) => roles[id])
  const only = held.length === 1 ? roles[held[0]!] : undefined
  return only ?? user.roleLabel
}

/** Replace the signed-in person's details (for example after their access changed on the server). */
export function updateSessionUser(user: SessionUser): void {
  store.update((s) => (s.user ? { ...s, user } : s))
}

/**
 * `loading` is only the moment between opening the app and finding out whether a refresh cookie is
 * still good. Nothing is stored in the browser by this code: the access token lives in memory, and
 * the refresh token is an HttpOnly cookie that scripts cannot read.
 */
export type AuthStatus = 'loading' | 'signed-in' | 'signed-out'

type State = { status: AuthStatus; user: SessionUser | null; accessToken: string | null }

const store = createStore<State>({ status: 'loading', user: null, accessToken: null })

let timer: ReturnType<typeof setTimeout> | undefined
let inflight: Promise<boolean> | null = null
// Bumped every time a session ends, so a refresh that was already on its way when the person signed
// out cannot sign them back in when its answer finally arrives.
let generation = 0

/** Refresh a minute before the access token expires, never sooner than 5 seconds from now. */
function scheduleRefresh(expiresInSeconds: number): void {
  clearTimeout(timer)
  timer = setTimeout(() => void refreshSession(), Math.max(5, expiresInSeconds - 60) * 1000)
}

export function startSession(
  user: SessionUser,
  accessToken: string,
  expiresInSeconds: number,
): void {
  store.set({ status: 'signed-in', user, accessToken })
  scheduleRefresh(expiresInSeconds)
}

export function endSession(): void {
  generation += 1
  inflight = null
  clearTimeout(timer)
  store.set({ status: 'signed-out', user: null, accessToken: null })
}

/** Record a new logo version (or `null` after the logo was removed) so every header updates at once. */
export function setLogoVersion(logoVersion: number | null): void {
  store.update((s) => (s.user ? { ...s, user: { ...s.user, logoVersion } } : s))
}

/** Update the organization display name in the active session so headers and overview sync at once. */
export function setOrganizationName(organization: string): void {
  store.update((s) => (s.user ? { ...s, user: { ...s.user, organization } } : s))
}

/** Call `listener` after every change of the session; returns the unsubscribe function. */
export const subscribeSession = (listener: () => void): (() => void) => store.subscribe(listener)

export const getSessionUser = (): SessionUser | null => store.get().user

export const getAccessToken = (): string | null => store.get().accessToken

/**
 * Trade the refresh cookie for a new access token. One request at a time, however many callers.
 * Resolves true when a session is active afterwards. A rejected cookie signs the user out; a network
 * or server problem keeps them signed in and tries again shortly.
 */
export function refreshSession(): Promise<boolean> {
  if (inflight) return inflight
  const started = generation
  const run = (async () => {
    try {
      const next = await apiFetch<ApiSession>('/auth/refresh', { method: 'POST' })
      if (started !== generation) return false // signed out while this was in flight: ignore it
      startSession(toSessionUser(next.user), next.access_token, next.expires_in)
      return true
    } catch (error) {
      if (started !== generation) return false
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        endSession()
      } else if (store.get().status === 'signed-in') {
        scheduleRefresh(90) // try again in 30 seconds
      }
      return false
    } finally {
      // Only a session ending replaces `inflight`, and that bumps `generation`: so an unchanged
      // generation means this request is still the current one.
      if (started === generation) inflight = null
    }
  })()
  inflight = run
  return run
}

/** Run once when the app opens: pick the session up again from the refresh cookie, if there is one. */
export async function restoreSession(): Promise<void> {
  if (store.get().status === 'signed-in') return
  store.set({ status: 'loading', user: null, accessToken: null })
  await refreshSession()
  if (store.get().status === 'loading') endSession() // server unreachable: show the sign-in page
}

/** Sign out on the server (best effort) and forget the session here straight away. */
export async function signOutEverywhere(): Promise<void> {
  endSession()
  try {
    window.localStorage.clear()
  } catch {
    /* storage unavailable */
  }
  resetPalette()
  try {
    await apiFetch<void>('/auth/logout', { method: 'POST' })
  } catch {
    /* the local session is gone either way; the cookie expires on its own */
  }
}

export const useSession = (): SessionUser | null => store.use().user
export const useAuthStatus = (): AuthStatus => store.use().status
