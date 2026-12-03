import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Badge, SearchField, Text, type BadgeTone } from '@shared/components'
import { cn } from '@shared/utils/cn'
import type { LucideIcon } from 'lucide-react'
import { highlight, rank, tokenize, type Searchable } from '../search'

export type SearchGroup = 'Modules' | 'Pages' | 'Projects' | 'Administration'

export type SearchItem = Searchable & {
  id: string
  group: SearchGroup
  icon: LucideIcon
  /** A small label on the right, such as a project's status. */
  tag?: { label: string; tone: BadgeTone }
  /** What choosing the result does. */
  run: () => void
}

const GROUP_ORDER: readonly SearchGroup[] = ['Modules', 'Pages', 'Projects', 'Administration']
/** The most results shown for one group; the rest are reached by typing more. */
const PER_GROUP = 5

function Marked({ text, tokens }: { text: string; tokens: readonly string[] }) {
  return (
    <>
      {highlight(text, tokens).map((part, i) =>
        part.match ? (
          <mark key={i} className="rounded-[3px] bg-brand/15 px-[1px] text-inherit">
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  )
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

/**
 * Find a module, project or administration tool from one box. Results are grouped and ranked,
 * the matching letters are marked, and the keyboard does everything: arrows to move, Enter to go,
 * Escape to close, and `/` or Ctrl+K from anywhere on the page to start.
 */
export default function OverviewSearch({ items }: { items: readonly SearchItem[] }) {
  const listId = useId()
  const root = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [active, setActive] = useState(0)

  const tokens = useMemo(() => tokenize(query), [query])

  // Every match, best first, then cut to a few per group and laid out group by group.
  const { groups, flat, hidden } = useMemo(() => {
    const matches = rank(items, query)
    const found = GROUP_ORDER.map((name) => ({
      name,
      all: matches.filter((m) => m.group === name),
    })).filter((g) => g.all.length > 0)
    const groups = found.map((g) => ({ name: g.name, results: g.all.slice(0, PER_GROUP) }))
    return {
      groups,
      flat: groups.flatMap((g) => g.results),
      hidden: found.reduce((sum, g) => sum + Math.max(0, g.all.length - PER_GROUP), 0),
    }
  }, [items, query])

  const open = focused && !dismissed && tokens.length > 0
  const current = flat.length === 0 ? 0 : Math.min(active, flat.length - 1)
  const optionId = (i: number) => `${listId}-option-${i}`

  const input = () => root.current?.querySelector('input') ?? null

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const slash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping(e.target)
      const palette = e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)
      if (!slash && !palette) return
      e.preventDefault()
      input()?.focus()
      input()?.select()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Keep the highlighted result in view as the arrows move through a long list.
  useEffect(() => {
    if (open) {
      document.getElementById(`${listId}-option-${current}`)?.scrollIntoView?.({ block: 'nearest' })
    }
  }, [open, current, listId])

  const choose = (item: SearchItem) => {
    setQuery('')
    setDismissed(false)
    setActive(0)
    input()?.blur()
    item.run()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (tokens.length === 0) return
      e.preventDefault()
      if (dismissed) {
        setDismissed(false)
        return
      }
      if (flat.length === 0) return
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((current + step + flat.length) % flat.length)
    } else if (e.key === 'Enter') {
      if (open && flat[current]) {
        e.preventDefault()
        choose(flat[current])
      }
    } else if (e.key === 'Escape') {
      // First Escape closes the results; a second one empties the box.
      if (open) setDismissed(true)
      else if (query !== '') setQuery('')
      else input()?.blur()
    }
  }

  return (
    <div
      ref={root}
      className="relative w-full sm:w-[340px]"
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false)
      }}
    >
      <SearchField
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setDismissed(false)
          setActive(0)
        }}
        onClear={() => {
          setQuery('')
          setDismissed(false)
        }}
        onKeyDown={onKeyDown}
        placeholder="Search modules, projects, tools"
        aria-label="Search modules and tools"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && flat.length > 0 ? optionId(current) : undefined}
        autoComplete="off"
        spellCheck={false}
        className="sm:w-full"
      />
      {!focused && query === '' && (
        <kbd
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-[6px] border border-line-input bg-neutral-soft px-[6px] py-[1px] text-tag text-foreground-muted sm:block"
        >
          /
        </kbd>
      )}

      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label="Search results"
          className="absolute top-full right-0 z-30 mt-2 w-full overflow-hidden rounded-card border border-line bg-surface shadow-[0_18px_40px_-16px_rgb(16_40_34/0.32)] sm:w-[460px] sm:max-w-[calc(100vw-2rem)]"
        >
          {flat.length === 0 ? (
            <div className="px-4 py-6 text-center">
              <Text variant="subheading">No results for &ldquo;{query.trim()}&rdquo;</Text>
              <Text variant="caption" tone="muted" className="mt-1">
                Try a module such as CRM, a page such as Biometrics, a project name or city, or a
                tool such as Audit log.
              </Text>
            </div>
          ) : (
            <div className="thin-scroll max-h-[420px] overflow-y-auto py-1">
              {groups.map((group) => (
                <div key={group.name} role="group" aria-label={group.name}>
                  <p className="px-4 pt-2 pb-1 text-eyebrow font-semibold tracking-[0.06em] text-foreground-muted uppercase">
                    {group.name}
                  </p>
                  {group.results.map((item) => {
                    const index = flat.indexOf(item)
                    const Icon = item.icon
                    return (
                      <div
                        key={item.id}
                        id={optionId(index)}
                        role="option"
                        // The highlighted letters sit in <mark> elements, which some assistive
                        // technology leaves out of a name built from content, so say it outright.
                        aria-label={[item.title, item.subtitle, item.tag?.label]
                          .filter(Boolean)
                          .join(', ')}
                        aria-selected={index === current}
                        // Keep focus in the box so choosing never closes the list before it registers.
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => choose(item)}
                        onMouseMove={() => index !== current && setActive(index)}
                        className={cn(
                          'mx-1 flex cursor-pointer items-center gap-3 rounded-control px-3 py-2',
                          index === current ? 'bg-hover' : 'bg-transparent',
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] bg-pale text-brand"
                        >
                          <Icon size={15} strokeWidth={1.9} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-desc font-semibold text-foreground-ink">
                            <Marked text={item.title} tokens={tokens} />
                          </span>
                          {item.subtitle && (
                            <span className="block truncate text-caption text-foreground-muted">
                              <Marked text={item.subtitle} tokens={tokens} />
                            </span>
                          )}
                        </span>
                        {item.tag && <Badge tone={item.tag.tone}>{item.tag.label}</Badge>}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between gap-3 border-t border-line bg-neutral-soft/50 px-4 py-2 text-caption text-foreground-muted">
            <span>
              {flat.length === 0
                ? 'Nothing matches'
                : `${flat.length} result${flat.length === 1 ? '' : 's'}${hidden > 0 ? `, ${hidden} more: keep typing to narrow down` : ''}`}
            </span>
            <span className="hidden sm:inline" aria-hidden="true">
              ↑↓ move · Enter open · Esc close
            </span>
          </div>
        </div>
      )}
      <p role="status" className="sr-only">
        {open ? (flat.length === 0 ? 'No results' : `${flat.length} results`) : ''}
      </p>
    </div>
  )
}
