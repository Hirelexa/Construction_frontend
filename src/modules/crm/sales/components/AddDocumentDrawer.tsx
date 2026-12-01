import { useState } from 'react'
import {
  Button,
  ChosenFile,
  Drawer,
  FileDrop,
  FormField,
  Select,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import {
  DOCUMENT_TYPES,
  PROJECT_FILE_MAX_COUNT,
  projectFileProblem,
  uploadProjectDocuments,
} from '../documentsApi'
import type { DocumentType } from '../types'

/** Add brochures, cost sheets, plans and agreements to the project. */
export default function AddDocumentDrawer({
  open,
  projectId,
  onClose,
  onSaved,
}: {
  open: boolean
  projectId: string
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [type, setType] = useState<DocumentType>('Brochures')
  const [files, setFiles] = useState<File[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const pick = (picked: File[]) => {
    const all = [...files, ...picked.filter((p) => !files.some((f) => f.name === p.name))]
    const bad = all.map(projectFileProblem).find(Boolean)
    if (all.length > PROJECT_FILE_MAX_COUNT) {
      setProblem(`Up to ${PROJECT_FILE_MAX_COUNT} files at a time.`)
      return
    }
    setProblem(bad ?? null)
    if (!bad) setFiles(all)
  }

  const save = async () => {
    setBusy(true)
    setProblem(null)
    try {
      const failed = await uploadProjectDocuments(projectId, type, files, errorMessage)
      const added = files.length - failed.length
      if (added > 0) {
        toast(added === 1 ? 'Document added' : `${added} documents added`)
        onSaved()
      }
      if (failed.length === 0) {
        setFiles([])
        onClose()
      } else {
        // Keep only what failed, so Add document can be pressed again for them.
        setFiles(files.filter((f) => failed.some((x) => x.name === f.name)))
        setProblem(failed.map((f) => `${f.name}: ${f.why}`).join(' '))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      closeOnBackdrop={!busy}
      open={open}
      onClose={onClose}
      title="Add document"
      subtitle="Kept with the project for the whole sales team."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={files.length === 0 || busy}
            onClick={() => void save()}
          >
            {busy ? 'Uploading…' : 'Add document'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Document type" required>
          <Select
            options={DOCUMENT_TYPES}
            value={type}
            onChange={(e) => setType(e.target.value as DocumentType)}
          />
        </FormField>
        <FileDrop
          accept="application/pdf,image/png,image/jpeg"
          label="Drop files here or click to choose"
          hint={`PDF, PNG or JPEG, up to 10 MB each, ${PROJECT_FILE_MAX_COUNT} at a time`}
          onFiles={pick}
        />
        {files.length > 0 && (
          <ul aria-label="Chosen files" className="flex flex-col gap-2">
            {files.map((f) => (
              <ChosenFile
                key={f.name}
                file={f}
                onRemove={() => setFiles(files.filter((x) => x !== f))}
              />
            ))}
          </ul>
        )}
        {problem && (
          <p role="alert" className="text-caption text-danger">
            {problem}
          </p>
        )}
      </div>
    </Drawer>
  )
}
