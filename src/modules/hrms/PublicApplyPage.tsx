import { useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { Briefcase, CheckCircle2, MapPin } from 'lucide-react'
import { Badge, Button, Card, FormField, Input, Text, Textarea } from '@shared/components'
import {
  applyPublicPosition,
  EMPLOYMENT_LABEL,
  loadPublicPosition,
  type PublicPosition,
} from './api'

const PHONE = /^[0-9+\-\s()]{5,20}$/
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export default function PublicApplyPage() {
  const { token = '' } = useParams()
  const [position, setPosition] = useState<PublicPosition | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submittedTitle, setSubmittedTitle] = useState('')

  useEffect(() => {
    let active = true
    if (!token) return
    loadPublicPosition(token)
      .then((res) => {
        if (active) setPosition(res)
      })
      .catch((err: unknown) => {
        if (active) setLoadError(err instanceof Error ? err.message : 'Position not found.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [token])

  const valid =
    fullName.trim().length > 0 && EMAIL.test(email.trim()) && PHONE.test(phone.trim())

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!token || !valid) return
    setSubmitting(true)
    setSubmitError('')
    try {
      const res = await applyPublicPosition(token, {
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        notes: notes.trim() || null,
      })
      setSubmittedTitle(res.position_title)
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not submit application.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-canvas px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-5">
        {loading ? (
          <Card className="p-6 text-body text-foreground-muted">Loading job details…</Card>
        ) : loadError || !position ? (
          <Card className="space-y-2 p-6">
            <Text as="h1" variant="heading">
              Position unavailable
            </Text>
            <Text variant="body" tone="muted">
              {loadError || 'This job opening is closed or the link is invalid.'}
            </Text>
          </Card>
        ) : submittedTitle ? (
          <Card className="space-y-3 p-6">
            <div className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 size={22} />
              <Text as="h1" variant="heading">
                Application submitted
              </Text>
            </div>
            <Text variant="body" tone="body">
              Thank you for applying for <strong>{submittedTitle}</strong> at{' '}
              <strong>{position.organization_name}</strong>. Our HR team will review your details
              and get in touch.
            </Text>
          </Card>
        ) : (
          <>
            <Card className="space-y-3 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Text variant="caption" tone="muted">
                  {position.organization_name} · {position.department_name}
                </Text>
                <Badge tone="success">{EMPLOYMENT_LABEL[position.employment_type]}</Badge>
              </div>
              <Text as="h1" variant="heading" className="text-2xl">
                {position.title}
              </Text>
              <div className="flex flex-wrap items-center gap-4 text-caption text-foreground-muted">
                <span className="inline-flex items-center gap-1">
                  <Briefcase size={14} />
                  {position.openings} {position.openings === 1 ? 'opening' : 'openings'}
                </span>
                {position.projects.length > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={14} />
                    {position.projects.map((p) => p.name).join(', ')}
                  </span>
                )}
              </div>
              {position.description && (
                <p className="whitespace-pre-line pt-2 text-body text-foreground-body">
                  {position.description}
                </p>
              )}
            </Card>

            <Card className="p-6">
              <form onSubmit={onSubmit} className="space-y-4">
                <Text as="h2" variant="subheading">
                  Apply for this role
                </Text>
                {submitError && (
                  <p
                    role="alert"
                    className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
                  >
                    {submitError}
                  </p>
                )}
                <FormField label="Full name" required>
                  <Input
                    required
                    maxLength={160}
                    placeholder="Your full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </FormField>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    label="Email"
                    required
                    error={
                      email.trim() !== '' && !EMAIL.test(email.trim())
                        ? 'Enter a valid email'
                        : undefined
                    }
                  >
                    <Input
                      required
                      type="email"
                      maxLength={254}
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </FormField>
                  <FormField
                    label="Phone"
                    required
                    error={
                      phone.trim() !== '' && !PHONE.test(phone.trim())
                        ? 'Enter a valid phone number'
                        : undefined
                    }
                  >
                    <Input
                      required
                      maxLength={20}
                      placeholder="+91 98765 43210"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </FormField>
                </div>
                <FormField label="Experience, skills & resume link">
                  <Textarea
                    rows={4}
                    maxLength={2000}
                    placeholder="Share your years of experience, key projects, current location, or a resume link..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </FormField>
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" disabled={!valid || submitting}>
                    {submitting ? 'Submitting…' : 'Submit application'}
                  </Button>
                </div>
              </form>
            </Card>
          </>
        )}
      </div>
    </div>
  )
}
