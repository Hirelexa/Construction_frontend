import { LogOut, Settings, UserRound } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useSession } from '../auth/session'
import { useSignOut } from '../auth/useSignOut'
import { Avatar, MenuItem, Popover } from '../components'

/** Whoever holds one of these can open the Admin portal (Settings). */
const ADMIN_PERMISSIONS = ['roles:manage', 'users:manage', 'users:invite', 'audit:view']

/** Avatar button that opens the account menu (profile and sign out). Renders nothing when signed out. */
export default function UserMenu({ size = 34 }: { size?: number }) {
  const session = useSession()
  const navigate = useNavigate()
  const signOut = useSignOut()
  if (!session) return null
  const canAdminister = session.permissions.some((p) => ADMIN_PERMISSIONS.includes(p))
  return (
    <Popover
      placement="beside"
      trigger={({ toggle, open }) => (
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
      )}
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
