import { useAsync } from '@shared/api/useAsync'
import { loadSiteConfig } from './config'
import { loadUsers } from './users'

/**
 * The people and the roles live in stores (`adminUsers`, `siteConfig`) that every admin page reads.
 * These ask for them through `useAsync`, so moving between the admin pages sends one request, not
 * one per page, and any save (which reloads the store itself) ends that.
 */
export const useAdminUsers = (enabled = true) => useAsync('admin:users', loadUsers, { enabled })

export const useAdminRoles = (enabled = true) =>
  useAsync('admin:roles', loadSiteConfig, { enabled })
