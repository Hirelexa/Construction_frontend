import { useState } from 'react'
import { ChevronDown, ChevronRight, Pencil, Plus } from 'lucide-react'
import { Badge, Button, Checkbox, Chip, Drawer, Input, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import {
  createSubSource,
  listLeadSources,
  updateLeadSource,
  updateSubSource,
  type LeadSource,
} from '@shared/api/leadSources'
import { useAsync } from '@shared/api/useAsync'

const KIND_LABEL = { offline: 'Physical', digital: 'Digital', built_in: 'Built in' } as const

/** Run one change, say what went wrong if it fails, and load the list again either way it ends. */
type Change = (work: () => Promise<void>) => Promise<boolean>

function InlineName({
  value,
  label,
  onSave,
}: {
  value: string
  label: string
  onSave: (name: string) => Promise<boolean>
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  if (!editing) {
    return (
      <span className="flex min-w-0 items-center gap-1">
        <span className="truncate font-medium">{value}</span>
        <button
          type="button"
          aria-label={`Rename ${value}`}
          className="text-foreground-muted"
          onClick={() => (setDraft(value), setEditing(true))}
        >
          <Pencil size={13} />
        </button>
      </span>
    )
  }
  const save = async () => {
    const name = draft.trim()
    if (!name || name === value) return setEditing(false)
    if (await onSave(name)) setEditing(false)
  }
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1">
      <Input
        aria-label={label}
        value={draft}
        maxLength={80}
        autoFocus
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && void save()}
      />
      <Button onClick={() => void save()}>Save</Button>
      <Button onClick={() => setEditing(false)}>Cancel</Button>
    </span>
  )
}

function SourceRow({ source, change }: { source: LeadSource; change: Change }) {
  const [open, setOpen] = useState(false)
  const [sub, setSub] = useState('')
  const builtIn = source.kind === 'built_in'

  return (
    <li className="rounded-card border border-line p-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={open ? `Hide ${source.name} sub-sources` : `Show ${source.name} sub-sources`}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </button>
        {builtIn ? (
          <span className="min-w-0 flex-1 truncate font-medium">{source.name}</span>
        ) : (
          <div className="flex min-w-0 flex-1">
            <InlineName
              value={source.name}
              label={`Name of ${source.name}`}
              onSave={(name) => change(() => updateLeadSource(source.id, { name }))}
            />
          </div>
        )}
        <Badge tone="neutral">{KIND_LABEL[source.kind]}</Badge>
        <Checkbox
          label="On"
          checked={source.isActive}
          onChange={(e) =>
            void change(() => updateLeadSource(source.id, { isActive: e.target.checked }))
          }
        />
      </div>

      {!builtIn && (
        <div className="mt-2 flex flex-wrap items-center gap-2 pl-6">
          <span className="text-caption text-foreground-muted">Type</span>
          {(['offline', 'digital'] as const).map((k) => (
            <Chip
              key={k}
              active={source.kind === k}
              onClick={() =>
                source.kind !== k && void change(() => updateLeadSource(source.id, { kind: k }))
              }
            >
              {KIND_LABEL[k]}
            </Chip>
          ))}
        </div>
      )}
      {builtIn && (
        <p className="mt-1 pl-6 text-caption text-foreground-muted">
          Part of the product: it can be switched off but not renamed.
        </p>
      )}

      {open && (
        <div className="mt-3 flex flex-col gap-2 pl-6">
          {source.subSources.length === 0 && (
            <p className="text-caption text-foreground-muted">No sub-sources.</p>
          )}
          {source.subSources.map((s) => (
            <div key={s.id} className="flex items-center gap-2 text-body">
              <div className="flex min-w-0 flex-1">
                <InlineName
                  value={s.name}
                  label={`Name of ${s.name}`}
                  onSave={(name) => change(() => updateSubSource(source.id, s.id, { name }))}
                />
              </div>
              <Checkbox
                label="On"
                checked={s.isActive}
                onChange={(e) =>
                  void change(() =>
                    updateSubSource(source.id, s.id, { isActive: e.target.checked }),
                  )
                }
              />
            </div>
          ))}
          <div className="flex items-center gap-2">
            <Input
              aria-label={`New sub-source of ${source.name}`}
              value={sub}
              maxLength={80}
              placeholder="New sub-source"
              onChange={(e) => setSub(e.target.value)}
            />
            <Button
              disabled={!sub.trim()}
              onClick={async () => {
                if (await change(() => createSubSource(source.id, sub.trim()))) setSub('')
              }}
            >
              <Plus size={14} className="mr-1" /> Add
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}

/**
 * Rename sources, switch them on or off, change their type and manage their sub-sources. Sources are
 * the organization's, so a change shows on every project. Switching a source off hides it from the
 * lead forms and the cards; its leads and history stay.
 */
export default function ManageSourcesDrawer({
  open,
  onClose,
  onChanged,
  onAdd,
}: {
  open: boolean
  onClose: () => void
  /** Something changed, so the page's cards should be loaded again. */
  onChanged: () => void
  /** Open the form for a new source. */
  onAdd: () => void
}) {
  const toast = useToast()
  const [rev, setRev] = useState(0)
  const [problem, setProblem] = useState<string | null>(null)
  const list = useAsync(`manage-sources:${open}:${rev}`, () =>
    open ? listLeadSources() : Promise.resolve([] as LeadSource[]),
  )

  const change: Change = async (work) => {
    setProblem(null)
    try {
      await work()
      setRev((n) => n + 1)
      onChanged()
      return true
    } catch (error) {
      setProblem(errorMessage(error))
      toast(errorMessage(error))
      return false
    }
  }

  const sources = list.data ?? []
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Manage sources"
      subtitle="Shared by every project. Switching a source off hides it from forms and cards; its leads and history stay."
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <div className="mb-3 flex justify-end">
        <Button variant="primary" onClick={onAdd}>
          <Plus size={14} className="mr-1" /> Add source
        </Button>
      </div>
      {problem && (
        <p role="alert" className="mb-3 text-caption text-danger">
          {problem}
        </p>
      )}
      {list.error ? (
        <p role="alert" className="text-caption text-danger">
          Could not load the sources: {errorMessage(list.error)}
        </p>
      ) : list.loading && !list.data ? (
        <p role="status" className="text-body text-foreground-muted">
          Loading…
        </p>
      ) : sources.length === 0 ? (
        <p role="status" className="text-body text-foreground-muted">
          No data available
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {sources.map((s) => (
            <SourceRow key={s.id} source={s} change={change} />
          ))}
        </ul>
      )}
    </Drawer>
  )
}
