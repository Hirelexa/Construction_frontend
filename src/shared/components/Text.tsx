import { createElement, type HTMLAttributes } from 'react'
import { cn } from '../utils/cn'

// variant -> font size / line height / weight (defined in styles/theme.css)
const variants = {
  title: 'text-title',
  stat: 'text-stat',
  heading: 'text-heading',
  cardTitle: 'text-card-title',
  subheading: 'text-subheading',
  body: 'text-body',
  desc: 'text-desc',
  caption: 'text-caption',
  label: 'text-label',
  tag: 'text-tag',
}

// tone -> colour
const tones = {
  ink: 'text-foreground-ink',
  body: 'text-foreground-body',
  muted: 'text-foreground-muted',
  brand: 'text-brand',
  danger: 'text-danger',
  warning: 'text-warning',
  white: 'text-white',
}

export type TextVariant = keyof typeof variants
export type TextTone = keyof typeof tones

type TextProps = HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'h1' | 'h2' | 'h3' | 'label' | 'p' | 'span' | 'strong'
  variant?: TextVariant
  tone?: TextTone
}

/** Typography primitive: <Text as="h2" variant="heading">Title</Text> */
export default function Text({
  as = 'p',
  variant = 'body',
  tone = 'ink',
  className,
  children,
  ...props
}: TextProps) {
  return createElement(
    as,
    { ...props, className: cn(variants[variant], tones[tone], className) },
    children,
  )
}
