import { useState } from 'react'
import { Button, FormField, Input, Modal, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import type { ApiFloorFacility, ApiTower } from './api'
import { clearFloorFacility, setFloorFacility } from './extension'
import { FACILITY_KINDS } from './facilities'

const selectClass =
  'h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input text-foreground-ink outline-none focus:border-brand'

export type FloorTarget = { tower: ApiTower; floor: number; facility?: ApiFloorFacility }

type Props = {
  /** The floor being named, or null while the dialog is closed. */
  target: FloorTarget | null
  projectId: string
  onClose: () => void
  onDone: () => void
}

/** "Clubhouse · floor 2": what the floor is (swimming pool, gym ...), with a note if wanted. */
export default function FloorFacilityModal(props: Props) {
  const { target } = props
  // Keyed on the floor so each opening starts from what that floor has now.
  return target ? (
    <Form key={`${target.tower.id}:${target.floor}`} {...props} target={target} />
  ) : null
}

function Form({ target, projectId, onClose, onDone }: Props & { target: FloorTarget }) {
  const { tower, floor, facility } = target
  const toast = useToast()
  const [name, setName] = useState(facility?.name ?? '')
  const [kind, setKind] = useState(facility?.kind ?? 'other')
  const [notes, setNotes] = useState(facility?.notes ?? '')
  const [busy, setBusy] = useState(false)
  const clean = name.trim()
  const problem =
    clean === ''
      ? 'Give the floor a name, for example Swimming pool.'
      : clean.length > 60
        ? 'Use at most 60 characters.'
        : null

  async function run(work: () => Promise<unknown>, done: string) {
    setBusy(true)
    try {
      await work()
      toast(done)
      onDone()
      onClose()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`${tower.name} · floor ${floor}`}
      subtitle="What is on this floor of the building."
      footer={
        <>
          {facility && (
            <Button
              disabled={busy}
              onClick={() =>
                void run(
                  () => clearFloorFacility(projectId, tower.id, floor),
                  'Floor name removed.',
                )
              }
            >
              Remove name
            </Button>
          )}
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={busy || problem !== null}
            onClick={() =>
              void run(
                () =>
                  setFloorFacility(projectId, tower.id, floor, {
                    name: clean,
                    kind,
                    notes: notes.trim() || null,
                  }),
                `Floor ${floor} is now ${clean}.`,
              )
            }
          >
            {busy ? 'Saving…' : 'Save floor'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Name" error={name !== '' ? (problem ?? undefined) : undefined}>
          <Input
            value={name}
            maxLength={60}
            placeholder="Swimming pool"
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField label="Type">
          <select className={selectClass} value={kind} onChange={(e) => setKind(e.target.value)}>
            {FACILITY_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Notes (optional)">
          <Input
            value={notes}
            maxLength={200}
            placeholder="Open 6am to 10pm"
            onChange={(e) => setNotes(e.target.value)}
          />
        </FormField>
      </div>
    </Modal>
  )
}
