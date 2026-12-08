import { ChevronDown, LogOut, Settings, UserRound } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { hasAdminPermission } from '../auth/useCan'
import { useSession } from '../auth/session'
import { useSignOut } from '../auth/useSignOut'
import { Avatar, MenuItem, Popover } from '../components'
import OrganizationSwitcher from './OrganizationSwitcher'

/** The first letters of the first two words of a name: "Praveena K" -> "PK". */
const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')

/**
 * Opens the account menu (profile, settings, sign out). `avatar` is a round picture button; `bar` is
 * the name and role on the top bar. Renders nothing when signed out.
 */
export default function UserMenu({
  size = 34,
  variant = 'avatar',
}: {
  size?: number
  variant?: 'avatar' | 'bar'
}) {
  const session = useSession()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const signOut = useSignOut()
  if (!session) return null
  const canAdminister = hasAdminPermission(session.permissions)
  const roleLabel = pathname.startsWith('/hrms')
    ? session.moduleRoleLabels?.hrms
    : pathname.startsWith('/crm')
      ? session.moduleRoleLabels?.crm
      : pathname === '/setup' &&
          !session.isSystemRole &&
          session.roleLabel.toLowerCase() !== 'administrator'
        ? (session.moduleRoleLabels?.hrms ?? session.moduleRoleLabels?.crm)
        : undefined
  return (
    <Popover
      placement={variant === 'bar' ? 'below' : 'beside'}
      align="right"
      className={variant === 'bar' ? 'w-[260px]' : undefined}
      trigger={({ toggle, open }) =>
        variant === 'bar' ? (
          <button
            type="button"
            aria-label="Account menu"
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={toggle}
            className="flex h-[44px] cursor-pointer items-center gap-2 rounded-full bg-white/80 py-1 pr-1 pl-1 text-left shadow-[0_4px_14px_-8px_rgb(16_40_34/0.35)] ring-1 ring-brand/25 transition-colors hover:bg-white hover:ring-brand/50 xl:pr-3"
          >
            <span
              aria-hidden="true"
              className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-brand text-tag font-semibold text-white"
            >
              {initialsOf(session.name)}
            </span>
            <span className="hidden leading-tight xl:block">
              <span className="block text-subheading">{session.name}</span>
              <span className="block text-tag font-normal text-foreground-muted">
                {roleLabel ?? session.roleLabel}
              </span>
            </span>
            <ChevronDown size={14} className="hidden text-foreground-muted xl:block" />
          </button>
        ) : (
          <button
            type="button"
            aria-label="Account menu"
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={toggle}
            className="flex rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Avatar name={session.name} size={size} className="bg-info-soft text-info" />
          </button>
        )
      }
    >
      {(close) => (
        <div role="menu" aria-label="Account">
          <div className="px-[10px] py-2">
            <div className="truncate text-subheading text-foreground-ink">{session.name}</div>
            <div className="truncate text-caption text-foreground-muted">{session.email}</div>
          </div>
          <div className="my-1 h-px bg-line" />
          <MenuItem onClick={() => (close(), navigate('/profile'))}>
            <UserRound size={15} /> Profile
          </MenuItem>
          {canAdminister && (
            <MenuItem onClick={() => (close(), navigate('/admin'))}>
              <Settings size={15} /> Settings
            </MenuItem>
          )}
          <OrganizationSwitcher onDone={close} />
          <MenuItem danger onClick={() => (close(), signOut())}>
            <LogOut size={15} /> Sign out
          </MenuItem>
        </div>
      )}
    </Popover>
  )
}
