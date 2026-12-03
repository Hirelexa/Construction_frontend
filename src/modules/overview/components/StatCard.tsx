import { Link } from 'react-router-dom'
import { Card, Text } from '@shared/components'
import { cn } from '@shared/utils/cn'

type StatCardProps = {
  label: string
  value: string
  to?: string
}

export default function StatCard({ label, value, to }: StatCardProps) {
  const card = (
    <Card
      padded={false}
      className={cn(
        'px-card py-grid h-[91px]',
        to && 'transition-colors hover:border-brand focus-visible:border-brand',
      )}
    >
      <Text variant="body" tone="body" className="text-input">
        {label}
      </Text>
      <Text variant="stat" className="mt-[1px]">
        {value}
      </Text>
    </Card>
  )
  if (!to) return card
  return (
    <Link
      to={to}
      aria-label={`${label}: ${value}`}
      className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35"
    >
      {card}
    </Link>
  )
}
