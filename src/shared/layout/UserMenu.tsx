import { ChevronDown, LogOut, Settings, UserRound } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useSession } from '../auth/session'
import { useSignOut } from '../auth/useSignOut'
import { Avatar, MenuItem, Popover } from '../components'

/** Whoever holds one of these can open the Admin portal (Settings). */
const ADMIN_PERMISSIONS = ['roles:manage', 'users:manage', 'users:invite', 'audit:view']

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
  const signOut = useSignOut()
  if (!session) return null
  const canAdminister = session.permissions.some((p) => ADMIN_PERMISSIONS.includes(p))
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
            className="flex h-[42px] cursor-pointer items-center gap-2 rounded-full px-2 text-left transition-colors hover:bg-white/80 md:px-3"
          >
            <Avatar name={session.name} size={30} className="bg-info-soft text-info md:hidden" />
            <span className="hidden leading-tight md:block">
              <span className="block text-subheading">{session.name}</span>
              <span className="block text-tag font-normal text-foreground-muted">
                {session.roleLabel}
              </span>
            </span>
            <ChevronDown size={14} className="hidden text-foreground-muted md:block" />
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
          <MenuItem danger onClick={() => (close(), signOut())}>
            <LogOut size={15} /> Sign out
          </MenuItem>
        </div>
      )}
    </Popover>
  )
}
