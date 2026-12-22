import { useEffect, useMemo, useState } from 'react'
import { UserPlus } from 'lucide-react'
import { Button, FormField, PageHeader, Select, useToast } from '@shared/components'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { loadAllProjects } from '@shared/projects/projectsApi'
import { inviteUser } from '../users'
import AccessMembers from './AccessMembers'
import InviteModal from './InviteModal'

/** The people who belong to one project, and the role each holds on it. */
export default function ProjectMembersPage() {
  const toast = useToast()
  const canManage = useCan('users:manage')
  const canInvite = useCan('users:invite')
  // The list the Control center and the project picker share (one request, not one per page).
  const loaded = useAsync('projects:all', loadAllProjects)
  const [projectId, setProjectId] = useState('')
  const [inviting, setInviting] = useState(false)

  const failed = loaded.error !== undefined
  useEffect(() => {
    if (failed) toast('Could not load projects')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed])
  const projects = useMemo(
    () => (loaded.data ? loaded.data.filter((p) => p.status !== 'archived') : failed ? [] : null),
    [loaded.data, failed],
  )

  const project = projects?.find((p) => p.id === projectId) ?? projects?.[0]

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Project members"
        subtitle="Only people who are members of a project can see it. Pick a project to see who belongs to it."
        actions={
          canInvite &&
          project && (
            <Button variant="primary" onClick={() => setInviting(true)}>
              <UserPlus size={14} className="mr-2" /> Invite to {project.name}
            </Button>
          )
        }
      />
      {projects !== null && projects.length === 0 && (
        <p className="text-body text-foreground-muted">There are no projects yet.</p>
      )}
      {project && (
        <>
          <div className="w-[300px]">
            <FormField label="Project">
              <Select
                aria-label="Project"
                options={(projects ?? []).map((p) => p.name)}
                value={project.name}
                onChange={(e) =>
                  setProjectId(projects?.find((p) => p.name === e.target.value)?.id ?? '')
                }
              />
            </FormField>
          </div>
          <AccessMembers
            key={project.id}
            scope={{ kind: 'project', projectId: project.id }}
            noun={project.name}
            canManage={canManage}
          />
          <InviteModal
            open={inviting}
            initial={{ type: 'project', projectId: project.id }}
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
        </>
      )}
    </div>
  )
}
