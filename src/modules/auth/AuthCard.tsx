import type { PropsWithChildren } from 'react'
import { Card } from '@shared/components'
import BrandMark from '@shared/layout/BrandMark'

/** The quiet centred card the account pages share (invitation, forgot and reset password). */
export default function AuthCard({
  title,
  subtitle,
  children,
}: PropsWithChildren<{ title: string; subtitle?: string }>) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10 font-sans">
      <Card padded={false} className="w-full max-w-[420px] p-7 sm:p-8">
        <BrandMark size="lg" />
        <h1 className="mt-8 text-title text-foreground-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-body text-foreground-muted">{subtitle}</p>}
        {children}
      </Card>
    </div>
  )
}
