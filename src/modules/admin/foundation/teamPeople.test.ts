import { describe, expect, it } from 'vitest'
import { assignableEmployees } from './teamPeople'

const employee = (id: string, code: string, department: string | null) => ({
  id,
  employee_code: code,
  full_name: code,
  department_name: department,
})
const employees = [
  employee('e1', 'EMP-0001', 'Legal'),
  employee('e2', 'EMP-0002', 'Finance'),
  employee('e3', 'EMP-0003', null),
]
const roles = [
  { id: 'r-legal', department: 'Legal' },
  { id: 'r-none', department: null },
]
const ids = (rows: readonly { id: string }[]) => rows.map((r) => r.id)

describe('assignableEmployees', () => {
  it('leaves out people who already hold an active role on the project', () => {
    const members = [{ id: 'm1', employee_id: 'e1', status: 'active' }]
    expect(ids(assignableEmployees(employees, members, roles, 'r-none', undefined))).toEqual([
      'e2',
      'e3',
    ])
  })

  it('offers someone whose role has ended', () => {
    const members = [{ id: 'm1', employee_id: 'e1', status: 'inactive' }]
    expect(ids(assignableEmployees(employees, members, roles, 'r-none', undefined))).toContain('e1')
  })

  it('keeps the person being edited', () => {
    const members = [{ id: 'm1', employee_id: 'e1', status: 'active' }]
    expect(ids(assignableEmployees(employees, members, roles, 'r-none', 'm1'))).toContain('e1')
  })

  it('puts the role’s own department first, then unknown, then other departments', () => {
    expect(ids(assignableEmployees(employees, [], roles, 'r-legal', undefined))).toEqual([
      'e1',
      'e3',
      'e2',
    ])
  })

  it('lists by employee code while no role is chosen', () => {
    expect(ids(assignableEmployees([...employees].reverse(), [], roles, '', undefined))).toEqual([
      'e1',
      'e2',
      'e3',
    ])
  })
})
