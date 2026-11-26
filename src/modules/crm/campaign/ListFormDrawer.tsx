import { useState } from 'react'
import {
  LIST_CATEGORIES,
  categoryLabel,
  createList,
  updateList,
  type LeadList,
} from '@shared/api/audiences'
import { errorMessage } from '@shared/api/client'
import { Button, Drawer, FormField, Input, Select, Textarea } from '@shared/components'

type Props = {
  projectId: string
  /** The list to edit; none to create one. */
  list?: LeadList
  onClose: () => void
  onSaved: (list: LeadList) => void
}

const LABELS = LIST_CATEGORIES.map((c) => c.label)
const idOf = (label: string) => LIST_CATEGORIES.find((c) => c.label === label)?.id ?? 'other'

/** Create a list, or rename and recategorise one. The server refuses a name already in use. */
export default function ListFormDrawer({ projectId, list, onClose, onSaved }: Props) {
  const [name, setName] = useState(list?.name ?? '')
  const [category, setCategory] = useState<string>(list?.category ?? 'event')
  const [description, setDescription] = useState(list?.description ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const trimmed = name.trim()

  const save = async () => {
    if (!trimmed) return setError('Give the list a name.')
    setBusy(true)
    setError('')
    const input = { name: trimmed, category, description: description.trim() }
    try {
      onSaved(
        list
          ? await updateList(projectId, list.id, list.version, input)
          : await createList(projectId, input),
      )
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <Drawer
      open
      title={list ? 'Edit list' : 'Create list'}
      subtitle="A list holds leads you pick by hand. A lead can be in many lists."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            {list ? 'Save' : 'Create list'}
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
            placeholder="November Property Expo"
            onChange={(e) => setName(e.target.value)}
            aria-invalid={error ? true : undefined}
          />
        </FormField>
        <FormField label="Type">
          <Select
            options={LABELS}
            value={categoryLabel(category)}
            onChange={(e) => setCategory(idOf(e.target.value))}
          />
        </FormField>
        <FormField label="Description">
          <Textarea
            value={description}
            maxLength={500}
            placeholder="Who is in it and why"
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
        {error && (
          <p role="alert" className="text-caption text-danger">
            {error}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Drawer>
  )
}
