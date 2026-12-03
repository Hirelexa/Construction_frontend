import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Card, IconTile, Text } from '@shared/components'
import { TOOL_GROUPS, type ToolDefinition } from '../data'
import { toolIcon } from '../toolIcons'

/**
 * The organization's administration tools, grouped by what they are for. They sit in one panel so
 * they stay out of the way of the business modules above.
 */
export default function AdminGovernance({ tools }: { tools: readonly ToolDefinition[] }) {
  const groups = TOOL_GROUPS.map((g) => ({
    ...g,
    tools: tools.filter((t) => t.group === g.id),
  })).filter((g) => g.tools.length > 0)

  if (groups.length === 0) {
    return (
      <Card>
        <Text variant="body" tone="muted">
          No administration tools match.
        </Text>
      </Card>
    )
  }
  return (
    <Card padded={false} className="overflow-hidden">
      <div className="grid grid-cols-1 gap-px bg-line/70 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((g) => (
          <div key={g.id} className="flex flex-col gap-1 bg-surface p-[14px]">
            <div className="px-2">
              <Text as="h3" variant="subheading">
                {g.label}
              </Text>
              <Text variant="caption" tone="muted">
                {g.blurb}
              </Text>
            </div>
            <ul className="mt-1 flex flex-col">
              {g.tools.map((t) => (
                <li key={t.name}>
                  <Link
                    to={t.to}
                    className="group flex items-center gap-3 rounded-control px-2 py-[7px] transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35"
                  >
                    <IconTile icon={toolIcon(t.name)} size="md" tone="slate" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-desc font-semibold text-foreground-ink">
                        {t.name}
                      </span>
                      <span
                        className="block truncate text-caption text-foreground-muted"
                        title={t.desc}
                      >
                        {t.desc}
                      </span>
                    </span>
                    <ChevronRight
                      size={15}
                      aria-hidden="true"
                      className="shrink-0 text-foreground-off transition-transform group-hover:translate-x-[2px] group-hover:text-brand"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  )
}
