import type { KeyboardEvent, MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, StatusTag, Text } from '@shared/components'

type ModuleCardProps = {
  name: string
  tag: string
  desc: string
  count: number
  /** when set, the whole card navigates here */
  to?: string
}

export default function ModuleCard({ name, tag, desc, count, to }: ModuleCardProps) {
  const navigate = useNavigate()
  const link = to
    ? {
        role: 'link',
        tabIndex: 0,
        'aria-label': name.replaceAll('\n', ' '),
        onClick: () => navigate(to),
        onKeyDown: (e: KeyboardEvent) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            navigate(to)
          }
        },
      }
    : {}
  const stop = (e: MouseEvent) => e.stopPropagation()
  return (
    <Card
      {...link}
      className={`flex h-full flex-col ${to ? 'cursor-pointer transition-colors hover:border-brand focus-visible:border-brand' : ''}`}
    >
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
      <div className="mt-auto flex gap-[8px] pt-[12px]">
        <Button onClick={stop}>Configure</Button>
        <Button onClick={stop}>Roles</Button>
      </div>
    </Card>
  )
}
