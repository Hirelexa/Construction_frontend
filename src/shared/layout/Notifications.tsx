import { Bell } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useNotifications } from '../notifications/useNotifications'
import { BAR_BUTTON } from './barStyles'

/** The bell in the top bar: shows unread badge and navigates straight to Notification centre. */
export default function Notifications({ projectId }: { projectId: string }) {
  const navigate = useNavigate()
  const n = useNotifications(projectId)
  const label = n.unread > 0 ? `Notifications, ${n.unread} unread` : 'Notifications'

  return (
    <button
      type="button"
      aria-label={label}
      title="Notifications"
      onClick={() => navigate('/notifications')}
      className={BAR_BUTTON}
    >
      <Bell size={17} />
      {n.unread > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-[6px] -right-[6px] flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-tag leading-none font-semibold text-white"
        >
          {n.unread > 99 ? '99+' : n.unread}
        </span>
      )}
    </button>
  )
}
