import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useSession } from '../auth/session'
import BrandMark, { PRODUCT_NAME } from '../layout/BrandMark'
import { useOrganizationLogo } from './useOrganizationLogo'

/**
 * What the signed-in header shows at its top left: the organization's own logo when it has one, the
 * product mark otherwise (or when the image cannot be loaded). While the logo is on its way an empty
 * box of the same height is shown, so nothing moves when it arrives. Pass `to` to make it a link.
 */
export default function CompanyMark({ to }: { to?: string }) {
  const organization = useSession()?.organization ?? PRODUCT_NAME
  const { url, loading } = useOrganizationLogo()
  const [broken, setBroken] = useState<string | null>(null)
  const showLogo = url !== null && broken !== url
  const showProduct = !showLogo && !loading

  const mark = showLogo ? (
    <span className="flex h-10 max-w-[220px] items-center justify-start">
      <img
        src={url}
        alt={organization}
        onError={() => setBroken(url)}
        className="h-10 max-w-[220px] object-contain object-left"
      />
    </span>
  ) : showProduct ? (
    <BrandMark />
  ) : (
    <span aria-hidden="true" className="block h-10 w-[160px]" />
  )

  if (!to) return mark
  return (
    <Link to={to} aria-label={showProduct ? PRODUCT_NAME : organization} className="shrink-0">
      {mark}
    </Link>
  )
}
