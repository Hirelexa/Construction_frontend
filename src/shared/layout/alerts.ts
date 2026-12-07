/**
 * What needs attention in the selected project, worked out from the server's own counts (the same
 * filters the Leads and Sales lists use). A count the server cannot give (for example the Sales API
 * is not there) is left out, so the bell never shows a made-up number.
 */
import { useEffect, useState } from 'react'
import { authedFetch } from '../auth/authedFetch'

export type Alert = { title: string; hint: string; to: string }
type Stats = { total: number }

const count = (path: string): Promise<number> => authedFetch<Stats>(path).then((s) => s.total)

export function useAlerts(projectId: string): Alert[] {
  const [alerts, setAlerts] = useState<{ projectId: string; items: Alert[] }>({
    projectId: '',
    items: [],
  })

  useEffect(() => {
    if (!projectId) return
    let current = true
    const base = `/projects/${projectId}`
    void Promise.allSettled([
      count(`${base}/leads/stats?group_by=status&follow_up_due=true`),
      count(`${base}/leads/stats?group_by=status&unassigned=true`),
      count(`${base}/opportunities/stats?group_by=stage&outcome=open`),
    ]).then(([due, unassigned, open]) => {
      if (!current) return
      const items: Alert[] = []
      if (due.status === 'fulfilled' && due.value > 0) {
        items.push({
          title: `${due.value} ${due.value === 1 ? 'lead needs' : 'leads need'} a follow-up`,
          hint: 'Open Leads',
          to: '/crm/sales/leads',
        })
      }
      if (unassigned.status === 'fulfilled' && unassigned.value > 0) {
        items.push({
          title: `${unassigned.value} ${unassigned.value === 1 ? 'lead has' : 'leads have'} no owner`,
          hint: 'Open Leads',
          to: '/crm/sales/leads',
        })
      }
      if (open.status === 'fulfilled' && open.value > 0) {
        items.push({
          title: `${open.value} open ${open.value === 1 ? 'opportunity' : 'opportunities'}`,
          hint: 'Open Opportunities',
          to: '/crm/sales/opportunities',
        })
      }
      setAlerts({ projectId, items })
    })
    return () => {
      current = false
    }
  }, [projectId])

  return alerts.projectId === projectId ? alerts.items : []
}
