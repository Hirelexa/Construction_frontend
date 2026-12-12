import { FormField, Input } from '@shared/components'
import { digitsOnly, mobileError, type Mobile } from './mobile'

/** A 10 digit mobile number with its country code shown as a fixed prefix (+91 by default). */
export default function MobileField({
  value,
  onChange,
  label = 'Mobile',
  ariaLabel = 'Mobile number',
}: {
  value: Mobile
  onChange: (next: Mobile) => void
  label?: string
  ariaLabel?: string
}) {
  return (
    <FormField label={label} error={mobileError(value)}>
      <div className="flex items-stretch">
        <span
          aria-hidden="true"
          className="flex items-center rounded-l-control border border-r-0 border-line-input bg-canvas px-3 text-input text-foreground-muted"
        >
          +{value.code}
        </span>
        <Input
          aria-label={ariaLabel}
          className="rounded-l-none!"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="10 digit number"
          maxLength={10}
          value={value.number}
          onChange={(e) => onChange({ ...value, number: digitsOnly(e.target.value, 10) })}
        />
      </div>
    </FormField>
  )
}
