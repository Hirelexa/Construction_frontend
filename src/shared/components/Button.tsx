import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../utils/cn'

const variants = {
  outline: 'bg-surface border border-line-button text-foreground-ink hover:bg-hover',
  primary: 'bg-brand border border-brand text-white font-semibold hover:bg-brand-dark',
  disabled:
    'opacity-50 cursor-not-allowed bg-surface border border-line-input text-foreground-muted',
}

const sizes = {
  md: 'h-[32px] px-[12px] gap-[6px]',
  lg: 'h-[32px] px-[12px] gap-[6px]',
  xl: 'h-[32px] px-[12px] gap-[6px]',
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
        'inline-flex items-center justify-center rounded-control text-button cursor-pointer',
        'disabled:cursor-not-allowed disabled:border-[#9CA3AF] disabled:bg-[#9CA3AF] disabled:text-[#F9FAFB]',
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
