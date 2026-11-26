import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Button, Chip, Drawer, FormField, Input, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { listLeadSources, sameName } from '@shared/api/leadSources'
import { useAsync } from '@shared/api/useAsync'
import { createSource, parseSubSources, type NewSource } from './api'

const MAX_NAME = 80
const KINDS: { kind: NewSource['kind']; label: string; hint: string }[] = [
  { kind: 'offline', label: 'Physical marketing', hint: 'Hoardings, newspaper, events…' },
  { kind: 'digital', label: 'Digital marketing', hint: 'Ads, portals, social media…' },
]

type Added = { id: string; name: string; kind: NewSource['kind']; failed: string[] }

/**
 * Add a source of leads of the organization's own (a radio ad, a property portal…). Once it is
 * saved the drawer says what happens next, because a source only matters once leads reach it: a
 * physical one gets its spend and leads from the team, a digital one is connected first.
 */
export default function AddSourceDrawer({
  open,
  onClose,
  onSaved,
  onNext,
}: {
  open: boolean
  onClose: () => void
  /** The source was saved, so the page should load its cards again. */
  onSaved: () => void
  /** The person chose the next step for the new source. */
  onNext: (action: 'spend' | 'connect', sourceId: string) => void
}) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<NewSource['kind']>('offline')
  const [subs, setSubs] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [added, setAdded] = useState<Added | null>(null)
  // The sources there are, so a name that is taken is said so before the server has to refuse it.
  const existing = useAsync(`add-source-existing:${open}`, () =>
    open ? listLeadSources() : Promise.resolve([]),
  )
  const trimmed = name.trim()
  const subSources = parseSubSources(subs)
  const tooLong = subSources.find((s) => s.length > MAX_NAME)
  const clash = trimmed ? (existing.data ?? []).find((s) => sameName(s.name, trimmed)) : undefined

  const close = () => {
    setAdded(null)
    setProblem(null)
    onClose()
  }

  const save = async () => {
    setBusy(true)
    setProblem(null)
    try {
      const { id, failed } = await createSource({ name: trimmed, kind, subSources })
      onSaved()
      toast(`${trimmed} added`)
      setAdded({ id, name: trimmed, kind, failed })
      setName('')
      setSubs('')
      setKind('offline')
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const next = (action: 'spend' | 'connect') => {
    if (!added) return
    onNext(action, added.id)
    close()
  }

  return (
    <Drawer
      closeOnBackdrop={!busy}
      open={open}
      onClose={close}
      title={added ? `${added.name} is added` : 'Add source'}
      subtitle={
        added
          ? 'It has its own card on this page.'
          : 'Where some of your leads come from. It gets its own card on this page.'
      }
      footer={
        added ? (
          <>
            <Button onClick={close}>Done</Button>
            {added.kind === 'digital' ? (
              <Button variant="primary" onClick={() => next('connect')}>
                Connect now
              </Button>
            ) : (
              <Button variant="primary" onClick={() => next('spend')}>
                Add its spend
              </Button>
            )}
          </>
        ) : (
          <>
            <Button onClick={close}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!trimmed || !!tooLong || !!clash || busy}
              onClick={() => void save()}
            >
              Add source
            </Button>
          </>
        )
      }
    >
      {added ? (
        <div className="flex flex-col gap-3 text-body">
          <p className="flex items-center gap-2 font-medium text-success">
            <CheckCircle2 size={18} aria-hidden="true" /> Saved for every project
          </p>
          {added.kind === 'digital' ? (
            <p>
              It shows as <strong>Not connected</strong>. Connect it to get a key, so leads from the
              platform reach this page by themselves. Until then leads can still be added by hand or
              imported, and they will count here.
            </p>
          ) : (
            <p>
              It shows as <strong>Manual</strong> under Physical marketing. The team can pick it
              when adding or importing a lead. Add what you spend on it to see its cost per lead.
            </p>
          )}
          <p className="text-foreground-muted">
            You can rename it, switch it off or change its sub-sources any time from Manage sources.
          </p>
          {added.failed.length > 0 && (
            <p role="alert" className="text-caption text-danger">
              These sub-sources were not added: {added.failed.join(', ')}. Add them from Manage
              sources.
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <FormField
            label="Source name"
            required
            error={
              clash
                ? clash.isActive
                  ? `A source called ${clash.name} already exists.`
                  : `${clash.name} already exists but is switched off. Turn it on in Manage sources.`
                : undefined
            }
          >
            <Input
              value={name}
              maxLength={MAX_NAME}
              placeholder="Radio ad"
              aria-invalid={!!clash || undefined}
              onChange={(e) => setName(e.target.value)}
            />
          </FormField>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-label font-medium text-foreground-body">Type</legend>
            <div className="flex flex-wrap gap-2">
              {KINDS.map((k) => (
                <Chip key={k.kind} active={kind === k.kind} onClick={() => setKind(k.kind)}>
                  {k.label}
                </Chip>
              ))}
            </div>
            <span className="text-caption text-foreground-muted">
              {KINDS.find((k) => k.kind === kind)?.hint}
            </span>
          </fieldset>
          <FormField
            label="Sub-sources"
            error={tooLong ? `Keep each one under ${MAX_NAME} characters` : undefined}
          >
            <Input
              aria-label="Sub-sources"
              value={subs}
              placeholder="Optional. Separate with commas"
              onChange={(e) => setSubs(e.target.value)}
            />
          </FormField>
          <p className="text-caption text-foreground-muted">
            Sources are shared by every project of your organization, so this one also appears on
            the others.
          </p>
          {problem && (
            <p role="alert" className="text-caption text-danger">
              {problem}
            </p>
          )}
        </div>
      )}
    </Drawer>
  )
}
