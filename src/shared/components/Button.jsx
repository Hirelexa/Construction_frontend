import { cn } from '../utils/cn'

const variants = {
  outline: 'bg-surface border border-line-button text-ink',
  primary: 'bg-brand border border-brand text-white font-semibold',
}

const sizes = {
  md: 'h-[38px] px-[17px]',
  lg: 'h-[40px] px-[17px]',
  xl: 'h-[42px] px-[20px] text-input',
}

/** The one button used everywhere. Change look here, not per page. */
export default function Button({ variant = 'outline', size = 'md', className, children, ...props }) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center justify-center rounded-control text-button cursor-default',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
