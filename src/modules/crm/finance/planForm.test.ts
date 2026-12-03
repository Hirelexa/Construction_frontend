import { describe, expect, it } from 'vitest'
import { fromPlan, newPlan, planBody, planProblems, totalPercent, type Row } from './planForm'

const row = (name: string, percent: string, trigger: Row['trigger'] = 'on_stage'): Row => ({
  name,
  percent,
  trigger,
  dueInDays: '7',
  expectedOn: '',
})

/** The handwritten flow: booking 10%, AOS 10% within 15 days, then Schedule D (80%). */
const fern = () => ({
  name: 'Fern construction linked',
  isDefault: true,
  isActive: true,
  towerId: 't-a',
  rows: [
    row('Booking amount', '10', 'on_booking'),
    { ...row('Agreement of Sale', '10', 'on_booking'), dueInDays: '15' },
    { ...row('On completion of footings of the tower', '15'), expectedOn: '2026-05-01' },
    row('On completion of B2 slab of the tower', '10'),
    row('On completion of 30 flat slabs', '10'),
    row('On completion of 60 flat slabs', '10'),
    row('On completion of 90 flat slabs', '10'),
    row('On completion of 120 flat slabs', '10'),
    row('On completion of flooring of the flat', '5'),
    row('On completion of painting of the flat', '5'),
    { ...row('Before registration', '5', 'on_registration') },
  ],
})

describe('payment plan rules', () => {
  it('accepts the Fern plan, which adds up to exactly 100%', () => {
    expect(totalPercent(fern().rows)).toBe(100)
    expect(planProblems(fern())).toEqual([])
  })

  it('adds shares in hundredths, so a third each still makes 100', () => {
    expect(totalPercent([row('A', '33.33'), row('B', '33.33'), row('C', '33.34')])).toBe(100)
  })

  it('names what is wrong', () => {
    const blank = newPlan()
    expect(planProblems(blank)).toEqual(
      expect.arrayContaining([
        'Name the plan.',
        'Name instalment 1.',
        'Instalment 1: enter a percentage above 0 and up to 100.',
        'The instalments add up to 0%, not 100%.',
      ]),
    )
    const twice = { ...fern(), rows: [row('Same', '50'), row('same ', '50')] }
    expect(planProblems(twice)).toContain('Each instalment needs its own name.')
    const late = { ...fern(), rows: [{ ...row('Only', '100'), dueInDays: '400' }] }
    expect(planProblems(late)).toContain('Instalment 1: due within 0 to 365 days.')
  })

  it('becomes the request the server takes, and reads a saved plan back', () => {
    const body = planBody(fern()) as { milestones: Record<string, unknown>[] }
    expect(body).toMatchObject({
      name: 'Fern construction linked',
      is_default: true,
      tower_id: 't-a',
    })
    expect(body.milestones[2]).toMatchObject({ trigger: 'on_stage', expected_on: '2026-05-01' })
    expect(body.milestones[1]).toEqual({
      name: 'Agreement of Sale',
      percent: '10.00',
      trigger: 'on_booking',
      due_in_days: 15,
      expected_on: null,
    })
    const back = fromPlan({
      id: 'p1',
      name: 'Saved',
      isDefault: false,
      isActive: false,
      towerId: null,
      milestones: [
        {
          id: 'm1',
          seq: 1,
          name: 'All',
          percent: 100,
          trigger: 'on_date',
          dueInDays: 3,
          expectedOn: null,
          completedOn: null,
        },
      ],
    })
    expect(back.rows).toEqual([
      { name: 'All', percent: '100', trigger: 'on_date', dueInDays: '3', expectedOn: '' },
    ])
    expect(back.towerId).toBe('')
    expect(back.isActive).toBe(false)
  })
})
