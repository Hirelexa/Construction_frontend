import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { bodyOf, mockApi } from '../../../test/mockApi'
import MilestonesModule from './MilestonesModule'

const P = '/projects/pid'

const structure = {
  towers: [{ id: 'tw-a', name: 'A', floors: 18, sort_order: 1 }],
  unit_types: [],
  parking_areas: [],
}

const template = (over: Record<string, unknown> = {}) => ({
  id: 'tpl-1',
  project_id: 'pid',
  name: '18-Slab Standard',
  description: 'Standard schedule',
  total_slabs: 18,
  is_default: true,
  items: [
    {
      id: 'ti-1',
      seq: 1,
      code: 'M03',
      name: 'Excavation & Foundation',
      trigger_type: 'tower_construction',
      default_percent: '10.00',
      due_in_days: 30,
      requires_evidence: true,
      slab_number: null,
    },
  ],
  created_at: '2026-12-10T05:00:00Z',
  updated_at: '2026-12-10T05:00:00Z',
  ...over,
})

const towerReport = (approvalStatus = 'pending') => ({
  progress: {
    total: 1,
    completed: approvalStatus === 'approved' ? 1 : 0,
    in_progress: 0,
    yet_to_start: approvalStatus === 'approved' ? 0 : 1,
    percent: approvalStatus === 'approved' ? 100 : 0,
    last_completed: null,
    in_progress_name: null,
    up_next: 'Excavation & Foundation',
  },
  items: [
    {
      id: 'ms-1',
      tower_id: 'tw-a',
      seq: 1,
      code: 'M03',
      name: 'Excavation & Foundation',
      trigger_type: 'tower_construction',
      status: approvalStatus === 'approved' ? 'completed' : 'yet_to_start',
      completed_at: null,
      baseline_date: '2026-12-30',
      revised_forecast_date: '2027-01-05',
      actual_approved_date: approvalStatus === 'approved' ? '2027-01-04' : null,
      approval_status: approvalStatus,
      submitted_at: null,
      verified_at: null,
      rejection_reason: null,
      evidence_doc_ids: ['photo-1.jpg'],
      locked: false,
      opens_after: null,
    },
  ],
})

const unitMilestones = [
  {
    id: 'um-1',
    tower_id: 'tw-a',
    unit_id: 'u-101',
    unit_number: 'A-101',
    seq: 1,
    code: 'M09',
    name: 'Internal Flooring',
    trigger_type: 'unit_construction',
    status: 'yet_to_start',
    baseline_date: '2027-02-15',
    revised_forecast_date: null,
    actual_approved_date: null,
    submitted_at: null,
    verified_at: null,
    rejection_reason: null,
    evidence_doc_ids: [],
  },
]

const approvalsQueue = [
  {
    scope: 'tower',
    id: 'ms-1',
    tower_id: 'tw-a',
    tower_name: 'A',
    unit_id: null,
    unit_number: null,
    code: 'M03',
    name: 'Excavation & Foundation',
    trigger_type: 'tower_construction',
    approval_status: 'submitted',
    baseline_date: '2026-12-30',
    revised_forecast_date: '2027-01-05',
    actual_approved_date: null,
    submitted_at: '2026-12-20T10:00:00Z',
    rejection_reason: null,
    evidence_doc_ids: ['photo-1.jpg'],
  },
  {
    scope: 'unit',
    id: 'um-1',
    tower_id: 'tw-a',
    tower_name: 'A',
    unit_id: 'u-101',
    unit_number: 'A-101',
    code: 'M09',
    name: 'Internal Flooring',
    trigger_type: 'unit_construction',
    approval_status: 'submitted',
    baseline_date: '2027-02-15',
    revised_forecast_date: null,
    actual_approved_date: null,
    submitted_at: '2026-12-20T10:00:00Z',
    rejection_reason: null,
    evidence_doc_ids: ['flooring-photo.jpg'],
  },
]

const approvalsQueueAll = [
  ...approvalsQueue,
  {
    scope: 'tower',
    id: 'ms-approved',
    tower_id: 'tw-a',
    tower_name: 'A',
    unit_id: null,
    unit_number: null,
    code: 'M12',
    name: 'Final handover',
    trigger_type: 'registration_handover',
    approval_status: 'approved',
    baseline_date: '2027-02-18',
    revised_forecast_date: '2027-02-18',
    actual_approved_date: '2027-02-18',
    submitted_at: '2027-02-18T10:00:00Z',
    rejection_reason: null,
    evidence_doc_ids: [],
  },
]

function renderMilestones() {
  return render(
    <AppProviders>
      <MilestonesModule projectId="pid" projectName="Cedar" />
    </AppProviders>,
  )
}

