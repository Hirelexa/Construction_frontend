import type { ReactNode } from 'react'
import Text from './Text'
import { cn } from '../utils/cn'

type SectionHeadingProps = {
  children: ReactNode
  className?: string
}

/** Section title such as "Business modules" / "Platform tools". */
export default function SectionHeading({ children, className }: SectionHeadingProps) {
  return (
    <Text as="h2" variant="heading" className={cn('mt-section mb-[10px]', className)}>
      {children}
    </Text>
  )
}
