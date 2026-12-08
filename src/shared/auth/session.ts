import { ApiError, apiFetch } from '../api/client'
import { createStore } from '../data/createStore'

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
  /**
   * `module:action` keys the person holds right now, for example `finance:payments`. The server has
   * already left out the modules not enabled for the company.
   */
  permissions: string[]
  /** Manages users, the audit log and branding. On its own it opens no module. */
  isOrgAdmin?: boolean
  /** The modules enabled for the company. */
  enabledModules?: ModuleId[]
  /**
   * The modules this person can open: enabled for the company and given a role in. Missing only for a session built
   * without it (older server, tests), and then nothing is hidden by module.
   */
  modules?: ModuleId[]
  /** The role key held in each module, for example `{ crm: 'sales_executive' }`. */
  moduleRoles?: ModuleRoles
  /**
   * The name of the role held in each module, for example `{ hrms: 'Site supervisor' }`. Custom
   * role keys (`custom:<uuid>`) mean nothing to a person, so show these instead.
   */
  moduleRoleLabels?: Partial<Record<ModuleId, string>>
  /** The organization-wide Administrator role (the server's system role). */
  isSystemRole?: boolean
  /**
   * Permissions per module. Not sent by this server: `permissions` already holds what each module
   * role grants, so `hasPermission` falls back to it when this is missing.
   */
  modulePermissions?: Partial<Record<ModuleId, readonly string[]>>
}

/** The business modules a company can have. */
export type ModuleId = 'crm' | 'hrms'
export type ModuleRoles = Partial<Record<ModuleId, string>>

type ApiUser = {
  id: string
  name: string
  email: string
  role: { name: string; is_system?: boolean }
  organization: { id?: string; name: string; logo_version?: number | null }
  permissions: string[]
  is_org_admin?: boolean
  enabled_modules?: ModuleId[]
  /** The modules this person can open. Null (sent by some servers) means none. */
  modules?: readonly string[] | null
  module_roles?: ModuleRoles
  module_role_labels?: Partial<Record<ModuleId, string>>
  /** Permissions per module role, from servers that send them. */
  module_permissions?: Record<string, string[]> | null
}

const KNOWN_MODULES: readonly ModuleId[] = ['crm', 'hrms']

/**
 * The modules in the server's list, unknown ids dropped. A list that is not there at all stays
 * missing (nothing is hidden by module); null means no module (missing data fails closed).
 */
function modulesFrom(modules: readonly string[] | null | undefined): ModuleId[] | undefined {
  if (modules === undefined) return undefined
  if (!Array.isArray(modules)) return []
  return KNOWN_MODULES.filter((id) => modules.includes(id))
}

function modulePermissionsFrom(
  permissions: Record<string, string[]> | null | undefined,
): SessionUser['modulePermissions'] {
  if (!permissions) return undefined
  return {
    crm: Array.isArray(permissions.crm) ? permissions.crm : [],
    hrms: Array.isArray(permissions.hrms) ? permissions.hrms : [],
  }
}

/** What `POST /auth/login` and `POST /auth/refresh` return. */
export type ApiSession = { access_token: string; expires_in: number; user: ApiUser }

export function toSessionUser(user: ApiUser): SessionUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    roleLabel: user.role.name,
    organization: user.organization.name,
    organizationId: user.organization.id,
    logoVersion: user.organization.logo_version ?? null,
    projects: 'Projects you are a member of',
    permissions: user.permissions,
    isOrgAdmin: user.is_org_admin ?? false,
    enabledModules: user.enabled_modules,
    modules: modulesFrom(user.modules),
    moduleRoles: user.module_roles ?? {},
    moduleRoleLabels: user.module_role_labels ?? {},
    isSystemRole: user.role.is_system === true,
    modulePermissions: modulePermissionsFrom(user.module_permissions),
  }
}

const MODULE_NAMES: Record<ModuleId, string> = { crm: 'CRM', hrms: 'HRMS' }

/**
 * The person's role as shown to them: the role named in each module ("CRM: Sales manager · HRMS:
 * Team Lead / Manager"), or the account's role name when the server sent no module roles.
 */
export function roleSummary(user: Pick<SessionUser, 'roleLabel' | 'moduleRoleLabels'>): string {
  const labels = (Object.keys(MODULE_NAMES) as ModuleId[]).flatMap((id) => {
    const label = user.moduleRoleLabels?.[id]
    return label ? [{ id, label }] : []
  })
  if (labels.length === 0) return user.roleLabel
  if (labels.length === 1) return labels[0]?.label ?? user.roleLabel
  return labels.map(({ id, label }) => `${MODULE_NAMES[id]}: ${label}`).join(' · ')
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
    await apiFetch<void>('/auth/logout', { method: 'POST' })
  } catch {
    /* the local session is gone either way; the cookie expires on its own */
  }
}

export const useSession = (): SessionUser | null => store.use().user
export const useAuthStatus = (): AuthStatus => store.use().status
