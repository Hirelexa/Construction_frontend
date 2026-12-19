import { useState } from 'react'
import { ImageIcon, Trash2 } from 'lucide-react'
import {
  Button,
  Card,
  FileDrop,
  FormField,
  Input,
  Modal,
  PageHeader,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { authedFetch } from '@shared/auth/authedFetch'
import { setLogoVersion, setOrganizationName, useSession } from '@shared/auth/session'
import { useCan } from '@shared/auth/useCan'
import { useOrganizationLogo } from '@shared/branding/useOrganizationLogo'
import { PRODUCT_NAME } from '@shared/layout/BrandMark'
import SignatureCard from './SignatureCard'

const ACCEPT = 'image/png,image/jpeg'
const MAX_BYTES = 2 * 1024 * 1024
/** Uploads are slower than ordinary requests; the server allows up to 2 MB. */
const UPLOAD_TIMEOUT_MS = 60_000

/** The checks the browser can make before sending anything; the server checks again, including size in pixels. */
function problemWith(file: File): string | null {
  if (file.type !== 'image/png' && file.type !== 'image/jpeg') {
    return 'This file is not a PNG or JPEG image. Choose a .png or .jpg file.'
  }
  if (file.size > MAX_BYTES) return 'This file is larger than 2 MB. Choose a smaller image.'
  return null
}

const sizeLabel = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.ceil(bytes / 1024)} KB`

/** The company logo: shown in the header of every screen for everyone in the organization. */
export default function CompanyPage() {
  const session = useSession()
  const organization = session?.organization ?? ''
  const hasLogo = (session?.logoVersion ?? null) !== null
  const canManage = useCan('roles:manage')
  // The signature is the Administrator role's alone, as the server checks.
  const isAdministrator = session?.isSystemRole === true
  const { url, loading } = useOrganizationLogo()
  const toast = useToast()
  const [file, setFile] = useState<File | null>(null)
  const [problem, setProblem] = useState<string>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null)
  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const [nameBusy, setNameBusy] = useState(false)
  const [nameError, setNameError] = useState<string>()

  const orgName = nameDraft ?? organization
  const trimmedName = orgName.trim()
  const nameChanged = trimmedName.length > 0 && trimmedName !== organization

  const saveName = async () => {
    if (!nameChanged) return
    setNameBusy(true)
    setNameError(undefined)
    try {
      const updated = await authedFetch<{ name: string }>('/organization', {
        method: 'PATCH',
        body: { name: trimmedName },
      })
      setOrganizationName(updated.name)
      setNameDraft(null)
      toast('Organization name updated')
    } catch (e) {
      setNameError(errorMessage(e))
    } finally {
      setNameBusy(false)
    }
  }

  const choose = (files: File[]) => {
    const next = files[0]
    setError(undefined)
    const found = next ? problemWith(next) : null
    setProblem(found ?? undefined)
    setFile(next && !found ? next : null)
  }

  const upload = async () => {
    if (!file) return
    setBusy(true)
    setError(undefined)
    try {
      const body = new FormData()
      body.append('file', file)
      const saved = await authedFetch<{ logo_version: number }>('/organization/logo', {
        method: 'PUT',
        body,
        timeoutMs: UPLOAD_TIMEOUT_MS,
      })
      setLogoVersion(saved.logo_version)
      setFile(null)
      toast(hasLogo ? 'Logo replaced' : 'Logo uploaded')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    setError(undefined)
    try {
      await authedFetch<void>('/organization/logo', { method: 'DELETE' })
      setLogoVersion(null)
      setFile(null)
      setConfirming(false)
      toast('Logo removed')
    } catch (e) {
      setConfirming(false)
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const showImage = url !== null && brokenUrl !== url

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Organization"
        subtitle="Your organization details and logo. Everyone in it sees the logo at the top left of every screen."
      />

      <Card className="flex flex-col gap-5">
        <div className="max-w-[360px] space-y-2">
          <h2 className="text-subheading">Organization name</h2>
          {canManage ? (
            <>
              <FormField label="Display name" error={nameError}>
                <Input
                  aria-label="Organization name"
                  value={orgName}
                  maxLength={200}
                  onChange={(e) => {
                    setNameDraft(e.target.value)
                    setNameError(undefined)
                  }}
                />
              </FormField>
              <Button
                variant="primary"
                disabled={!nameChanged || nameBusy}
                onClick={() => void saveName()}
              >
                {nameBusy ? 'Saving…' : 'Save name'}
              </Button>
            </>
          ) : (
            <p className="text-body font-medium text-foreground-ink">{organization || '—'}</p>
          )}
        </div>

        <div>
          <h2 className="text-subheading">Logo</h2>
          <div
            className="mt-3 flex h-[96px] w-full max-w-[360px] items-center justify-center rounded-card border border-dashed border-line-input bg-canvas p-3"
            aria-busy={loading}
          >
            {showImage ? (
              <img
                src={url}
                alt={`${organization} logo`}
                onError={() => setBrokenUrl(url)}
                className="max-h-full max-w-full object-contain"
              />
            ) : loading ? (
              <span role="status" className="text-body text-foreground-muted">
                Loading logo…
              </span>
            ) : (
              <span className="flex items-center gap-2 text-body text-foreground-muted">
                <ImageIcon size={16} aria-hidden="true" />
                {hasLogo ? 'The logo could not be loaded' : 'No logo yet'}
              </span>
            )}
          </div>
        </div>

        {canManage ? (
          <div className="flex flex-col gap-3">
            <p className="text-caption text-foreground-muted">
              PNG or JPEG, up to 2 MB, at least 16 and at most 4000 pixels on a side; wide logos
              work best.
            </p>
            <FileDrop
              multiple={false}
              accept={ACCEPT}
              label={hasLogo ? 'Choose a new logo file' : 'Choose a logo file'}
              hint="Click here or drop an image"
              onFiles={choose}
              className="max-w-[360px]"
            />
            {file && (
              <p className="text-body text-foreground-body">
                Selected: {file.name} ({sizeLabel(file.size)})
              </p>
            )}
            {problem && (
              <p role="alert" className="text-body text-danger">
                {problem}
              </p>
            )}
            {error && (
              <p role="alert" className="text-body text-danger">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" disabled={!file || busy} onClick={() => void upload()}>
                {hasLogo ? 'Replace logo' : 'Upload logo'}
              </Button>
              {hasLogo && (
                <Button disabled={busy} onClick={() => setConfirming(true)}>
                  <Trash2 size={13} className="mr-2" /> Remove logo
                </Button>
              )}
            </div>
          </div>
        ) : (
          <p className="text-body text-foreground-muted">
            Only people who can manage roles can change the logo.
          </p>
        )}
      </Card>

      {isAdministrator && <SignatureCard />}

      <Modal
        closeOnBackdrop={false}
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Remove the logo?"
        subtitle={`The header goes back to showing ${PRODUCT_NAME} until a new logo is uploaded.`}
        footer={
          <>
            <Button onClick={() => setConfirming(false)}>Cancel</Button>
            <Button variant="primary" disabled={busy} onClick={() => void remove()}>
              Remove logo
            </Button>
          </>
        }
      >
        <p className="text-body">
          Invoices will go back to using the default logo as well. You can upload a logo again at
          any time.
        </p>
      </Modal>
    </div>
  )
}
