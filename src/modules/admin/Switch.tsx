import { cn } from '@shared/utils/cn'

type SwitchProps = {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
}

/** On/off toggle. The label is for screen readers; show visible text next to it. */
export default function Switch({ checked, onChange, label, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-[22px] w-[40px] shrink-0 rounded-full transition-colors',
        checked ? 'bg-brand' : 'bg-line-input',
        disabled && 'cursor-not-allowed opacity-50',
      )}
    >
      <span
        className={cn(
          'absolute top-[2px] left-[2px] h-[18px] w-[18px] rounded-full bg-surface shadow transition-transform',
          checked && 'translate-x-[18px]',
        )}
      />
    </button>
  )
}
