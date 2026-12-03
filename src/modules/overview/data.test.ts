import { describe, expect, it } from 'vitest'
import type { ProjectDetail } from '@shared/projects/projectsApi'
import {
  accessColumns,
  accessColumnWidths,
  buildAccessRows,
  buildActivityBars,
  buildAttentionItems,
  buildLiveStats,
  getModuleStatusNote,
  getModuleStatusTag,
  hasCrmPermissions,
  hasHrmsPermissions,
  MODULE_CATALOG,
  PLATFORM_TOOLS,
} from './data'

const sampleProject = (status: ProjectDetail['status']): ProjectDetail => ({
  id: `id-${status}`,
  code: status.toUpperCase(),
  name: `Site ${status}`,
  city: 'Hyderabad',
  status,
  address: null,
  rera_number: null,
  launch_date: null,
  possession_date: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
})

describe('overview live helpers and catalogs', () => {
  it('defines all 13 business modules and wired platform tools', () => {
    expect(MODULE_CATALOG).toHaveLength(13)
    expect(PLATFORM_TOOLS.every((t) => t.to.startsWith('/'))).toBe(true)
    expect(accessColumnWidths).toHaveLength(accessColumns.length)
  })

  it('derives accurate Module on / Module off status tags', () => {
    const crm = MODULE_CATALOG.find((m) => m.name === 'CRM')!
    const hrms = MODULE_CATALOG.find((m) => m.name === 'HRMS')!

    expect(getModuleStatusTag(crm, true)).toBe('Module on')
    expect(getModuleStatusTag(crm, false)).toBe('Module off')
    expect(getModuleStatusTag(hrms, true)).toBe('Module on')
    expect(getModuleStatusTag(hrms, false)).toBe('Module off')
    expect(getModuleStatusNote(hrms, 'Module on', [sampleProject('active')])).toBe(
      '1 site(s) available · Workforce module active',
    )
    expect(getModuleStatusNote(hrms, 'Module off')).toBe('Module off · Not enabled for your role')
    expect(hasHrmsPermissions(['hrms:view'])).toBe(true)
    expect(hasHrmsPermissions(['sales:view', 'users:manage'])).toBe(false)
    expect(getModuleStatusNote(crm, 'Module on', [sampleProject('active')])).toContain(
      '1 live site(s)',
    )
    expect(hasCrmPermissions(['sales:view'])).toBe(true)
    expect(hasCrmPermissions(['users:manage'])).toBe(false)
  })

  it('builds live KPI, access matrix, attention, and activity datasets without mocks', () => {
    const projects = [sampleProject('active'), sampleProject('planning')]
    const users = [
      { id: 'u1', status: 'active' },
      { id: 'u2', status: 'invited' },
    ]
    const roles = [
      { id: 'r1', name: 'Admin', permissions: ['sales:view', 'finance:view'], user_count: 2 },
    ]

    expect(buildLiveStats({ projects, users, roles, unreadCount: 4 })).toEqual([
      ['Projects', '2'],
      ['Live sites', '1'],
      ['Active users', '1'],
      ['Roles', '1'],
      ['Unread alerts', '4'],
    ])

    const rows = buildAccessRows({ roles })
    expect(rows).toHaveLength(1)
    expect(rows[0][2]).toHaveLength(accessColumns.length)

    const attention = buildAttentionItems({
      projects,
      users,
      auditItems: [{ id: 'e1', created_at: '2026-12-02T10:00:00Z', action: 'Failed sign-in' }],
      unreadCount: 3,
    })
    expect(attention.map(([label, val]) => [label, val])).toEqual([
      ['Unread notifications', '3'],
      ['Pending user invitations', '1'],
      ['Projects in planning', '1'],
      ['Recent failed sign-ins', '1'],
    ])

    const bars = buildActivityBars(
      [{ id: 'e1', created_at: '2026-12-02T10:00:00Z', action: 'Updated role' }],
      new Date('2026-12-02T12:00:00Z'),
    )
    expect(bars).toHaveLength(7)
    expect(bars[6].count).toBe(1)
  })
})
