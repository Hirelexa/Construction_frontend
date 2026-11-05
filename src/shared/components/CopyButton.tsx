import { Copy } from 'lucide-react'
import { useToast } from './Toast'

export default function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const toast = useToast()
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => {
        void navigator.clipboard?.writeText(value)
        toast('Copied')
      }}
    >
      <Copy size={14} />
    </button>
  )
}
