import { useState } from 'react'
import { Button, Chip, Drawer, FormField, Input, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { createSource, parseSubSources, type NewSource } from './api'

const MAX_NAME = 80
const KINDS: { kind: NewSource['kind']; label: string; hint: string }[] = [
  { kind: 'offline', label: 'Physical marketing', hint: 'Hoardings, newspaper, events…' },
  { kind: 'digital', label: 'Digital marketing', hint: 'Ads, portals, social media…' },
]

/** Add a source of leads of the organization's own (a radio ad, a property portal…). */
export default function AddSourceDrawer({
  open,
  onClose,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<NewSource['kind']>('offline')
  const [subs, setSubs] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const trimmed = name.trim()
  const subSources = parseSubSources(subs)
  const tooLong = subSources.find((s) => s.length > MAX_NAME)

  const save = async () => {
    setBusy(true)
    setProblem(null)
    try {
      const failed = await createSource({ name: trimmed, kind, subSources })
      toast(
        failed.length > 0
          ? `${trimmed} added, but these sub-sources were not: ${failed.join(', ')}`
          : `${trimmed} added`,
      )
      setName('')
      setSubs('')
      setKind('offline')
      onSaved()
      onClose()
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Add source"
      subtitle="Where some of your leads come from. It gets its own card on this page."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!trimmed || !!tooLong || busy}
            onClick={() => void save()}
          >
            Add source
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Source name" required>
          <Input
            value={name}
            maxLength={MAX_NAME}
            placeholder="Radio ad"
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
        {problem && (
          <p role="alert" className="text-caption text-danger">
            {problem}
          </p>
        )}
      </div>
    </Drawer>
  )
}
