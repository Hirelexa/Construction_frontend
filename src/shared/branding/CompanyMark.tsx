import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useSession } from '../auth/session'
import BrandMark, { PRODUCT_NAME } from '../layout/BrandMark'
import { cn } from '../utils/cn'
import { useOrganizationLogo } from './useOrganizationLogo'

/**
 * What the signed-in header shows at its top left: the organization's own logo when it has one, the
 * product mark otherwise (or when the image cannot be loaded). While the logo is on its way an empty
 * box of the same height is shown, so nothing moves when it arrives. Pass `to` to make it a link,
 * `compact` to keep it narrow on phones (where the header bar has little room).
 */
export default function CompanyMark({ to, compact = false }: { to?: string; compact?: boolean }) {
  const organization = useSession()?.organization ?? PRODUCT_NAME
  const { url, loading } = useOrganizationLogo()
  const [broken, setBroken] = useState<string | null>(null)
  const showLogo = url !== null && broken !== url
  const showProduct = !showLogo && !loading

  const mark = showLogo ? (
    <span
      className={cn(
        'flex h-10 items-center justify-start',
        compact ? 'max-w-[110px] sm:max-w-[220px]' : 'max-w-[220px]',
      )}
    >
      <img
        src={url}
        alt={organization}
        onError={() => setBroken(url)}
        className={cn(
          'h-10 object-contain object-left',
          compact ? 'max-w-[110px] sm:max-w-[220px]' : 'max-w-[220px]',
        )}
      />
    </span>
  ) : showProduct ? (
    <BrandMark compact={compact} />
  ) : (
    <span
      aria-hidden="true"
      className={cn('block h-10', compact ? 'w-[40px] sm:w-[160px]' : 'w-[160px]')}
    />
  )

  // Wrapped either way, so the mark sits centred in a header row (the product mark on its own
  // aligns to the top, which suits the stacked sign-in pages but not a header).
  if (!to) return <span className="flex shrink-0 items-center">{mark}</span>
  return (
    <Link to={to} aria-label={showProduct ? PRODUCT_NAME : organization} className="shrink-0">
      {mark}
    </Link>
  )
}
