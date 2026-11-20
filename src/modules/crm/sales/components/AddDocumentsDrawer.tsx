import { useState } from 'react'
import { Button, Drawer, FormField, MultiSelect, useToast } from '@shared/components'
import { ACCEPTED_EXT, CURRENT_USER_ID, DOCUMENT_TYPES, MAX_FILES } from '../constants'
import { addProjectDocuments, validateFiles, type FileMeta } from '../services/documentService'
import { useDb } from '../store'
import type { DocumentType } from '../types'

type Props = {
  open: boolean
  onClose: () => void
  /** project documents need a type; lead documents do not */
  withType?: boolean
  onUpload?: (files: FileMeta[]) => void
  title?: string
}

export default function AddDocumentsDrawer(props: Props) {
  return props.open ? <Form {...props} /> : null
}

function Form({ onClose, withType = true, onUpload, title = 'Add Documents' }: Props) {
  const db = useDb()
  const toast = useToast()
  const [type, setType] = useState<string[]>([])
  const [files, setFiles] = useState<FileMeta[]>([])
  const [visibility, setVisibility] = useState<string[]>([])
  const error = validateFiles(files)
  const ready = (!withType || type.length > 0) && files.length > 0 && !error

  return (
    <Drawer
      open
      title={title}
      subtitle="Upload files and choose who can see them."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!ready}
            onClick={() => {
              if (onUpload) onUpload(files)
              else addProjectDocuments(CURRENT_USER_ID, type[0] as DocumentType, files, visibility)
              toast(`${files.length} document${files.length > 1 ? 's' : ''} uploaded`)
              onClose()
            }}
          >
            Upload
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {withType && (
          <FormField label="Document type" required>
            <MultiSelect
              single
              options={DOCUMENT_TYPES}
              value={type}
              onChange={setType}
              searchPlaceholder="Search document type"
            />
          </FormField>
        )}
        <FormField label="Files" required error={error}>
          <div className="rounded-control border border-dashed border-line-input p-4 text-center text-desc text-foreground-muted">
            <label className="cursor-pointer font-semibold text-brand">
              Upload a file
              <input
                type="file"
                multiple
                className="sr-only"
                aria-label="Upload a file"
                onChange={(e) =>
                  setFiles(
                    Array.from(e.target.files ?? []).map((f) => ({ name: f.name, size: f.size })),
                  )
                }
              />
            </label>
            <p>{ACCEPTED_EXT.map((x) => x.toUpperCase()).join(', ')} up to 20 MB</p>
            <p>Up to {MAX_FILES} files at a time.</p>
          </div>
          {files.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1">
              {files.map((f) => (
                <li key={f.name} className="flex items-center justify-between text-body">
                  {f.name}
                  <button
                    type="button"
                    aria-label={`Remove ${f.name}`}
                    onClick={() => setFiles(files.filter((x) => x !== f))}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </FormField>
        {withType && (
          <FormField label="Visibility">
            <MultiSelect
              options={db.users.map((u) => u.name)}
              value={visibility}
              onChange={setVisibility}
              searchPlaceholder="Search users"
            />
          </FormField>
        )}
      </div>
    </Drawer>
  )
}
