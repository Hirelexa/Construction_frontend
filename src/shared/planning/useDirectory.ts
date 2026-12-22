import { useAsync } from '../api/useAsync'
import { useSession } from '../auth/session'
import { listLeadSources } from '../api/leadSources'
import {
  bookingTitle,
  loadBookingIndex,
  loadTowers,
  loadUserNames,
  type BookingRef,
} from './lookups'

/**
 * Names for the IDs RC2 rows carry. Rows keep the ID for links; screens show the name. A person or
 * booking this user cannot see is shown as such, never as a raw identifier.
 */
export function useDirectory(projectId: string) {
  const me = useSession()
  const bookings = useAsync(`dir-bookings:${projectId}`, () => loadBookingIndex(projectId), {
    enabled: Boolean(projectId),
  })
  const users = useAsync(`dir-users:${projectId}`, () => loadUserNames(projectId), {
    enabled: Boolean(projectId),
  })
  const towers = useAsync(`dir-towers:${projectId}`, () => loadTowers(projectId), {
    enabled: Boolean(projectId),
  })
  const sources = useAsync('dir-sources', () => listLeadSources())
  return {
    towerName: (id: string): string => towers.data?.find((t) => t.id === id)?.name ?? 'Tower',
    sourceName: (id: string): string => sources.data?.find((s) => s.id === id)?.name ?? 'Channel',
    ready: !bookings.loading && !users.loading,
    booking: (id: string | null | undefined): BookingRef | undefined =>
      id ? bookings.data?.get(id) : undefined,
    bookingName: (id: string | null | undefined): string =>
      id ? bookingTitle(bookings.data?.get(id)) : '—',
    userName: (id: string | null | undefined): string => {
      if (!id) return 'Unassigned'
      if (id === me?.id) return `${me.name} (you)`
      return users.data?.get(id) ?? 'Another team member'
    },
  }
}
