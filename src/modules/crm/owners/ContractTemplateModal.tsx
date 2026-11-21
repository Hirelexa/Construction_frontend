import { useCallback, useState } from 'react'
import { Badge, Button, FormField, Input, Modal, Textarea, useToast } from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { ApiError } from '@shared/api/client'
import {
  errorMessage,
  getPlaceholders,
  getTemplate,
  listTemplates,
  saveTemplate,
  switchOffTemplate,
  unknownPlaceholders,
  type Template,
} from './api'
import { DEFAULT_TEMPLATE_NAME, PLACEHOLDERS, STARTER_TEMPLATE } from './contract'
import { OptionSelect } from './controls'
import { useLoad } from './hooks'

type Props = { open: boolean; onClose: () => void; projectId: string }

/**
 * The project's agreement template. Saving makes a new version and switches it on; earlier
 * versions stay, because generated contracts point at them. Needs `owners:manage_templates`.
 */
export default function ContractTemplateModal({ open, onClose, projectId }: Props) {
  if (!open) return null
  return <TemplateEditor onClose={onClose} projectId={projectId} />
}

function TemplateEditor({ onClose, projectId }: Omit<Props, 'open'>) {
  const list = useLoad(useCallback(() => listTemplates(projectId), [projectId]))
  // The server's list is the authority; the local copy covers a failed or slow request.
  const known = useLoad(getPlaceholders)
  const placeholders = known.state.status === 'ready' ? known.state.data : PLACEHOLDERS
  const templates = list.state.status === 'ready' ? list.state.data : []
  const names = [...new Set(templates.map((t) => t.name))]
  const [picked, setPicked] = useState<string | null>(null)
  const name = picked ?? templates.find((t) => t.is_active)?.name ?? names[0] ?? null

  return (
    <Modal
      open
      onClose={onClose}
      title="Contract template"
      subtitle="The standard agreement. Saving creates a new version that every contract generated from now on uses."
      className="max-w-[760px]"
    >
      {list.state.status === 'loading' && (
        <p role="status" className="text-body text-foreground-muted">
          Loading the template…
        </p>
      )}
      {list.state.status === 'error' && (
        <p role="alert" className="text-body text-foreground-muted">
          {list.state.message}
        </p>
      )}
      {list.state.status === 'ready' && (
        <>
          {names.length > 1 && (
            <div className="mb-3 w-[260px]">
              <OptionSelect
                label="Template"
                value={name ?? ''}
                onChange={setPicked}
                options={names.map((n) => ({ id: n, label: n }))}
              />
            </div>
          )}
          <VersionEditor
            key={`${name}:${templates.length}`}
            projectId={projectId}
            name={name}
            versions={templates.filter((t) => t.name === name)}
            placeholders={placeholders}
            onSaved={(saved) => {
              setPicked(saved)
              list.reload()
            }}
            onClose={onClose}
          />
        </>
      )}
    </Modal>
  )
}

type VersionProps = {
  projectId: string
  /** Null when the project has no template yet. */
  name: string | null
  /** Newest first. */
  versions: readonly Template[]
  placeholders: readonly string[]
  onSaved: (name: string) => void
  onClose: () => void
}

function VersionEditor({
  projectId,
  name,
  versions,
  placeholders,
  onSaved,
  onClose,
}: VersionProps) {
  const toast = useToast()
  // The text starts from the version in use, or the newest one when every version is off.
  const currentId = (versions.find((v) => v.is_active) ?? versions[0])?.id ?? null
  const body = useLoad(
    useCallback(
      () => (currentId ? getTemplate(currentId).then((t) => t.body) : Promise.resolve(null)),
      [currentId],
    ),
  )
  const [newName, setNewName] = useState(DEFAULT_TEMPLATE_NAME)
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const loaded = body.state.status === 'ready' ? (body.state.data ?? STARTER_TEMPLATE) : null
  const text = draft ?? loaded

  const save = async () => {
    if (text === null) return
    const templateName = (name ?? newName).trim()
    if (!templateName) return setError('Give the template a name.')
    setBusy(true)
    setError(null)
    try {
      const saved = await saveTemplate(projectId, templateName, text)
      toast(`Template saved as version ${saved.version}`)
      onSaved(saved.name)
      onClose()
    } catch (e) {
      const unknown = e instanceof ApiError ? unknownPlaceholders(e) : []
      setError(
        unknown.length
          ? `These placeholders do not exist: ${unknown.map((p) => `{{${p}}}`).join(', ')}. Use only the ones listed below.`
          : errorMessage(e),
      )
    } finally {
      setBusy(false)
    }
  }

  const switchOff = async (t: Template) => {
    setBusy(true)
    try {
      await switchOffTemplate(t.id)
      toast(`Version ${t.version} switched off`)
      onSaved(t.name)
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {name === null && (
        <FormField label="Template name" required>
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={100} />
        </FormField>
      )}
      {text === null ? (
        <p role="status" className="text-body text-foreground-muted">
          {body.state.status === 'error' ? body.state.message : 'Loading the text…'}
        </p>
      ) : (
        <Textarea
          aria-label="Template text"
          className="min-h-[280px] font-mono text-caption"
          value={text}
          onChange={(e) => setDraft(e.target.value)}
        />
      )}
      <p className="text-caption text-foreground-muted">
        Placeholders: {placeholders.map((p) => `{{${p}}}`).join('  ')}
      </p>
      {error && (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}
      {versions.length > 0 && (
        <ul className="flex flex-col gap-1" aria-label="Versions">
          {versions.map((v) => (
            <li key={v.id} className="flex items-center gap-2 text-caption">
              <span className="flex-1">
                Version {v.version} · saved {fmtDayYear(v.created_at)}
              </span>
              {v.is_active ? <Badge tone="success">In use</Badge> : <Badge>Off</Badge>}
              {v.is_active && (
                <Button className="h-[26px] px-2" disabled={busy} onClick={() => void switchOff(v)}>
                  Switch off
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={busy || text === null} onClick={() => void save()}>
          Save as new version
        </Button>
      </div>
    </div>
  )
}
