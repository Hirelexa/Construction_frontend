import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ApiError } from '@shared/api/client'
import Rc432Boundary from './Rc432Boundary'
import { approvalRequired, routeMissing } from './rc432Model'

const denied = (status: number, message: string) =>
  ({
    status: 'denied',
    data: undefined,
    error: new ApiError(status, 'x', message),
    reload: () => undefined,
  }) as never

describe('proposed RC4.3.2 operations', () => {
  it('recognises a route the server does not have, and not a real refusal or a missing record', () => {
    expect(routeMissing(denied(404, 'Not Found'))).toBe(true)
    expect(routeMissing(denied(404, 'Budget not found.'))).toBe(false)
    expect(routeMissing(denied(403, 'You do not have permission to do this.'))).toBe(false)
  })
  it('says the part is waiting for the server instead of showing an empty or forbidden state', () => {
    render(
      <Rc432Boundary
        query={denied(404, 'Not Found')}
        what="Approval policies"
        operations={['rc432ListApprovalPolicies']}
      >
        {() => <p>rows</p>}
      </Rc432Boundary>,
    )
    expect(screen.getByText('Approval policies is waiting for the server')).toBeInTheDocument()
    expect(screen.queryByText('rows')).toBeNull()
  })
  it('recognises the answer that sends an organization-wide access change to a request', () => {
    expect(approvalRequired(new ApiError(409, 'approval_required', 'needs a second person'))).toBe(
      true,
    )
    expect(approvalRequired(new ApiError(409, 'duplicate', 'exists'))).toBe(false)
    expect(approvalRequired(new Error('x'))).toBe(false)
  })
})
