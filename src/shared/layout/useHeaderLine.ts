import { useDataset } from '../data/store'
import { useProject } from '../project/project'

/** Context line for page headers: "Thursday 19 November · Cedar, Finance". */
export function useHeaderLine(section?: string): string {
  const { today } = useDataset()
  const project = useProject()
  const date = new Date(`${today}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
  return `${date.replace(',', '')} · ${project.name}${section ? `, ${section}` : ''}`
}
