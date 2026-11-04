import { Button, Card, Text } from '@shared/components'

export default function ToolCard({ name, desc }) {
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
