import { useRef, type InputHTMLAttributes } from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '../utils/cn'

type SearchFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  onClear?: () => void
}

export default function SearchField({
  placeholder,
  className,
  readOnly,
  value,
  onClear,
  onChange,
  ...props
}: SearchFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const isReadOnly = readOnly ?? !onChange
  const hasValue = typeof value === 'string' ? value.length > 0 : Boolean(value)

  const handleClear = () => {
    if (onClear) {
      onClear()
      inputRef.current?.focus()
      return
    }
    const input = inputRef.current
    if (!input) return
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setter?.call(input, '')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.focus()
  }

  return (
    <div
      className={cn(
        'relative flex h-[42px] w-full items-center rounded-control border border-line-input bg-surface sm:w-[260px]',
        'transition-colors focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20',
        className,
      )}
    >
      <Search
        size={16}
        aria-hidden="true"
        className="pointer-events-none ml-3 shrink-0 text-foreground-muted"
      />
      <input
        ref={inputRef}
        readOnly={isReadOnly}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={cn(
          'h-full min-w-0 flex-1 bg-transparent pl-2.5 text-input text-foreground-ink placeholder:text-foreground-muted outline-none',
          hasValue && !isReadOnly ? 'pr-9' : 'pr-3.5',
        )}
        {...props}
      />
      {hasValue && !isReadOnly && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          title="Clear"
          className="absolute right-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-foreground-muted transition-colors hover:bg-hover hover:text-foreground-ink"
        >
          <X size={14} />
        </button>
      )}
    </div>
  )
}
