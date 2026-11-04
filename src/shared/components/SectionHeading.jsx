import Text from './Text'
import { cn } from '../utils/cn'

/** Section title such as "Business modules" / "Platform tools". */
export default function SectionHeading({ children, className }) {
  return (
    <Text as="h2" variant="heading" className={cn('mt-[22px] mb-[10px]', className)}>
      {children}
    </Text>
  )
}
