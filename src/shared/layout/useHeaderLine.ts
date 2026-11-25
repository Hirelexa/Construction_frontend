import { useProject } from '../project/project'

/** Context line for page headers: "Thursday 19 November · Cedar Heights, Finance". */
export function useHeaderLine(section?: string): string {
  const project = useProject()
  const date = new Date()
    .toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    .replace(',', '')
  return `${date} · ${project.name}${section ? `, ${section}` : ''}`
}
