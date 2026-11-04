import { Card, Text } from '@shared/components'

export default function StatCard({ label, value }) {
  return (
    <Card padded={false} className="px-[18px] py-[16px] h-[91px]">
      <Text variant="body" tone="body" className="text-input">
        {label}
      </Text>
      <Text variant="stat" className="mt-[1px]">
        {value}
      </Text>
    </Card>
  )
}
