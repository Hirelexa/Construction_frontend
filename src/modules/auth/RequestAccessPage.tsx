import { useState, type FormEvent } from 'react'
import { AlertCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, FormField, Input, Textarea } from '@shared/components'
import AuthCard from './AuthCard'
import { flowErrorMessage, requestAccess } from './flows'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^[0-9+()\-. ]{5,40}$/

/**
 * A company asking for Construction OS. There is no public sign-up: this only records the request,
 * the platform team reviews it, and approving it emails the first administrator an invitation.
 */
export default function RequestAccessPage() {
  const [company, setCompany] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (company.trim().length < 2) return setError('Enter your organization name.')
    if (!name.trim()) return setError('Enter your name.')
    if (!EMAIL_PATTERN.test(email.trim())) return setError('Enter a valid work email address.')
    if (phone.trim() && !PHONE_PATTERN.test(phone.trim())) {
      return setError('Enter a valid phone number, or leave it empty.')
    }
    setError(null)
    setBusy(true)
    try {
      await requestAccess({ company, name, email, phone, message })
      setSentTo(email.trim())
    } catch (err) {
      setError(flowErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (sentTo) {
    return (
      <AuthCard title="Request received">
        <p role="status" className="mt-3 text-body text-foreground-muted">
          Thank you. Our team will review your request and email <strong>{sentTo}</strong> when your
          workspace is ready. You do not need to do anything else.
        </p>
        <Link to="/sign-in" className="mt-6 inline-block text-body font-semibold text-brand">
          Back to sign in
        </Link>
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title="Request access"
      subtitle="Tell us about your organization. We review every request, then email you to set up."
    >
      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-4">
        <FormField label="Organization name">
          <Input
            autoComplete="organization"
            autoFocus
            maxLength={200}
            value={company}
            onChange={(e) => setCompany(e.target.value)}
          />
        </FormField>
        <FormField label="Your name">
          <Input
            autoComplete="name"
            maxLength={150}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField label="Work email">
          <Input
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </FormField>
        <FormField label="Phone (optional)">
          <Input
            type="tel"
            autoComplete="tel"
            maxLength={40}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </FormField>
        <FormField label="Anything we should know? (optional)">
          <Textarea
            maxLength={1000}
            placeholder="How many projects you run, the cities you work in…"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </FormField>
        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-control bg-danger-soft px-3 py-[9px] text-body text-danger"
          >
            <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}
        <Button type="submit" variant="primary" size="xl" aria-busy={busy} className="w-full">
          {busy ? 'Sending…' : 'Request access'}
        </Button>
      </form>
      <Link to="/sign-in" className="mt-6 inline-block text-body font-semibold text-brand">
        Back to sign in
      </Link>
    </AuthCard>
  )
}
