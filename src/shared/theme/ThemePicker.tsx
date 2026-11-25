import { Check } from 'lucide-react'
import { cn } from '../utils/cn'
import { DEFAULT_PALETTE, PALETTES, setPalette, usePalette } from './palette'

/**
 * Choose the colour theme. The choice is applied at once and remembered in this browser, so it
 * does not follow the person to another device; the text under the heading says so.
 */
export default function ThemePicker() {
  const current = usePalette()
  const groups = [
    { label: 'Light themes', items: PALETTES.filter((p) => p.tone === 'light') },
    { label: 'Dark themes', items: PALETTES.filter((p) => p.tone === 'dark') },
  ]
  return (
    <div role="radiogroup" aria-label="Colour theme" className="flex flex-col gap-5">
      <p className="text-caption text-foreground-muted">
        Applies as soon as you pick it. Saved in this browser only, so other devices keep their own
        theme.
      </p>
      {groups
        .filter((g) => g.items.length > 0)
        .map((g) => (
          <section key={g.label} aria-label={g.label}>
            <h3 className="text-subheading text-foreground-ink">{g.label}</h3>
            <div className="mt-2 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(210px,1fr))]">
              {g.items.map((p) => {
                const on = p.id === current
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setPalette(p.id)}
                    className={cn(
                      'flex items-center gap-3 rounded-card border bg-surface p-3 text-left transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                      on ? 'border-brand ring-1 ring-brand' : 'border-line',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-[34px] w-[64px] shrink-0 overflow-hidden rounded-[8px] ring-1 ring-black/10"
                    >
                      {p.swatch.map((c, i) => (
                        <span key={`${c}-${i}`} className="flex-1" style={{ background: c }} />
                      ))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-subheading">{p.name}</span>
                      {p.id === DEFAULT_PALETTE && (
                        <span className="block text-caption text-foreground-muted">Default</span>
                      )}
                    </span>
                    {on && <Check size={16} aria-hidden="true" className="shrink-0 text-brand" />}
                  </button>
                )
              })}
            </div>
          </section>
        ))}
    </div>
  )
}
