import { Card, Text } from '@shared/components'
import { attention } from '../data'

export default function NeedsAttention() {
  return (
    <Card>
      <Text as="h3" variant="subheading" className="leading-[21px] mb-[6px]">
        Needs attention
      </Text>
      {attention.map(([text, value, tone]) => (
        <div key={text} className="flex justify-between items-center h-[26px]">
          <Text as="span" variant="desc" tone="body">
            {text}
          </Text>
          <Text as="span" variant="desc" tone={tone} className="font-semibold">
            {value}
          </Text>
        </div>
      ))}
    </Card>
  )
}
