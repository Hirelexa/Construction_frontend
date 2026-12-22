import { useEffect, useRef, useState } from 'react'
import { authedFetch } from '@shared/auth/authedFetch'
import { useAsync } from '../api/useAsync'
import { useSession } from '../auth/session'
import { hasPermission } from '../auth/useCan'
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
  // The full booking list needs sales access; a finance-only role gets each booking it shows by ID.
  const canList = hasPermission(me, 'sales:view')
  const bookings = useAsync(`dir-bookings:${projectId}`, () => loadBookingIndex(projectId), {
    enabled: Boolean(projectId) && canList,
  })
  const [single, setSingle] = useState<Map<string, BookingRef>>(new Map())
  const wanted = useRef(new Set<string>())
  const asked = useRef(new Set<string>())
  useEffect(() => {
    if (canList || !projectId) return
    for (const id of wanted.current) {
      if (asked.current.has(id) || asked.current.size >= 40) continue
      asked.current.add(id)
      authedFetch<{ booking_number: number; buyer_name: string }>(
        `/projects/${projectId}/bookings/${id}/finance`,
      )
        .then((b) =>
          setSingle((m) =>
            new Map(m).set(id, {
              id,
              number: String(b.booking_number),
              buyer: b.buyer_name,
              unit: '',
              tower: '',
            }),
          ),
        )
        .catch(() => undefined)
    }
  })
  const lookup = (id: string | null | undefined): BookingRef | undefined => {
    if (!id) return undefined
    wanted.current.add(id)
    return bookings.data?.get(id) ?? single.get(id)
  }
  const users = useAsync(`dir-users:${projectId}`, () => loadUserNames(projectId), {
    enabled: Boolean(projectId) && hasPermission(me, 'planning:view'),
  })
  const towers = useAsync(`dir-towers:${projectId}`, () => loadTowers(projectId).catch(() => []), {
    enabled: Boolean(projectId),
  })
  const sources = useAsync('dir-sources', () => listLeadSources().catch(() => []))
  return {
    towerName: (id: string): string => towers.data?.find((t) => t.id === id)?.name ?? 'Tower',
    sourceName: (id: string): string => sources.data?.find((s) => s.id === id)?.name ?? 'Channel',
    ready: !bookings.loading && !users.loading,
    booking: lookup,
    bookingName: (id: string | null | undefined): string => (id ? bookingTitle(lookup(id)) : '—'),
    userName: (id: string | null | undefined): string => {
      if (!id) return 'Unassigned'
      if (id === me?.id) return `${me.name} (you)`
      return users.data?.get(id) ?? 'Another team member'
    },
  }
}
