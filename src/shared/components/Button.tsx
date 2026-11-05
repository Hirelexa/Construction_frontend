import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../utils/cn'

const variants = {
  outline: 'bg-surface border border-line-button text-foreground-ink',
  primary: 'bg-brand border border-brand text-white font-semibold',
  disabled:
    'opacity-50 cursor-not-allowed bg-surface border border-line-input text-foreground-muted',
}

const sizes = {
  md: 'h-[38px] px-[17px]',
  lg: 'h-[40px] px-[17px]',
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
        'inline-flex items-center justify-center rounded-control text-button cursor-default',
        'disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-surface disabled:border-line-input disabled:text-foreground-muted',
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
