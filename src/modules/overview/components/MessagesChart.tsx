import { Card, Text } from '@shared/components'
import { cn } from '@shared/utils/cn'
import { messageBars } from '../data'

export default function MessagesChart() {
  return (
    <Card>
      <Text as="h3" variant="subheading" className="leading-[21px]">
        Messages, last 7 days
      </Text>
      <div className="flex items-end gap-[11px] h-[112px] mt-[14px]">
        {messageBars.map((height, i) => (
          <div
            key={i}
            style={{ height }}
            className={cn(
              'flex-1 rounded-[3px]',
              i === messageBars.length - 1 ? 'bg-brand-dark' : 'bg-brand-light',
            )}
          />
        ))}
      </div>
    </Card>
  )
}
