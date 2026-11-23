import { cn } from '../utils/cn'

/**
 * A figure drawn as split-flap tiles: each digit (and symbols such as ₹ or %) sits on its
 * own dark tile, unit words like "Cr" or "L" share one tile, and separators stay small.
 */
export default function FlipNumber({ value, className }: { value: string; className?: string }) {
  const parts = value.match(/\d|[A-Za-z]+|[.,/]|[^\s\d.,/A-Za-z]/g) ?? []
  return (
    <span className={cn('inline-flex items-end gap-[3px]', className)} aria-label={value}>
      {parts.map((p, i) =>
        p === '.' || p === ',' || p === '/' ? (
          <span
            key={i}
            aria-hidden="true"
            className={cn(
              'text-center leading-none font-semibold text-foreground-ink',
              p === '/'
                ? 'w-[14px] self-center text-[24px] text-foreground-muted'
                : 'w-[5px] pb-[2px] text-[20px]',
            )}
          >
            {p}
          </span>
        ) : (
          <span
            key={i}
            aria-hidden="true"
            className={cn(
              'flip-tile flex h-[36px] items-center justify-center rounded-[7px] font-semibold text-white tabular-nums',
              /[A-Za-z]{2,}/.test(p) ? 'min-w-[32px] px-[6px] text-[15px]' : 'w-[26px] text-[21px]',
            )}
          >
            {p}
          </span>
        ),
      )}
    </span>
  )
}
