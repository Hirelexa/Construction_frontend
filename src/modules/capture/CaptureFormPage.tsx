import { useState, type FormEvent, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { Building2, CheckCircle2, MapPin, PhoneCall, Sparkles } from 'lucide-react'
import { ApiError, errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Button, Card, Checkbox, FormField, Input, Textarea } from '@shared/components'
import {
  loadPublicForm,
  submitPublicForm,
  type PublicFormSubmitResult,
} from '@modules/crm/marketing/api'

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10 font-sans">
      <div className="w-full max-w-[480px]">{children}</div>
    </div>
  )
}

/**
 * Public lead capture page opened when a prospect scans a QR code or visits a shared form link
 * (`/capture/:token`). Submits directly into the project's lead intake pipeline and runs active
 * automations (AI voice calls, WhatsApp brochures) immediately.
 */
export default function CaptureFormPage() {
  const { token = '' } = useParams()
  const loaded = useAsync(`public-form:${token}`, () => loadPublicForm(token))
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [consentWhatsapp, setConsentWhatsapp] = useState(true)
  const [consentCall, setConsentCall] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState<PublicFormSubmitResult | null>(null)

  if (loaded.error && !loaded.data) {
    const missing = loaded.error instanceof ApiError && loaded.error.status === 404
    return (
      <Shell>
        <Card padded={false} className="p-7 sm:p-8">
          <h1 className="text-title text-foreground-ink">
            {missing ? 'Enquiry form not found' : 'Could not load form'}
          </h1>
          <p className="mt-2 text-body text-foreground-muted">
            {missing
              ? 'This QR code or link is no longer active. Please check the link and try again.'
              : errorMessage(loaded.error)}
          </p>
        </Card>
      </Shell>
    )
  }

  const form = loaded.data
  if (!form) {
    return (
      <Shell>
        <Card padded={false} className="p-7 sm:p-8">
          <p role="status" className="text-body text-foreground-muted">
            Loading enquiry form…
          </p>
        </Card>
      </Shell>
    )
  }

  if (!form.isActive) {
    return (
      <Shell>
        <Card padded={false} className="p-7 sm:p-8">
          <div className="flex items-center gap-2 text-caption text-foreground-muted">
            <Building2 size={15} />
            <span>{form.projectName}</span>
          </div>
          <h1 className="mt-3 text-title text-foreground-ink">Form currently closed</h1>
          <p className="mt-2 text-body text-foreground-muted">
            {form.name} for {form.projectName} is not accepting new enquiries right now.
          </p>
        </Card>
      </Shell>
    )
  }

  if (submitted) {
    return (
      <Shell>
        <Card padded={false} className="p-7 sm:p-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-success/10 text-success">
            <CheckCircle2 size={24} />
          </div>
          <h1 className="mt-4 text-title text-foreground-ink">Enquiry received</h1>
          <p className="mt-2 text-body text-foreground-muted">{submitted.message}</p>
          <div className="mt-4 rounded-card border border-line bg-canvas px-4 py-3 text-caption text-foreground-muted">
            <div>
              <strong>Project:</strong> {form.projectName}
            </div>
            <div>
              <strong>Reference:</strong>{' '}
              <code>{submitted.reference.slice(0, 8).toUpperCase()}</code>
            </div>
          </div>
          <Button
            className="mt-6 w-full"
            onClick={() => {
              setSubmitted(null)
              setName('')
              setPhone('')
              setEmail('')
              setMessage('')
            }}
          >
            Submit another enquiry
          </Button>
        </Card>
      </Shell>
    )
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Please enter your name.')
      return
    }
    if (!phone.trim() && !email.trim()) {
      setError('Please enter your phone number or email address.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await submitPublicForm(token, {
        name,
        phone,
        email,
        message,
        consentWhatsapp,
        consentCall,
      })
      setSubmitted(res)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      <Card padded={false} className="overflow-hidden">
        <div className="border-b border-line bg-pale px-7 py-6 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wide text-brand">
              <Building2 size={14} />
              <span>{form.organizationName || 'Project Enquiry'}</span>
            </div>
            <Badge tone="info">{form.sourceName}</Badge>
          </div>
          <h1 className="mt-2 text-title text-foreground-ink">
            {form.headline || `Enquire about ${form.projectName}`}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-caption text-foreground-muted">
            <span className="font-medium text-foreground-body">{form.projectName}</span>
            {form.projectCity && (
              <span className="inline-flex items-center gap-1">
                <MapPin size={12} /> {form.projectCity}
              </span>
            )}
            {form.campaign && (
              <span className="inline-flex items-center gap-1">
                <Sparkles size={12} /> {form.campaign}
              </span>
            )}
          </div>
          {form.subtitle && (
            <p className="mt-2.5 text-body text-foreground-body">{form.subtitle}</p>
          )}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4 p-7 sm:p-8">
          {error && (
            <p
              role="alert"
              className="rounded-card border border-danger/30 bg-danger/5 px-3 py-2 text-caption text-danger"
            >
              {error}
            </p>
          )}

          <FormField label="Full name" required>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Aarav Reddy"
              maxLength={200}
              required
              autoFocus
            />
          </FormField>

          <FormField label="Phone number">
            <Input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. +91 98765 43210"
              maxLength={40}
            />
            <span className="text-caption text-foreground-muted">
              Recommended for instant brochure & callback
            </span>
          </FormField>

          <FormField label="Email address">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              maxLength={254}
            />
          </FormField>

          <FormField label="Requirement / message">
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Preferred configuration (2/3 BHK), budget or callback time"
              rows={3}
              maxLength={2000}
            />
          </FormField>

          <div className="flex flex-col gap-2 rounded-card border border-line bg-canvas p-3">
            <Checkbox
              label="Send brochure & pricing details on WhatsApp"
              checked={consentWhatsapp}
              onChange={(e) => setConsentWhatsapp(e.target.checked)}
            />
            <Checkbox
              label="Receive an instant automated callback & site visit assistance"
              checked={consentCall}
              onChange={(e) => setConsentCall(e.target.checked)}
            />
          </div>

          <Button type="submit" variant="primary" size="xl" className="mt-1 w-full" disabled={busy}>
            <PhoneCall size={15} className="mr-2" />
            {busy ? 'Submitting enquiry…' : 'Submit & get brochure'}
          </Button>
        </form>
      </Card>
    </Shell>
  )
}
