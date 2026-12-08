import { useState } from 'react'
import { UserPlus } from 'lucide-react'
import { Button, PageHeader, Tabs, useToast } from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import type { ModuleId } from '@shared/auth/session'
import { inviteUser } from '../users'
import AccessMembers from './AccessMembers'
import InviteModal from './InviteModal'

const MODULES: readonly { id: ModuleId; label: string }[] = [
  { id: 'crm', label: 'CRM' },
  { id: 'hrms', label: 'HRMS' },
]

/** Who can open each business module, and the role they hold inside it. */
export default function ModuleAccessPage() {
  const toast = useToast()
  const canManage = useCan('users:manage')
  const canInvite = useCan('users:invite')
  const [module, setModule] = useState<ModuleId>('crm')
  const [inviting, setInviting] = useState(false)
  const label = MODULES.find((m) => m.id === module)?.label ?? module

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Admin"
        title="Module access"
        subtitle="Choose who can open CRM and HRMS and what they can do there. Removing access takes effect on their next request."
        actions={
          canInvite && (
            <Button variant="primary" onClick={() => setInviting(true)}>
              <UserPlus size={14} className="mr-2" /> Invite to {label}
            </Button>
          )
        }
      />
      <Tabs
        label="Module"
        items={MODULES}
        active={module}
        onChange={(id) => setModule(id as ModuleId)}
      />
      <AccessMembers
        key={module}
        scope={{ kind: 'module', module }}
        noun={label}
        canManage={canManage}
      />
      <InviteModal
        open={inviting}
        initial={{ type: 'module', module }}
        onClose={() => setInviting(false)}
        onInvite={(email, name, grant) => {
          setInviting(false)
          inviteUser(email, name, grant).then(
            () => toast('Invitation sent'),
            (error: unknown) =>
              toast(error instanceof Error ? error.message : 'Something went wrong'),
          )
        }}
      />
    </div>
  )
}
