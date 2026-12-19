import { Checkbox } from '@shared/components'
import type { Signature } from './signature'

type Props = {
  signature: Pick<Signature, 'name'> | null
  checked: boolean
  onChange: (checked: boolean) => void
  label?: string
}

/** Whether the document goes out signed, or where to add a signature when there is none yet. */
export default function SignatureToggle({
  signature,
  checked,
  onChange,
  label = 'Add signature to Word and PDF',
}: Props) {
  if (!signature) {
    return (
      <p className="text-caption text-foreground-muted">
        No signature yet. An administrator can add one on the Organization page.
      </p>
    )
  }
  return <Checkbox label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />
}
