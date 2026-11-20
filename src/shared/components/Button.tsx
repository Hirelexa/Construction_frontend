import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../utils/cn'

const variants = {
  outline:
    'bg-surface border border-line-button text-foreground-ink shadow-xs hover:bg-hover hover:border-brand-light active:bg-pale',
  primary:
    'bg-brand border border-brand text-white font-semibold shadow-xs hover:bg-brand-dark hover:border-brand-dark active:translate-y-px',
  ghost:
    'border border-transparent bg-transparent text-foreground-body hover:bg-hover hover:text-foreground-ink active:bg-pale',
  danger:
    'bg-surface border border-danger/40 text-danger hover:bg-danger-soft hover:border-danger active:bg-danger-soft',
  disabled:
    'opacity-50 cursor-not-allowed bg-surface border border-line-input text-foreground-muted',
}

const sizes = {
  sm: 'h-[32px] px-[12px] text-caption',
  md: 'h-[38px] px-[16px]',
  lg: 'h-[40px] px-[18px]',
  xl: 'h-[42px] px-[20px] text-input',
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variants
  size?: keyof typeof sizes
}

/** The one button used everywhere. Change look here, not per page. */
export default function Button({
  variant = 'outline',
  size = 'md',
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-control text-button select-none',
        'transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35 focus-visible:ring-offset-1',
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:bg-surface disabled:border-line-input disabled:text-foreground-muted',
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