beforeEach(() => {
  resetProject()
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['inventory:view', 'inventory:manage'],
    },
    'tok-1',
    900,
  )
})

describe('MilestonesModule (S19, S20)', () => {
  it('seeds a 12-stage schedule, applies it to a tower, submits and approves in queue', async () => {
    let seeded = false
    let currentStatus = 'pending'
    const { calls } = mockApi({
      [`${P}/structure`]: { body: structure },
      [`${P}/milestone-templates`]: () => ({
        body: seeded ? [template()] : [],
      }),
      [`${P}/milestone-templates/seed-default`]: (init) => {
        if (init.method === 'POST') seeded = true
        return { status: 201, body: template({ total_slabs: 22 }) }
      },
      [`${P}/milestone-templates/tpl-1/add-missing`]: {
        body: {
          tower_id: 'tw-a',
          tower_milestones_created: 1,
          unit_milestones_created: 1,
          report: towerReport(),
        },
      },
      [`${P}/milestone-templates/tpl-1/apply`]: {
        body: {
          tower_id: 'tw-a',
          tower_milestones_created: 1,
          unit_milestones_created: 1,
          report: towerReport(),
        },
      },
      [`${P}/milestones?tower_id=tw-a`]: { body: towerReport(currentStatus) },
      [`${P}/unit-milestones`]: { body: unitMilestones },
      [`${P}/unit-milestones?tower_id=tw-a`]: { body: unitMilestones },
      [`${P}/milestones/approvals?approval_status=submitted`]: () => ({
        body: approvalsQueue,
      }),
      [`${P}/milestones/approvals?approval_status=all`]: () => ({
        body: approvalsQueueAll,
      }),
      [`${P}/milestones/ms-1/approve`]: () => {
        currentStatus = 'approved'
        return { body: towerReport('approved') }
      },
      [`${P}/unit-milestones/um-1/approve`]: { body: unitMilestones[0] },
    })

    // Replace body functions for static GET routes cleanly
    renderMilestones()

    expect(await screen.findByText('Construction Milestones & Approvals')).toBeInTheDocument()

    fireEvent.click(await screen.findByRole('button', { name: /Seed 12-stage schedule/i }))
    const seedDialog = await screen.findByRole('dialog')
    fireEvent.change(within(seedDialog).getByLabelText(/Total slabs/i), { target: { value: '22' } })
    fireEvent.click(within(seedDialog).getByRole('button', { name: 'Seed schedule' }))

    await waitFor(() => {
      const hit = calls.find((c) => c.url.endsWith(`${P}/milestone-templates/seed-default`))
      expect(hit).toBeTruthy()
      expect(bodyOf(hit!)).toMatchObject({ total_slabs: 22 })
    })

    fireEvent.click(await screen.findByRole('button', { name: /Apply to tower/i }))
    const applyDialog = await screen.findByRole('dialog')
    expect(within(applyDialog).getByText(/Add only the missing stages/i)).toBeInTheDocument()
    fireEvent.click(within(applyDialog).getByRole('button', { name: 'Apply schedule' }))

    await waitFor(() => {
      const hit = calls.find((c) => c.url.endsWith(`${P}/milestone-templates/tpl-1/add-missing`))
      expect(hit).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('tab', { name: /Unit milestones/i }))
    expect(await screen.findByText('A-101')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: /Approvals queue/i }))
    expect(await screen.findByText('Excavation & Foundation')).toBeInTheDocument()

    fireEvent.click(screen.getAllByRole('button', { name: /^Approve$/i })[0])
    const approveDialog = await screen.findByRole('dialog')
    fireEvent.click(within(approveDialog).getByRole('button', { name: 'Confirm approval' }))

    await waitFor(() => {
      expect(calls.some((c) => c.url.endsWith(`${P}/milestones/ms-1/approve`))).toBe(true)
    })

    fireEvent.click(screen.getAllByRole('button', { name: /^Approve$/i })[1])
    const unitApproveDialog = await screen.findByRole('dialog')
    fireEvent.click(within(unitApproveDialog).getByRole('button', { name: 'Confirm approval' }))

    await waitFor(() => {
      expect(calls.some((c) => c.url.endsWith(`${P}/unit-milestones/um-1/approve`))).toBe(true)
    })

    const filters = within(screen.getByRole('group', { name: 'Approval status filter' }))
    expect(filters.getAllByRole('button')[0]).toHaveTextContent('All')
    fireEvent.click(filters.getByRole('button', { name: 'All' }))
    expect(await screen.findByText('Final handover')).toBeInTheDocument()
    expect(calls.some((c) => c.url.endsWith(`${P}/milestones/approvals?approval_status=all`))).toBe(
      true,
    )
  })
})
