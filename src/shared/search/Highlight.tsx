import { splitMatches } from './splitMatches'

/** `text` with every occurrence of `query` wrapped in a subtle `<mark>`. */
export default function Highlight({ text, query }: { text: string; query: string }) {
  return (
    <>
      {splitMatches(text, query).map((p, i) =>
        p.match ? (
          <mark key={i} className="rounded-[2px] bg-warning-soft px-[1px] text-inherit">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  )
}
