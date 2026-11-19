import type { PropsWithChildren } from 'react'
import { EmptyState } from '../components'
import { SEED_PROJECT_ID, useProject } from '../project/project'

/** Only the seeded project has data; other projects show an empty state. */
export default function ProjectGate({ children }: PropsWithChildren) {
  const project = useProject()
  if (project.id !== SEED_PROJECT_ID) {
    return (
      <EmptyState
        title={`No data for ${project.name} yet`}
        description="Switch to Cedar from the project menu to see the sample data."
      />
    )
  }
  return <>{children}</>
}
