import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { ApiError, errorMessage } from '../../shared/api/client'
import { endSession, startSession } from '../../shared/auth/session'
import { bodyOf, mockApi } from '../../test/mockApi'
import { formatMobile, idNumberError, joinMobile, mobileError, splitMobile } from './mobile'

describe('worker mobile and ID rules', () => {
  it('splits, joins and formats a mobile with its country code', () => {
    expect(splitMobile('+919876543210')).toEqual({ code: '91', number: '9876543210' })
    expect(splitMobile('+9715012345678')).toEqual({ code: '971', number: '5012345678' })
    expect(splitMobile('+14155550100')).toEqual({ code: '1', number: '4155550100' })
    expect(splitMobile('9876543210')).toEqual({ code: '91', number: '9876543210' })
    expect(splitMobile(null)).toEqual({ code: '91', number: '' })
    expect(splitMobile('+99912345')).toEqual({ code: '91', number: '99912345' })
    expect(joinMobile({ code: '971', number: '5012345678' })).toBe('+9715012345678')
    expect(joinMobile({ code: '91', number: '' })).toBeNull()
    expect(formatMobile('+919876543210')).toBe('+91 98765 43210')
    expect(formatMobile(null)).toBe('—')
    expect(formatMobile('+99912345')).toBe('+99912345')
  })

  it('wants exactly 10 mobile digits and 12 Aadhaar digits', () => {
    expect(mobileError({ code: '91', number: '' })).toBeUndefined()
    expect(mobileError({ code: '91', number: '98765' })).toBe('Enter all 10 digits.')
    expect(mobileError({ code: '91', number: '9876543210' })).toBeUndefined()
    expect(idNumberError('aadhaar', '12345678901')).toMatch(/12 digits/)
    expect(idNumberError('aadhaar', '123456789012')).toBeUndefined()
    expect(idNumberError('aadhaar', '')).toBeUndefined()
    expect(idNumberError('passport', 'N12')).toBeUndefined()
  })

  it('says why the server refused a request', () => {
    const refused = (details: Record<string, unknown>[]) =>
      new ApiError(422, 'validation_error', 'Request validation failed.', undefined, [], details)
    expect(
      errorMessage(
        refused([{ field: 'body', message: 'Value error, Enter a 10 digit mobile number.' }]),
      ),
    ).toBe('Enter a 10 digit mobile number.')
    expect(errorMessage(refused([{ field: 'body.full_name', message: 'Field required' }]))).toBe(
      'full name: Field required',
    )
    expect(errorMessage(refused([]))).toBe('Request validation failed.')
    expect(errorMessage(new Error('x'))).toBe('Something went wrong. Try again.')
  })
})

describe('the contractor registers a worker mobile', () => {
  afterEach(() => endSession())

  it('sends +91 and the 10 digits, and blocks a short number', async () => {
    startSession(
      {
        id: 'u1',
        name: 'Test User',
        email: 'test@acme.test',
        organization: 'Acme Builders',
        roleLabel: 'Member',
        projects: 'All projects',
        permissions: [],
        modules: ['hrms'],
        modulePermissions: { crm: [], hrms: ['hrms:worker_submit', 'hrms:invoice_submit'] },
      },
      'tok',
      600,
    )
    const worker = {
      id: 'w1',
      worker_code: 'W-000001',
      contractor_id: 'c1',
      full_name: 'Arjun',
      mobile: '+9715012345678',
      trade_id: 't1',
      trade_name: 'Mason',
      skill_level: 'skilled',
      experience_years: null,
      status: 'pending_verification',
      created_at: '2026-12-10T08:00:00Z',
    }
    const page = <T,>(items: T[]) => ({ items, total: items.length, limit: 100, offset: 0 })
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: page([]) },
      '/hrms/contractor/profile': {
        body: [
          {
            id: 'c1',
            name: 'Apex',
            trade: 'Masonry',
            contact_person: null,
            phone: null,
            status: 'active',
          },
        ],
      },
      '/hrms/contractor/trades': {
        body: [{ id: 't1', code: 'MASON', name: 'Mason', skill_category: null }],
      },
      '/hrms/contractor/workers?contractor_id=c1&limit=20&offset=0': { body: page([worker]) },
      '/hrms/contractor/workers': { status: 201, body: worker },
    })
    window.history.pushState({}, '', '/hrms/contractor/workers')
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    )

    expect(await screen.findByText('+971 50123 45678')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Trade'), { target: { value: 't1' } })
    fireEvent.change(screen.getByLabelText('Worker name'), { target: { value: 'Arjun' } })
    expect(screen.getByText('+91')).toBeInTheDocument()
    const number = screen.getByLabelText('Worker mobile')
    fireEvent.change(number, { target: { value: '98-7654' } })
    expect(number).toHaveValue('987654')
    expect(screen.getByText('Enter all 10 digits.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Register worker' })).toBeDisabled()
    fireEvent.change(number, { target: { value: '9876543210999' } })
    expect(number).toHaveValue('9876543210')
    fireEvent.click(screen.getByRole('button', { name: 'Register worker' }))

    await waitFor(() => expect(calls.filter((c) => c.init.method === 'POST')).toHaveLength(1))
    expect(bodyOf(calls.filter((c) => c.init.method === 'POST')[0])).toMatchObject({
      mobile: '+919876543210',
    })
  })
})
