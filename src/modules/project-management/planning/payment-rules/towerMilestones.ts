import { listTowerSchedule, type TowerMilestone } from '@modules/crm/milestones/milestonesApi'
import type { PickOption } from '@shared/planning'

/** One tower's construction milestones: what a rule for the whole tower can wait for. */
export const loadTowerMilestones = async (
  projectId: string,
  towerId: string,
): Promise<TowerMilestone[]> => (await listTowerSchedule(projectId, towerId)).items

export const towerMilestoneLabel = (m: TowerMilestone): string =>
  m.code ? `${m.code} · ${m.name}` : m.name

export const towerMilestoneOptions =
  (projectId: string, towerId: string) =>
  async (q: string): Promise<PickOption[]> =>
    (await loadTowerMilestones(projectId, towerId))
      .filter((m) => towerMilestoneLabel(m).toLowerCase().includes(q.trim().toLowerCase()))
      .map((m) => ({
        id: m.id,
        label: towerMilestoneLabel(m),
        hint: m.approval_status === 'approved' ? 'approved' : m.status.replaceAll('_', ' '),
      }))
