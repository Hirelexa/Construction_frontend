import { describe, expect, it } from 'vitest'
import type { ProjectDetail } from '@shared/projects/projectsApi'
import {
  buildActivityBars,
  buildAttentionItems,
  buildActivityFeed,
  buildKpis,
  greeting,
  moduleLabel,
  timelineProgress,
  TOOL_GROUPS,
  getModuleStatusTag,
  hasCrmPermissions,
  hasHrmsPermissions,
  MODULE_CATALOG,
  PLATFORM_TOOLS,
} from './data'

// A catalogue name with the line break the catalogue puts in it.
const DASHBOARDS = ['Dashboards and', 'reports'].join(String.fromCharCode(10))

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
  })

  it('derives accurate Module on / Module off status tags', () => {
    const crm = MODULE_CATALOG.find((m) => m.name === 'CRM')!
    const hrms = MODULE_CATALOG.find((m) => m.name === 'HRMS')!

    expect(getModuleStatusTag(crm, true)).toBe('Module on')
    expect(getModuleStatusTag(crm, false)).toBe('Module off')
    expect(getModuleStatusTag(hrms, true)).toBe('Module on')
    expect(getModuleStatusTag(hrms, false)).toBe('Module off')
    expect(hasHrmsPermissions(['hrms:view'])).toBe(true)
    expect(hasHrmsPermissions(['sales:view', 'users:manage'])).toBe(false)
    expect(hasCrmPermissions(['sales:view'])).toBe(true)
    expect(hasCrmPermissions(['users:manage'])).toBe(false)
  })

  it('builds live KPI, attention, and activity datasets without mocks', () => {
    const projects = [sampleProject('active'), sampleProject('planning')]
    const users = [
      { id: 'u1', status: 'active' },
      { id: 'u2', status: 'invited' },
    ]
    const roles = [
      { id: 'r1', name: 'Admin', permissions: ['sales:view', 'finance:view'], user_count: 2 },
    ]

    const kpis = buildKpis({
      projects,
      users,
      roles,
      unreadCount: 4,
    })
    expect(kpis.map((k) => [k.label, k.value])).toEqual([
      ['Projects', '2'],
      ['Live sites', '1'],
      ['Active users', '1'],
      ['Roles', '1'],
      ['Unread alerts', '4'],
    ])
    // Context lines come from the same data, never from a guess.
    expect(kpis.find((k) => k.key === 'projects')?.hint).toBe('1 in planning')
    expect(kpis.find((k) => k.key === 'users')?.hint).toBe('1 invited, not yet joined')
    expect(kpis.find((k) => k.key === 'roles')?.hint).toBe('2 people assigned')
    expect(kpis.find((k) => k.key === 'alerts')?.tone).toBe('amber')

    const attention = buildAttentionItems({
      projects,
      users,
      auditItems: [{ id: 'e1', created_at: '2026-12-02T10:00:00Z', action: 'Failed sign-in' }],
      unreadCount: 3,
      can: { users: true, audit: false },
    })
    expect(attention.map((i) => [i.label, i.count, i.to])).toEqual([
      ['Unread notifications', 3, '/notifications'],
      ['Pending user invitations', 1, '/admin/users'],
      // No link where this role has no page for it.
      ['Projects in planning', 1, undefined],
      ['Recent failed sign-ins', 1, undefined],
    ])

    const bars = buildActivityBars(
      [{ id: 'e1', created_at: '2026-12-02T10:00:00Z', action: 'Updated role' }],
      new Date('2026-12-02T12:00:00Z'),
    )
    expect(bars).toHaveLength(7)
    expect(bars[6].count).toBe(1)
  })

  it('shows unknown figures as a dash, not zero', () => {
    const kpis = buildKpis({})
    expect(kpis.find((k) => k.key === 'projects')?.value).toBe('—')
    expect(kpis.find((k) => k.key === 'alerts')?.value).toBe('—')
    expect(kpis.find((k) => k.key === 'alerts')?.hint).toBeUndefined()
  })

  it('turns the newest audit entries into a feed, and nothing when there is no audit access', () => {
    const entries = Array.from({ length: 8 }, (_, i) => ({
      id: `e${i}`,
      created_at: '2026-12-02T10:00:00Z',
      action: `Action ${i}`,
      actor_label: 'Dev Admin',
      category: 'Roles',
      detail: 'Changed Viewer',
    }))
    const feed = buildActivityFeed(entries)
    expect(feed).toHaveLength(6)
    expect(feed[0]).toMatchObject({ actor: 'Dev Admin', action: 'Action 0', category: 'Roles' })
    expect(buildActivityFeed(undefined)).toEqual([])
  })

  it('groups every administration tool under one of the listed groups', () => {
    const ids = TOOL_GROUPS.map((g) => g.id)
    expect(PLATFORM_TOOLS.every((t) => ids.includes(t.group))).toBe(true)
  })

  it('greets by the time of day and names modules on one line', () => {
    expect(greeting(new Date(2026, 11, 3, 9))).toBe('Good morning')
    expect(greeting(new Date(2026, 11, 3, 14))).toBe('Good afternoon')
    expect(greeting(new Date(2026, 11, 3, 20))).toBe('Good evening')
    expect(moduleLabel(DASHBOARDS)).toBe('Dashboards and reports')
  })

  it('measures the calendar between launch and possession, and only when both dates exist', () => {
    const now = new Date('2026-07-01T00:00:00')
    expect(timelineProgress('2026-01-01', '2027-01-01', now)).toBe(50)
    expect(timelineProgress('2026-01-01', '2026-03-01', now)).toBe(100)
    expect(timelineProgress('2027-01-01', '2028-01-01', now)).toBe(0)
    expect(timelineProgress(null, '2027-01-01', now)).toBeUndefined()
    expect(timelineProgress('2027-01-01', '2026-01-01', now)).toBeUndefined()
  })
})
