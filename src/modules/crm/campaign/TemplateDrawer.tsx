import { useRef, useState } from 'react'
import { ApiError, errorMessage } from '@shared/api/client'
import {
  PLACEHOLDERS,
  TEMPLATE_CHANNELS,
  createTemplate,
  getTemplate,
  previewTemplate,
  unknownPlaceholders,
  updateTemplate,
  type MessageTemplate,
  type Preview,
  type TemplateChanges,
  type TemplateChannel,
} from '@shared/api/outreach'
import { useAsync } from '@shared/api/useAsync'
import { Button, Chip, Drawer, FormField, Input, Segmented, Textarea } from '@shared/components'
import { useDebounced } from './useDebounced'

type Props = {
  projectId: string
  /** The template to edit; none to create one. */
  template?: MessageTemplate
  onClose: () => void
  onSaved: (template: MessageTemplate) => void
}

const MAX_BODY = 4000

/**
 * Write a template: placeholder chips insert `{first_name}` and the others where the cursor is, and
 * the preview shows the text as a lead gets it (sample values, the email footer included).
 */
export default function TemplateDrawer({ projectId, template, onClose, onSaved }: Props) {
  const [base, setBase] = useState(template)
  const [name, setName] = useState(template?.name ?? '')
  const [channel, setChannel] = useState<TemplateChannel>(template?.channel ?? 'whatsapp')
  const [subject, setSubject] = useState(template?.subject ?? '')
  const [body, setBody] = useState(template?.body ?? '')
  const [approved, setApproved] = useState(template?.providerTemplateId ?? '')
  const [error, setError] = useState('')
  const [stale, setStale] = useState(false)
  const [busy, setBusy] = useState(false)
  // The message box, found through its wrapper (the shared Textarea takes no ref).
  const bodyRef = useRef<HTMLDivElement>(null)
  const email = channel === 'email'
  const unknown = unknownPlaceholders(body, email ? subject : '')

  const insert = (placeholder: string) => {
    const field = bodyRef.current?.querySelector('textarea')
    const at = field ? field.selectionStart : body.length
    const end = field ? field.selectionEnd : body.length
    const text = `{${placeholder}}`
    setBody(body.slice(0, at) + text + body.slice(end))
    requestAnimationFrame(() => {
      field?.focus()
      field?.setSelectionRange(at + text.length, at + text.length)
    })
  }

  const save = async () => {
    if (!name.trim()) return setError('Give the template a name.')
    if (!body.trim()) return setError('Write the message.')
    if (email && !subject.trim()) return setError('An email needs a subject.')
    if (unknown.length) return setError(`Remove ${unknown.join(', ')}: only the chips below work.`)
    setBusy(true)
    setError('')
    const input = {
      name: name.trim(),
      subject: email ? subject.trim() : null,
      body,
      providerTemplateId: channel === 'whatsapp' ? approved.trim() || null : null,
    }
    try {
      if (!base) return onSaved(await createTemplate(projectId, { ...input, channel }))
      // Only what changed, so the history says what changed.
      const changes: TemplateChanges = {}
      if (input.name !== base.name) changes.name = input.name
      if (input.subject !== base.subject) changes.subject = input.subject
      if (input.body !== base.body) changes.body = input.body
      if (input.providerTemplateId !== base.providerTemplateId)
        changes.providerTemplateId = input.providerTemplateId
      onSaved(
        Object.keys(changes).length
          ? await updateTemplate(projectId, base.id, base.version, changes)
          : base,
      )
    } catch (e) {
      setError(errorMessage(e))
      setStale(!!base && e instanceof ApiError && e.status === 409 && e.message.includes('changed'))
      setBusy(false)
    }
  }

  /** Someone else saved it meanwhile: start again from their version. */
  const reload = async () => {
    if (!base) return
    try {
      const latest = await getTemplate(projectId, base.id)
      setBase(latest)
      setName(latest.name)
      setSubject(latest.subject ?? '')
      setBody(latest.body)
      setApproved(latest.providerTemplateId ?? '')
      setError('')
      setStale(false)
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <Drawer
      open
      title={template ? 'Edit template' : 'New template'}
      subtitle="Placeholders fill in each lead's details when the message goes out."
      onClose={onClose}
      className="max-w-[560px]"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            {template ? 'Save' : 'Create template'}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <FormField label="Name" required>
          <Input
            value={name}
            maxLength={80}
            placeholder="Open house invite"
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        {template ? (
          <p className="text-caption text-foreground-muted">
            Channel: {TEMPLATE_CHANNELS.find((c) => c.id === channel)?.label ?? channel}. It cannot
            change.
          </p>
        ) : (
          <Segmented
            label="Channel"
            options={TEMPLATE_CHANNELS}
            value={channel}
            onChange={setChannel}
          />
        )}
        {email && (
          <FormField label="Subject" required>
            <Input
              value={subject}
              maxLength={200}
              placeholder="Your visit to {project_name}"
              onChange={(e) => setSubject(e.target.value)}
            />
          </FormField>
        )}
        <div ref={bodyRef}>
          <FormField label="Message" required>
            <Textarea
              value={body}
              maxLength={MAX_BODY}
              rows={6}
              placeholder="Hi {first_name}, the show flat at {project_name} is open this Sunday."
              onChange={(e) => setBody(e.target.value)}
            />
          </FormField>
        </div>
        <div className="flex flex-col gap-1">
          <div role="group" aria-label="Insert a placeholder" className="flex flex-wrap gap-1">
            {PLACEHOLDERS.map((p) => (
              <Chip key={p.id} onClick={() => insert(p.id)}>
                {`{${p.id}}`}
              </Chip>
            ))}
          </div>
          <p className="text-caption text-foreground-muted">
            {body.length} / {MAX_BODY} characters
          </p>
        </div>
        {channel === 'whatsapp' && (
          <FormField label="Approved WhatsApp template name (optional)">
            <Input
              value={approved}
              maxLength={200}
              placeholder="open_house_invite"
              onChange={(e) => setApproved(e.target.value)}
            />
          </FormField>
        )}
        <LivePreview
          projectId={projectId}
          channel={channel}
          subject={email ? subject : null}
          body={body}
        />
        {error && (
          <div className="flex flex-col gap-2">
            <p role="alert" className="text-caption text-danger">
              {error}
            </p>
            {stale && (
              <Button size="sm" className="self-start" onClick={() => void reload()}>
                Load the latest version
              </Button>
            )}
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </Drawer>
  )
}

/** The server renders it, so the preview is exactly what a lead gets. */
function LivePreview(props: {
  projectId: string
  channel: TemplateChannel
  subject: string | null
  body: string
}) {
  const text = useDebounced(JSON.stringify([props.channel, props.subject, props.body]), 400)
  const [channel, subject, body] = JSON.parse(text) as [TemplateChannel, string | null, string]
  const ready = body.trim().length > 0 && (channel !== 'email' || !!subject?.trim())
  const shown = useAsync<Preview | null>(`preview:${props.projectId}:${text}`, () =>
    ready ? previewTemplate(props.projectId, { channel, subject, body }) : Promise.resolve(null),
  )
  return (
    <section aria-label="Preview" className="flex flex-col gap-2 rounded-card bg-canvas p-4">
      <h3 className="text-label font-medium text-foreground-body">Preview</h3>
      {!ready ? (
        <p className="text-caption text-foreground-muted">Write the message to see it here.</p>
      ) : shown.error ? (
        <p className="text-caption text-danger">{errorMessage(shown.error)}</p>
      ) : shown.data ? (
        <>
          {shown.data.subject && (
            <p className="text-body font-medium text-foreground-ink">{shown.data.subject}</p>
          )}
          <p className="whitespace-pre-wrap text-body text-foreground-ink">{shown.data.body}</p>
          <p className="text-caption text-foreground-muted">Sample lead: Asha Rao.</p>
        </>
      ) : (
        <p role="status" className="text-caption text-foreground-muted">
          Loading…
        </p>
      )}
    </section>
  )
}
