import { Button, Card, StatusTag, Text } from '@shared/components'

type ModuleCardProps = {
  name: string
  tag: string
  desc: string
  count: number
}

export default function ModuleCard({ name, tag, desc, count }: ModuleCardProps) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <Text as="h3" variant="cardTitle" className="min-w-0 flex-1 whitespace-pre-line">
          {name}
        </Text>
        <StatusTag>{tag}</StatusTag>
      </div>
      <Text variant="desc" tone="muted" className="mt-[14px] whitespace-pre-line">
        {desc}
      </Text>
      <Text variant="body" tone="body" className="mt-[14px]">
        Enabled for {count} of 12 companies
      </Text>
      <div className="mt-[12px] flex gap-[8px]">
        <Button>Configure</Button>
        <Button>Roles</Button>
      </div>
    </Card>
  )
}
