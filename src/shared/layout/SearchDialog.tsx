import { useEffect, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { isModuleEnabled } from '../auth/access'
import { useSession } from '../auth/session'
import { Input, Modal } from '../components'
import { useProject } from '../project/project'
import { cn } from '../utils/cn'
import Highlight from '../search/Highlight'
import { isSearchable, searchAll, type SearchGroup } from '../search/searchApi'
import { linkFor, tagFor } from '../search/searchLinks'
import { PAGES } from './pages'

const DEBOUNCE_MS = 250
const EMPTY_PAGES = 8

type Row = { key: string; title: string; detail: string | null; tag: string; to: string }
type Section = { key: string; label: string; rows: Row[]; start: number }
/** What the server answered for one query: its groups, or null when the request failed. */
type Settled = { key: string; groups: SearchGroup[] | null }

/** Page shortcuts: the first few when nothing is typed, otherwise the ones whose name matches. */
function pageRows(text: string, open: (to: string) => boolean): Row[] {
  const needle = text.toLowerCase()
  const pages = PAGES.filter(([label, to]) => open(to) && label.toLowerCase().includes(needle))
  return (needle ? pages : pages.slice(0, EMPTY_PAGES)).map(([label, to]) => ({
    key: `page:${to}`,
    title: label,
    detail: null,
    tag: 'Page',
    to,
  }))
}

/** The server's groups as rows. A group of a kind this app cannot open is left out. */
function serverRows(groups: SearchGroup[]): { key: string; label: string; rows: Row[] }[] {
  const out: { key: string; label: string; rows: Row[] }[] = []
  for (const group of groups) {
    const rows: Row[] = []
    for (const hit of Array.isArray(group.items) ? group.items : []) {
      const to = linkFor(group.kind, hit)
      if (to) {
        rows.push({
          key: `${group.kind}:${hit.id}`,
          title: hit.title,
          detail: hit.detail,
          tag: tagFor(group.kind, group.label),
          to,
        })
      }
    }
    if (rows.length > 0) out.push({ key: group.kind, label: group.label, rows })
  }
  return out
}

const optionId = (i: number) => `search-option-${i}`

/** Ctrl+K dialog: page shortcuts plus a search over the leads, buyers, units, ... the server holds. */
export default function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const [settled, setSettled] = useState<Settled | null>(null)
  const navigate = useNavigate()
  const projectId = useProject().id
  const session = useSession()
  // A page of a module this person cannot open is not offered.
  const pageOpen = (to: string) =>
    !session ||
    (to.startsWith('/hrms')
      ? isModuleEnabled(session, 'hrms')
      : !to.startsWith('/crm') || isModuleEnabled(session, 'crm'))

  const text = q.trim()
  const asking = isSearchable(text)
  const key = `${projectId}\n${text}`

  useEffect(() => {
    if (!open || !asking) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      searchAll(text, projectId, controller.signal).then(
        (response) => {
          if (!controller.signal.aborted) setSettled({ key, groups: response?.groups ?? [] })
        },
        () => {
          // A search that cannot be answered (an older server, no network) must never break the dialog.
          if (!controller.signal.aborted) setSettled({ key, groups: null })
        },
      )
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [open, asking, text, projectId, key])

  const answered = settled?.key === key
  const loading = asking && !answered
  const failed = asking && answered && settled.groups === null
  const found = asking && answered && settled.groups ? serverRows(settled.groups) : []

  const sections: Section[] = []
  let count = 0
  for (const s of [{ key: 'pages', label: 'Pages', rows: pageRows(text, pageOpen) }, ...found]) {
    if (s.rows.length === 0) continue
    sections.push({ ...s, start: count })
    count += s.rows.length
  }
  const flat = sections.flatMap((s) => s.rows)
  const current = flat.length === 0 ? -1 : Math.min(active, flat.length - 1)
  const noResults = flat.length === 0 && !loading && !failed

  useEffect(() => {
    document.getElementById(optionId(current))?.scrollIntoView?.({ block: 'nearest' })
  }, [current])

  const go = (to: string) => {
    onClose()
    setQ('')
    setActive(0)
    navigate(to)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (flat.length === 0) return
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((Math.max(current, 0) + step + flat.length) % flat.length)
    } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      const row = flat[Math.max(current, 0)]
      if (row) {
        e.preventDefault()
        go(row.to)
      }
    }
  }

  return (
    <Modal open={open} title="Search or jump to" onClose={onClose}>
      <Input
        autoFocus
        aria-label="Search"
        aria-controls="search-results"
        aria-activedescendant={current >= 0 ? optionId(current) : undefined}
        placeholder="Search leads, buyers, units, bookings, invoices or pages"
        maxLength={100}
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setActive(0)
        }}
        onKeyDown={onKeyDown}
      />
      {flat.length > 0 && (
        <div id="search-results" role="listbox" aria-label="Search results" className="mt-3">
          {sections.map((s) => (
            <div key={s.key} role="group" aria-labelledby={`search-group-${s.key}`}>
              <div
                id={`search-group-${s.key}`}
                className="px-3 pt-2 pb-1 text-eyebrow uppercase text-foreground-muted"
              >
                {s.label}
              </div>
              {s.rows.map((r, i) => {
                const n = s.start + i
                const selected = n === current
                return (
                  <div
                    key={r.key}
                    id={optionId(n)}
                    role="option"
                    aria-selected={selected}
                    onClick={() => go(r.to)}
                    onMouseMove={() => !selected && setActive(n)}
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-3 rounded-control px-3 py-2 text-body',
                      selected ? 'bg-info-soft' : 'hover:bg-hover',
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-foreground-ink">
                        <Highlight text={r.title} query={text} />
                      </span>
                      {r.detail && (
                        <span className="block truncate text-caption text-foreground-muted">
                          {r.detail}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 rounded-full bg-neutral-soft px-2 py-[1px] text-tag text-foreground-muted">
                      {r.tag}
                    </span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}
      {loading && (
        <p role="status" className="mt-3 px-3 py-2 text-body text-foreground-muted">
          Searching…
        </p>
      )}
      {failed && (
        <p role="status" className="mt-3 px-3 py-2 text-caption text-foreground-muted">
          Search is unavailable right now
        </p>
      )}
      {noResults && (
        <p role="status" className="mt-3 px-3 py-2 text-body text-foreground-muted">
          {`No results for "${text}"`}
        </p>
      )}
    </Modal>
  )
}
