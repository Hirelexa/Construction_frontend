import { Card, Text } from '@shared/components'

type StatCardProps = {
  label: string
  value: string
}

export default function StatCard({ label, value }: StatCardProps) {
  return (
    <Card padded={false} className="px-card py-grid h-[91px]">
      <Text variant="body" tone="body" className="text-input">
        {label}
      </Text>
      <Text variant="stat" className="mt-[1px]">
        {value}
      </Text>
    </Card>
  )
}
