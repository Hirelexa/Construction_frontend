import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import {
  Button,
  Card,
  FileDrop,
  FormField,
  Input,
  Modal,
  Segmented,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { authedFetch } from '@shared/auth/authedFetch'
import type { Signature } from '@shared/branding/signature'
import { useObjectUrl } from '@shared/utils/filePreview'
import SignaturePad from './SignaturePad'

const PATH = '/organization/signature'
const MAX_BYTES = 1024 * 1024
const UPLOAD_TIMEOUT_MS = 60_000
type Way = 'upload' | 'draw'
const WAYS: { id: Way; label: string }[] = [
  { id: 'upload', label: 'Upload a photo' },
  { id: 'draw', label: 'Draw it' },
]

function problemWith(file: File): string | undefined {
  if (file.type !== 'image/png' && file.type !== 'image/jpeg') {
    return 'This file is not a PNG or JPEG image. Choose a .png or .jpg file.'
  }
  return file.size > MAX_BYTES
    ? 'This file is larger than 1 MB. Choose a smaller image.'
    : undefined
}

/** The signature printed on demand letters, invoices and payslips. Only for people who can manage roles. */
export default function SignatureCard() {
  const toast = useToast()
  const [rev, setRev] = useState(0)
  const found = useAsync(`organization-signature:${rev}`, () => authedFetch<Signature | null>(PATH))
  const saved = found.data ?? null
  const [draft, setDraft] = useState<{ name?: string; title?: string }>({})
  const [file, setFile] = useState<File | null>(null)
  const [way, setWay] = useState<Way>('upload')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const chosenUrl = useObjectUrl(file)

  const name = draft.name ?? saved?.name ?? ''
  const title = draft.title ?? saved?.title ?? ''
  const changed =
    file !== null || name.trim() !== (saved?.name ?? '') || title.trim() !== (saved?.title ?? '')
  const ready = name.trim() !== '' && (saved !== null || file !== null) && changed

  const choose = (files: File[]) => {
    const next = files[0]
    const problem = next && problemWith(next)
    setError(problem)
    setFile(next && !problem ? next : null)
  }

  const run = async (work: () => Promise<void>, done: string) => {
    setBusy(true)
    setError(undefined)
    try {
      await work()
      setDraft({})
      setFile(null)
      setRev((r) => r + 1)
      toast(done)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setConfirming(false)
      setBusy(false)
    }
  }
  const save = () =>
    run(() => {
      const body = new FormData()
      body.append('name', name.trim())
      body.append('title', title.trim())
      if (file) body.append('file', file)
      return authedFetch<void>(PATH, { method: 'PUT', body, timeoutMs: UPLOAD_TIMEOUT_MS })
    }, 'Signature saved')
  const remove = () => run(() => authedFetch<void>(PATH, { method: 'DELETE' }), 'Signature removed')

  return (
    <Card className="flex flex-col gap-4" aria-label="Authorized signature">
      <div>
        <h2 className="text-subheading">Authorized signature</h2>
        <p className="mt-1 text-caption text-foreground-muted">
          Printed above “Authorized Signatory” on demand letters, invoices and payslips. Draw it
          here, or sign on plain white paper and upload a clear, closely cropped photo (PNG or JPEG,
          up to 1 MB).
        </p>
      </div>
      <div className="flex h-[96px] w-full max-w-[360px] items-center justify-center rounded-card border border-dashed border-line-input bg-white p-3">
        {chosenUrl || saved ? (
          <img
            src={chosenUrl ?? saved?.data_url}
            alt={chosenUrl ? 'Chosen signature' : `Signature of ${saved?.name}`}
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <span className="text-body text-foreground-muted">
            {found.error
              ? errorMessage(found.error)
              : found.loading
                ? 'Loading signature…'
                : 'No signature yet'}
          </span>
        )}
      </div>
      <div className="grid max-w-[560px] gap-3 sm:grid-cols-2">
        <FormField label="Signatory name" required>
          <Input
            value={name}
            maxLength={120}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </FormField>
        <FormField label="Designation">
          <Input
            value={title}
            maxLength={120}
            placeholder="Director"
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </FormField>
      </div>
      <div className="flex flex-col items-start gap-3">
        <Segmented
          label="How to add the signature"
          options={WAYS}
          value={way}
          onChange={(next) => {
            setWay(next)
            choose([])
          }}
        />
        {way === 'draw' ? (
          <SignaturePad key={rev} onChange={setFile} />
        ) : (
          <FileDrop
            multiple={false}
            accept="image/png,image/jpeg"
            label={saved ? 'Choose a new signature image' : 'Choose a signature image'}
            hint="Click here or drop an image"
            onFiles={choose}
            className="max-w-[360px]"
          />
        )}
      </div>
      {file && (
        <p className="text-body text-foreground-body">
          {way === 'draw' ? 'Drawn' : `Selected: ${file.name}`}. Press Save signature to keep it.
        </p>
      )}
      {error && (
        <p role="alert" className="text-body text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={!ready || busy} onClick={() => void save()}>
          {busy ? 'Saving…' : 'Save signature'}
        </Button>
        {saved && (
          <Button disabled={busy} onClick={() => setConfirming(true)}>
            <Trash2 size={13} className="mr-2" /> Remove signature
          </Button>
        )}
      </div>
      <Modal
        closeOnBackdrop={false}
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Remove the signature?"
        subtitle="New demand letters, invoices and payslips will have an empty space to sign by hand."
        footer={
          <>
            <Button onClick={() => setConfirming(false)}>Cancel</Button>
            <Button variant="primary" disabled={busy} onClick={() => void remove()}>
              Remove signature
            </Button>
          </>
        }
      >
        <p className="text-body">You can add a signature again at any time.</p>
      </Modal>
    </Card>
  )
}
