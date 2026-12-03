import type { KeyboardEvent, MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, StatusTag, Text } from '@shared/components'
import type { ModuleStatusTag } from '../data'

type ModuleCardProps = {
  name: string
  tag: ModuleStatusTag | string
  desc: string
  count?: number
  /** when set, the whole card navigates here */
  to?: string
  /** optional override for the status subtitle */
  companyLabel?: string
  onConfigure?: () => void
  onRoles?: () => void
  configureDisabled?: boolean
  rolesDisabled?: boolean
}

export default function ModuleCard({
  name,
  tag,
  desc,
  count,
  to,
  companyLabel,
  onConfigure,
  onRoles,
  configureDisabled = false,
  rolesDisabled = false,
}: ModuleCardProps) {
  const navigate = useNavigate()
  const link = to
    ? {
        role: 'link',
        tabIndex: 0,
        'aria-label': name.replaceAll('\n', ' '),
        className: 'cursor-pointer transition-colors hover:border-brand focus-visible:border-brand',
        onClick: () => navigate(to),
        onKeyDown: (e: KeyboardEvent) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            navigate(to)
          }
        },
      }
    : {}
  const stopAnd = (cb?: () => void) => (e: MouseEvent) => {
    e.stopPropagation()
    cb?.()
  }
  const isOff = tag === 'Module off'
  return (
    <Card {...link}>
      <div className="flex items-start justify-between gap-2">
        <Text as="h3" variant="cardTitle" className="min-w-0 flex-1 whitespace-pre-line">
          {name}
        </Text>
        <StatusTag className={isOff ? 'text-foreground-muted' : undefined}>{tag}</StatusTag>
      </div>
      <Text variant="desc" tone="muted" className="mt-[14px] whitespace-pre-line">
        {desc}
      </Text>
      <Text variant="body" tone="body" className="mt-[14px]">
        {companyLabel ?? (count !== undefined ? `${count} active` : 'Status unavailable')}
      </Text>
      <div className="mt-[12px] flex gap-[8px]">
        <Button
          onClick={stopAnd(onConfigure)}
          disabled={configureDisabled}
          title={configureDisabled ? 'Module off' : undefined}
        >
          Configure
        </Button>
        <Button
          onClick={stopAnd(onRoles)}
          disabled={rolesDisabled}
          title={rolesDisabled ? 'Module off' : undefined}
        >
          Roles
        </Button>
      </div>
    </Card>
  )
}
