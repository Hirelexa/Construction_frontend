import type { ReactNode } from 'react'
import { EmptyState } from '@shared/components'
import { useCanAny } from './useCanAny'

/** Route guard for the planning screens: says plainly when the role has no access. */
export function PermissionGate({ any, children }: { any: readonly string[]; children: ReactNode }) {
  const ok = useCanAny(any)
  if (ok) return <>{children}</>
  return (
    <EmptyState
      title="You do not have access to this page"
      description="Your role does not include it. Ask an administrator to add the permission if you need it."
    />
  )
}
