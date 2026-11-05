import { useEffect, useState } from 'react'
import { cn } from '../utils/cn'

/** Side navigation that highlights the section currently in view and scrolls on click. */
export default function SectionNav({
  sections,
}: {
  sections: readonly { id: string; label: string }[]
}) {
  const [active, setActive] = useState(sections[0]?.id)

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: '-20% 0px -70% 0px' },
    )
    sections.forEach((s) => {
      const el = document.getElementById(s.id)
      if (el) io.observe(el)
    })
    return () => io.disconnect()
  }, [sections])

  return (
    <nav aria-label="Sections" className="sticky top-4 flex flex-col gap-1">
      {sections.map((s) => (
        <button
          key={s.id}
          type="button"
          aria-current={s.id === active ? 'true' : undefined}
          onClick={() => {
            setActive(s.id)
            document.getElementById(s.id)?.scrollIntoView?.({ behavior: 'smooth' })
          }}
          className={cn(
            'rounded-control px-3 py-2 text-left text-body',
            s.id === active
              ? 'bg-sidebar font-semibold text-white'
              : 'text-foreground-body hover:bg-hover',
          )}
        >
          {s.label}
        </button>
      ))}
    </nav>
  )
}
