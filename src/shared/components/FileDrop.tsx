import { useRef, useState } from 'react'
import { UploadCloud } from 'lucide-react'
import { cn } from '../utils/cn'

type FileDropProps = {
  onFiles: (files: File[]) => void
  accept?: string
  multiple?: boolean
  label?: string
  hint?: string
  className?: string
}

/** Click or drag-and-drop file picker. The mock layer only keeps file names and sizes. */
export default function FileDrop({
  onFiles,
  accept,
  multiple = true,
  label = 'Drop files here or click to upload',
  hint,
  className,
}: FileDropProps) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const take = (list: FileList | null) => {
    if (list && list.length) onFiles(Array.from(list))
  }
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={label}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        take(e.dataTransfer.files)
      }}
      className={cn(
        'flex cursor-pointer flex-col items-center gap-1 rounded-card border border-dashed px-4 py-6 text-center',
        over ? 'border-brand bg-pale' : 'border-line-input bg-surface',
        className,
      )}
    >
      <UploadCloud size={20} className="text-brand" aria-hidden="true" />
      <span className="text-body text-foreground-ink">{label}</span>
      {hint && <span className="text-caption text-foreground-muted">{hint}</span>}
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        data-testid="file-input"
        onChange={(e) => {
          take(e.target.files)
          e.target.value = ''
        }}
      />
    </div>
  )
}
