import type { ReactNode } from 'react'
import { Card, EmptyState } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import { useAsync } from '@shared/api/useAsync'
import { useProject } from '@shared/project/project'
import { FinanceContext } from './useFinance'

/**
 * Finds the backend project that matches the selected one, then shows its children. The project
 * switcher still lists local projects, so the match is by name. Keyed by project, so switching
 * projects starts a fresh load.
 */
export default function FinanceProject({ children }: { children: ReactNode }) {
  const project = useProject()
  return (
    <Resolver key={project.id} name={project.name}>
      {children}
    </Resolver>
  )
}

function Resolver({ name, children }: { name: string; children: ReactNode }) {
  const found = useAsync(`project:${name}`, () => findProjectId(name))
  if (found.data) {
    return (
      <FinanceContext.Provider value={{ projectId: found.data, name }}>
        {children}
      </FinanceContext.Provider>
    )
  }
  if (found.error) {
    return <EmptyState title="Could not load finance" description={errorMessage(found.error)} />
  }
  if (found.loading) {
    return (
      <Card>
        <p role="status" className="text-body text-foreground-muted">
          Loading finance…
        </p>
      </Card>
    )
  }
  return (
    <EmptyState
      title={`${name} is not set up in the backend yet`}
      description="Ask an administrator to create the project before raising invoices or recording payments."
    />
  )
}
