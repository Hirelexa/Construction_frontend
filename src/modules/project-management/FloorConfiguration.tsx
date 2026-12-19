import { useMemo } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import RegisterTable from '@modules/admin/foundation/RegisterTable'
import { FLOOR_CONFIGURATION } from '@modules/admin/foundation/registers'
import { loadTowers } from './managementApi'

type FloorConfigurationProps = {
  projectId: string
  onChanged: () => void
}

/** The floors of each building: what each is used for, its area and height, and its flats. */
export default function FloorConfiguration({ projectId, onChanged }: FloorConfigurationProps) {
  const canStructure = useCan('inventory:manage')
  // The buildings a floor can be added to come from the structure.
  const towers = useAsync(`mgmt-floor-towers:${projectId}`, () => loadTowers(projectId), {
    enabled: canStructure,
  }).data
  const ctx = useMemo(
    () => ({
      parcels: [],
      approvals: [],
      towers: (towers ?? []).map((t) => ({ id: t.id, name: t.name })),
    }),
    [towers],
  )
  return (
    <RegisterTable
      projectId={projectId}
      spec={FLOOR_CONFIGURATION}
      ctx={ctx}
      onChanged={onChanged}
    />
  )
}
