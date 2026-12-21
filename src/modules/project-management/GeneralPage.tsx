import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { refreshProjects } from '@shared/project/refreshProjects'
import GeneralInformationPage from '@modules/admin/foundation/GeneralInformationPage'
import { loadGeneral, type GeneralInfo } from '@modules/admin/foundation/foundationApi'

type GeneralPageProps = { projectId: string; onChanged: () => void }

/**
 * General Information of the project chosen in the top bar: reads the project's details, then shows
 * the form that changes them. A new name or city reaches the project switcher at once.
 */
export default function GeneralPage({ projectId, onChanged }: GeneralPageProps) {
  const loaded = useAsync(`project-management-general:${projectId}`, () => loadGeneral(projectId))
  const [saved, setSaved] = useState<GeneralInfo | null>(null)
  const info = saved?.id === projectId ? saved : loaded.loading ? undefined : loaded.data

  if (!info) {
    return loaded.error !== undefined ? (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
        Could not load this project. {errorMessage(loaded.error)}
      </p>
    ) : (
      <p role="status" className="text-body text-foreground-muted">
        Loading project…
      </p>
    )
  }
  return (
    <GeneralInformationPage
      key={info.id}
      info={info}
      onSaved={(next) => {
        setSaved(next)
        onChanged()
        void refreshProjects().catch(() => undefined)
      }}
    />
  )
}
