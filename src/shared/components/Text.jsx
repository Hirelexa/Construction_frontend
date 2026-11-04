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
  ink: 'text-ink',
  body: 'text-body',
  muted: 'text-muted',
  brand: 'text-brand',
  danger: 'text-danger',
  warning: 'text-warning',
  white: 'text-white',
}

/** Typography primitive: <Text as="h2" variant="heading">Title</Text> */
export default function Text({ as: Tag = 'p', variant = 'body', tone = 'ink', className, children, ...props }) {
  return (
    <Tag className={cn(variants[variant], tones[tone], className)} {...props}>
      {children}
    </Tag>
  )
}
