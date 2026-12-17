import { Checkbox } from '@shared/components'
import type { Signature } from '@shared/branding/signature'

type Props = {
  signature: Signature | null
  checked: boolean
  onChange: (checked: boolean) => void
}

/** Whether the document goes out signed, or where to add a signature when there is none yet. */
export default function SignatureToggle({ signature, checked, onChange }: Props) {
  if (!signature) {
    return (
      <p className="text-caption text-foreground-muted">
        No signature yet. An administrator can add one on the Organization page.
      </p>
    )
  }
  return (
    <Checkbox
      label="Add signature to Word and PDF"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
    />
  )
}
