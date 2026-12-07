import { Lock } from 'lucide-react'
import { Link, Outlet } from 'react-router-dom'
import { EmptyState } from '../components'
import { useModuleEnabled } from './access'
import type { ModuleId } from './session'

const LABEL: Record<ModuleId, string> = { crm: 'CRM', hrms: 'HRMS' }

/**
 * Layout route for a business module. When the module is not enabled for this person (never was,
 * switched off for the organization, or their membership was revoked) the routes inside it are
 * replaced by a plain "no access" page. This only decides what the screen shows: the server
 * refuses the module's requests either way.
 */
export default function ModuleGate({ module }: { module: ModuleId }) {
  const enabled = useModuleEnabled(module)
  if (enabled) return <Outlet />
  return (
    <section aria-label={`${LABEL[module]} access`} className="pt-6">
      <EmptyState
        icon={<Lock size={28} />}
        title={`You do not have access to ${LABEL[module]}`}
        description={`${LABEL[module]} is switched off for your account in this organization, or your access was removed. Ask an administrator if you need it back.`}
        action={
          <Link to="/overview" className="mt-2 text-body font-semibold text-brand">
            Back to the control center
          </Link>
        }
      />
    </section>
  )
}
