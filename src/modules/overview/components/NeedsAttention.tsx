import { Link } from 'react-router-dom'
import { CircleCheck, ChevronRight } from 'lucide-react'
import { Card, Text } from '@shared/components'
import { cn } from '@shared/utils/cn'
import type { AttentionItem, AttentionTone } from '../data'

const DOT: Record<AttentionTone, string> = {
  danger: 'bg-danger',
  warning: 'bg-warning',
  ink: 'bg-foreground-off',
}
const VALUE: Record<AttentionTone, string> = {
  danger: 'text-danger',
  warning: 'text-warning',
  ink: 'text-foreground-ink',
}

function Row({ item }: { item: AttentionItem }) {
  const body = (
    <>
      <span
        aria-hidden="true"
        className={cn('h-[8px] w-[8px] shrink-0 rounded-full', DOT[item.tone])}
      />
      <span className="min-w-0 flex-1 truncate text-desc text-foreground-body">{item.label}</span>
      <span className={cn('text-desc font-semibold tabular-nums', VALUE[item.tone])}>
        {item.count}
      </span>
      {item.to && (
        <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-foreground-off" />
      )}
    </>
  )
  const base = 'flex items-center gap-2 rounded-control px-2 py-[7px]'
  return item.to ? (
    <Link
      to={item.to}
      className={cn(
        base,
        'transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35',
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  )
}

/** What needs a person's eye first: the things that are waiting, each linking to where to act. */
export default function NeedsAttention({ items }: { items: readonly AttentionItem[] }) {
  const waiting = items.filter((i) => i.count > 0 && i.tone !== 'ink').length
  return (
    <Card padded={false} className="h-full p-[10px]">
      {items.length > 0 && (
        <Text
          variant="caption"
          tone={waiting > 0 ? 'warning' : 'muted'}
          className="px-2 pt-2 pb-1 font-medium"
        >
          {waiting > 0 ? `${waiting} waiting` : 'All clear'}
        </Text>
      )}
      {items.length === 0 ? (
        <Text variant="desc" tone="muted" className="flex items-center gap-2 px-2 py-2">
          <CircleCheck size={15} aria-hidden="true" className="text-success" />
          No active workspace alerts right now.
        </Text>
      ) : (
        <div className="flex flex-col">
          {items.map((item) => (
            <Row key={item.key} item={item} />
          ))}
        </div>
      )}
    </Card>
  )
}
