import type { PropsWithChildren } from 'react'
import { EmptyState } from '../components'
import { isSeedProject, useProject } from '../project/project'

/** Pages still on the sample dataset only have data for Cedar; other projects show an empty state. */
export default function ProjectGate({ children }: PropsWithChildren) {
  const project = useProject()
  if (!isSeedProject(project)) {
    return (
      <EmptyState
        title={`No data for ${project.name} yet`}
        description="Switch to Cedar from the project menu to see the sample data."
      />
    )
  }
  return <>{children}</>
}
