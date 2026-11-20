import { useState } from 'react'
import { Button, Modal, Textarea, useToast } from '@shared/components'
import {
  PLACEHOLDERS,
  resetContractTemplate,
  setContractTemplate,
  useContractTemplate,
} from './contract'

/** Admin-only: edit the standard agreement text. Placeholders are filled per booking. */
export default function ContractTemplateModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const current = useContractTemplate()
  const toast = useToast()
  const [draft, setDraft] = useState<string>()
  const text = draft ?? current
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Contract template"
      subtitle="The standard agreement. Editing it changes every contract generated from now on."
      className="max-w-[760px]"
      footer={
        <>
          <Button
            onClick={() => (resetContractTemplate(), setDraft(undefined), toast('Template reset'))}
          >
            Reset to default
          </Button>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={() => {
              setContractTemplate(text)
              setDraft(undefined)
              toast('Template saved')
              onClose()
            }}
          >
            Save template
          </Button>
        </>
      }
    >
      <Textarea
        aria-label="Template text"
        className="min-h-[280px] font-mono text-caption"
        value={text}
        onChange={(e) => setDraft(e.target.value)}
      />
      <p className="mt-2 text-caption text-foreground-muted">
        Placeholders: {PLACEHOLDERS.map((p) => `{{${p}}}`).join('  ')}
      </p>
    </Modal>
  )
}
