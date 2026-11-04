import { Button, Card, Text } from '@shared/components'

type ToolCardProps = {
  name: string
  desc: string
}

export default function ToolCard({ name, desc }: ToolCardProps) {
  return (
    <Card>
      <Text as="h3" variant="subheading">
        {name}
      </Text>
      <Text variant="caption" tone="muted" className="mt-[6px] whitespace-pre-line">
        {desc}
      </Text>
      <div className="mt-[16px]">
        <Button size="lg">Open</Button>
      </div>
    </Card>
  )
}
