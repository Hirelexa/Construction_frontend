import { useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { Briefcase, Building2, CheckCircle2, FileText, MapPin, Upload } from 'lucide-react'
import { Badge, Button, Card, FormField, Input, Text, Textarea } from '@shared/components'
import { PanelShimmer } from './TableShimmer'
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
  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [fileAnswers, setFileAnswers] = useState<Record<string, File | null>>({})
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

  const questions = position?.application_questions ?? []
  const requiredOk = questions.every((q) => {
    if (!q.required) return true
    if (q.type === 'file') return Boolean(fileAnswers[q.id])
    return Boolean(answers[q.id]?.trim())
  })
  const valid =
    fullName.trim().length > 0 && EMAIL.test(email.trim()) && PHONE.test(phone.trim()) && requiredOk

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!token || !valid) return
    setSubmitting(true)
    setSubmitError('')
    try {
      const fd = new FormData()
      fd.append('full_name', fullName.trim())
      fd.append('email', email.trim())
      fd.append('phone', phone.trim())
      if (notes.trim()) fd.append('notes', notes.trim())
      fd.append('answers_json', JSON.stringify(answers))
      if (resumeFile) fd.append('resume', resumeFile)
      for (const q of questions) {
        if (q.type === 'file' && fileAnswers[q.id]) {
          fd.append('file_question_ids', q.id)
          fd.append('files', fileAnswers[q.id] as File)
        }
      }
      const res = await applyPublicPosition(token, fd)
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
          <PanelShimmer label="Loading job details" lines={6} />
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
          <Card className="space-y-3 p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 size={26} />
            </div>
            <Text as="h1" variant="heading">
              Application submitted
            </Text>
            <Text variant="body" tone="body">
              Thank you for applying for <strong>{submittedTitle}</strong> at{' '}
              <strong>{position.organization_name}</strong>. Our hiring team will review your
              profile and reach out soon.
            </Text>
          </Card>
        ) : (
          <>
            <Card className="space-y-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-caption font-medium text-foreground-muted">
                  <Building2 size={14} />
                  {position.organization_name} · {position.department_name}
                </span>
                <Badge tone="success">{EMPLOYMENT_LABEL[position.employment_type]}</Badge>
              </div>
              <div>
                <Text as="h1" variant="heading" className="text-2xl">
                  {position.title}
                </Text>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-caption text-foreground-muted">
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
              </div>
              {position.description && (
                <div className="border-t border-line pt-3">
                  <p className="whitespace-pre-line text-body leading-relaxed text-foreground-body">
                    {position.description}
                  </p>
                </div>
              )}
            </Card>

            <Card className="p-6">
              <form onSubmit={onSubmit} className="space-y-5">
                <div>
                  <Text as="h2" variant="subheading">
                    Application form
                  </Text>
                  <Text variant="caption" tone="muted">
                    Fields marked with * are required.
                  </Text>
                </div>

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
                    label="Email address"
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
                    label="Phone number"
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

                <div className="rounded-control border border-dashed border-line bg-canvas p-4">
                  <label className="flex cursor-pointer flex-col items-center gap-1.5 text-center">
                    <Upload size={18} className="text-brand" />
                    <span className="text-caption font-medium text-foreground-ink">
                      {resumeFile ? resumeFile.name : 'Upload Resume / CV (PDF, DOC, DOCX)'}
                    </span>
                    <span className="text-[11px] text-foreground-muted">
                      {resumeFile
                        ? `${(resumeFile.size / 1024).toFixed(0)} KB · Click to change`
                        : 'Optional · Max 5 MB'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx"
                      className="hidden"
                      onChange={(e) => setResumeFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>

                {questions.length > 0 && (
                  <div className="space-y-4 border-t border-line pt-4">
                    <Text
                      as="h3"
                      variant="caption"
                      className="font-semibold uppercase tracking-wide"
                    >
                      Role-specific questions
                    </Text>
                    {questions.map((q) => {
                      if (q.type === 'textarea') {
                        return (
                          <FormField key={q.id} label={q.label} required={q.required}>
                            <Textarea
                              rows={3}
                              required={q.required}
                              value={answers[q.id] ?? ''}
                              onChange={(e) =>
                                setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                              }
                            />
                          </FormField>
                        )
                      }
                      if (q.type === 'file') {
                        const file = fileAnswers[q.id] ?? null
                        return (
                          <FormField key={q.id} label={q.label} required={q.required}>
                            <label className="flex cursor-pointer items-center justify-between rounded-control border border-line bg-canvas px-3 py-2 text-caption">
                              <span className="inline-flex items-center gap-2 text-foreground-body">
                                <FileText size={14} className="text-brand" />
                                {file ? file.name : 'Choose a file (max 5 MB)…'}
                              </span>
                              <span className="font-medium text-brand">Browse</span>
                              <input
                                type="file"
                                className="hidden"
                                onChange={(e) =>
                                  setFileAnswers((prev) => ({
                                    ...prev,
                                    [q.id]: e.target.files?.[0] ?? null,
                                  }))
                                }
                              />
                            </label>
                          </FormField>
                        )
                      }
                      return (
                        <FormField key={q.id} label={q.label} required={q.required}>
                          <Input
                            required={q.required}
                            value={answers[q.id] ?? ''}
                            onChange={(e) =>
                              setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                            }
                          />
                        </FormField>
                      )
                    })}
                  </div>
                )}

                <FormField label="Additional notes / Cover message">
                  <Textarea
                    rows={3}
                    maxLength={2000}
                    placeholder="Share anything else relevant to your application..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </FormField>

                <div className="flex justify-end border-t border-line pt-4">
                  <Button type="submit" variant="primary" disabled={!valid || submitting}>
                    {submitting ? 'Submitting application…' : 'Submit application'}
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
