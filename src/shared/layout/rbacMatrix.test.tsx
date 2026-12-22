import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession } from '../auth/session'

/**
 * Role-based visibility of the planning navigation, using the permission sets the backend gives its
 * default roles (app/modules/auth/permissions.py). Mocked: no server is involved. The matrix the
 * report RBAC_TEST_MATRIX.md shows is this table.
 */
const ACCOUNTS = [
  'dashboard:view',
  'finance:view',
  'finance:invoice',
  'certification:view',
  'billing_rules:view',
  'billing:action',
  'billing:submit',
  'billing:issue',
  'payment_evidence:view',
  'payment_evidence:create',
  'payment_evidence:action',
  'payment_evidence:verify',
  'collections:view',
  'collections:create',
  'collections:action',
  'loans:view',
  'loans:create',
  'loans:action',
  'loans:request',
  'refunds:view',
  'refunds:create',
  'refunds:action',
  'forecast:view',
  'forecast:calculate',
  'planning:view',
  'planning:import',
  'planning:export',
  'planning:upload',
  'planning:download',
]
const PLANNING_CHECKER = [
  'sales:view',
  'sales_planning:view',
  'sales_planning:approve',
  'marketing:view',
  'marketing_planning:view',
  'marketing_planning:approve',
  'refunds:view',
  'refunds:approve',
  'planning:view',
  'planning:review',
]
const SALES_EXEC = ['sales:view', 'sales:edit', 'dashboard:view', 'inventory:view']

const GROUP = [
  'Management Overview',
  'Action Center',
  'Sales Plans',
  'Marketing Projections',
  'Customer Payments',
  'Rolling Cash Forecast',
]
const CASES: [string, string[], string[]][] = [
  [
    'Accounts',
    ACCOUNTS,
    ['Management Overview', 'Action Center', 'Customer Payments', 'Rolling Cash Forecast'],
  ],
  [
    'Planning checker (approvers only)',
    PLANNING_CHECKER,
    [
      'Management Overview',
      'Action Center',
      'Sales Plans',
      'Marketing Projections',
      'Customer Payments',
    ],
  ],
  ['Sales executive', SALES_EXEC, []],
]

describe('planning navigation by role', () => {
  it.each(CASES)('%s sees exactly its planning items', (_role, permissions, expected) => {
    startSession(
      {
        id: 'u1',
        name: 'P',
        email: 'p@x',
        roleLabel: 'Administrator',
        organization: 'D',
        projects: 'All projects',
        permissions,
      },
      'tok',
      900,
    )
    window.history.pushState({}, '', '/crm/dashboard')
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    const shown = GROUP.filter((label) => within(nav).queryByRole('link', { name: label }))
    expect(shown).toEqual(GROUP.filter((g) => expected.includes(g)))
  })
})
