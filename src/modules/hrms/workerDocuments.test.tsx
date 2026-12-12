import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AppProviders from '../../app/AppProviders'
import { bodyOf, mockApi, type Call } from '../../test/mockApi'
import WorkerDocumentsDialog from './WorkerDocumentsDialog'

const doc = (overrides: Record<string, unknown> = {}) => ({
  id: 'd1',
  worker_id: 'w1',
  document_type: 'Identity proof',
  document_number: '1234',
  issue_date: null,
  expiry_date: null,
  file_key: null,
  verification_status: 'pending',
  verified_at: null,
  expired: false,
  ...overrides,
})

const posts = (calls: Call[], suffix: string) =>
  calls.filter((c) => c.url.endsWith(suffix) && c.init.method === 'POST')

function open(props: { canAdd?: boolean; canVerify?: boolean } = {}) {
  const onChanged = vi.fn()
  render(
    <AppProviders>
      <WorkerDocumentsDialog
        worker={{ id: 'w1', full_name: 'Ravi Kumar', worker_code: 'W-000001' }}
        canAdd={props.canAdd ?? true}
        canVerify={props.canVerify ?? true}
        onClose={() => undefined}
        onChanged={onChanged}
      />
    </AppProviders>,
  )
  return onChanged
}

describe('worker documents dialog', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('adds a document of a listed type with its scanned copy', async () => {
    let added = false
    const { calls } = mockApi({
      '/hrms/workforce/workers/w1/documents': (init) =>
        init.method === 'POST'
          ? ((added = true),
            { status: 201, body: doc({ id: 'd2', document_type: 'Medical fitness' }) })
          : {
              body: added
                ? [doc({ id: 'd2', document_type: 'Medical fitness', file_key: 'k' })]
                : [],
            },
      '/hrms/workforce/workers/w1/documents/d2/file': { body: doc({ id: 'd2', file_key: 'k' }) },
    })
    const onChanged = open()

    expect(await screen.findByText('No documents yet.')).toBeInTheDocument()
    const type = screen.getByLabelText('Document type')
    expect(
      within(type)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual([
      'Identity proof',
      'Address proof',
      'Safety induction',
      'Medical fitness',
      'Skill certificate',
      'Insurance',
      'Labour licence',
    ])
    fireEvent.change(type, { target: { value: 'Medical fitness' } })
    fireEvent.change(screen.getByLabelText('Document number'), { target: { value: 'MF-9' } })

    const input = screen.getByLabelText('Document file')
    const huge = new File(['x'], 'huge.pdf', { type: 'application/pdf' })
    Object.defineProperty(huge, 'size', { value: 11 * 1024 * 1024 })
    fireEvent.change(input, { target: { files: [huge] } })
    expect(screen.getByText('The file is larger than 10 MB.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add document' })).toBeDisabled()
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })] },
    })
    expect(screen.getByText('Attach a PDF, PNG or JPEG file.')).toBeInTheDocument()

    const scan = new File(['%PDF'], 'medical.pdf', { type: 'application/pdf' })
    fireEvent.change(input, { target: { files: [scan] } })
    expect(screen.getByText(/medical\.pdf/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add document' }))

    await waitFor(() => expect(posts(calls, '/documents/d2/file')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/workers/w1/documents')[0])).toEqual({
      document_type: 'Medical fitness',
      document_number: 'MF-9',
      expiry_date: null,
    })
    expect(posts(calls, '/documents/d2/file')[0].init.body).toBeInstanceOf(FormData)
    expect(await screen.findByText('Medical fitness')).toBeInTheDocument()
    expect(screen.getByText(/file attached/)).toBeInTheDocument()
    expect(onChanged).toHaveBeenCalled()
  })

  it('lets HR verify or reject a pending document', async () => {
    let status = 'pending'
    const { calls } = mockApi({
      '/hrms/workforce/workers/w1/documents': () => ({
        body: [doc({ verification_status: status, expiry_date: '2020-01-01', expired: true })],
      }),
      '/hrms/workforce/workers/w1/documents/d1/decision': (init) => {
        status = (bodyOf({ url: '', init }) as { approve: boolean }).approve
          ? 'verified'
          : 'rejected'
        return { body: doc({ verification_status: status }) }
      },
    })
    open()
    expect(await screen.findByText(/Expired/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
    await waitFor(() => expect(posts(calls, '/documents/d1/decision')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/documents/d1/decision')[0])).toEqual({ approve: false })
    expect(await screen.findByText('rejected')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Verify' })).not.toBeInTheDocument()
  })

  it('lets HR delete a rejected document after confirming', async () => {
    let gone = false
    const { calls } = mockApi({
      '/hrms/workforce/workers/w1/documents/d1': () => ((gone = true), { status: 204 }),
      '/hrms/workforce/workers/w1/documents': () => ({
        body: gone
          ? [doc({ id: 'd2', document_type: 'Address proof', verification_status: 'verified' })]
          : [
              doc({ verification_status: 'rejected', file_key: 'k' }),
              doc({ id: 'd2', document_type: 'Address proof', verification_status: 'verified' }),
            ],
      }),
    })
    open()
    // Only the rejected document can be deleted.
    expect(await screen.findAllByRole('button', { name: 'Delete' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText('Delete this rejected document and its file?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(calls.some((c) => c.init.method === 'DELETE')).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }))
    await waitFor(() => expect(screen.queryByText('rejected')).not.toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(calls.filter((c) => c.init.method === 'DELETE').map((c) => c.url)).toEqual([
      expect.stringMatching(/\/workers\/w1\/documents\/d1$/),
    ])
  })

  it('does not offer delete to someone who cannot verify', async () => {
    mockApi({
      '/hrms/workforce/workers/w1/documents': {
        body: [doc({ verification_status: 'rejected' })],
      },
    })
    open({ canVerify: false })
    expect(await screen.findByText('rejected')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  })

  it('shows read-only documents to someone who cannot add or verify', async () => {
    mockApi({ '/hrms/workforce/workers/w1/documents': { body: [doc()] } })
    open({ canAdd: false, canVerify: false })
    expect(await screen.findByText('Identity proof')).toBeInTheDocument()
    expect(screen.queryByText('Add a document')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Verify' })).not.toBeInTheDocument()
  })
})
