import type { ReactNode } from 'react'
import { Text } from '@shared/components'
import { greeting } from '../data'

/**
 * The first thing on the page: a greeting for whoever is signed in. Search and the main action sit
 * beside it on a wide screen and under it on a narrow one.
 */
export default function WelcomeHeader({
  name,
  children,
}: {
  /** Missing when nobody is signed in. */
  name?: string
  /** Search and actions. */
  children: ReactNode
}) {
  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <h1 className="sr-only">Control center</h1>
        {name ? (
          <>
            <p className="text-[22px] leading-[27px] font-semibold tracking-[-0.025em] text-foreground-ink sm:text-display">
              {greeting()}, {name}
            </p>
            <Text variant="body" tone="body" className="mt-1 max-w-[620px]">
              Welcome to your organization control center. Here&apos;s what&apos;s happening across
              your workspace.
            </Text>
          </>
        ) : (
          <>
            <p className="text-[22px] leading-[27px] font-semibold tracking-[-0.025em] text-foreground-ink sm:text-display">
              Control center
            </p>
            <Text variant="body" tone="muted" className="mt-1">
              Sign in to view live workspace metrics
            </Text>
          </>
        )}
      </div>
      <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center lg:w-auto">
        {children}
      </div>
    </header>
  )
}
