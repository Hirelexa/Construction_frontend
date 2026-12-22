import { fromPaise, toPaise, type rc4 } from '@shared/api/planning'

/**
 * Figures behind the consolidated forecast. The consolidated totals are only ever the server's own
 * (internal transfers are eliminated there); nothing here adds project totals together to make a
 * total. Project rows are a view of the same entries, and `reconcile` says openly when they do not
 * add up to the consolidated figure instead of hiding the difference.
 */
export type ProjectMonth = { in: bigint; out: bigint }
export type ProjectRow = {
  projectId: string
  months: Map<string, ProjectMonth>
  unscheduled: ProjectMonth
  totalIn: bigint
  totalOut: bigint
}

const monthOf = (e: rc4.Rc4Cash): string | null => (e.forecast_on ?? e.due_on)?.slice(0, 7) ?? null

/** Entries grouped by the project that owns them, then by month; an undated entry is kept apart. */
export function byProject(entries: readonly rc4.Rc4Cash[]): ProjectRow[] {
  const rows = new Map<string, ProjectRow>()
  for (const e of entries) {
    const id = e.source.project_id
    const row = rows.get(id) ?? {
      projectId: id,
      months: new Map(),
      unscheduled: { in: 0n, out: 0n },
      totalIn: 0n,
      totalOut: 0n,
    }
    rows.set(id, row)
    const m = monthOf(e)
    const cell = m ? (row.months.get(m) ?? { in: 0n, out: 0n }) : row.unscheduled
    if (m) row.months.set(m, cell)
    const amt = toPaise(e.remaining)
    if (e.direction === 'in') {
      cell.in += amt
      row.totalIn += amt
    } else {
      cell.out += amt
      row.totalOut += amt
    }
  }
  return [...rows.values()].sort((a, b) => a.projectId.localeCompare(b.projectId))
}

export const emptyRow = (projectId: string): ProjectRow => ({
  projectId,
  months: new Map(),
  unscheduled: { in: 0n, out: 0n },
  totalIn: 0n,
  totalOut: 0n,
})

export type DepartmentRow = {
  departmentId: string
  revised: bigint
  consumed: bigint
  committed: bigint
  available: bigint
}

/** Budget use per department, over every authorized project the server returned. */
export function byDepartment(rows: readonly rc4.Rc4Use[]): DepartmentRow[] {
  const out = new Map<string, DepartmentRow>()
  for (const r of rows) {
    const id = r.dimensions.department_id
    const d = out.get(id) ?? {
      departmentId: id,
      revised: 0n,
      consumed: 0n,
      committed: 0n,
      available: 0n,
    }
    d.revised += toPaise(r.revised)
    d.consumed += toPaise(r.consumed)
    d.committed += toPaise(r.open_commitments)
    d.available += toPaise(r.available)
    out.set(id, d)
  }
  return [...out.values()]
}

/** Projects the person may see but the forecast did not include: the total is then a subset. */
export const excludedProjects = (
  authorized: readonly string[],
  included: readonly string[],
): string[] => authorized.filter((id) => !included.includes(id))

export type FinancingRow = {
  start: string
  closingWith: string | null
  closingWithout: string | null
  /** with − without; null when either closing is unknown (never a guess). */
  difference: string | null
  gapWith: string | null
  gapWithout: string | null
}
export type FinancingComparison =
  { ok: true; rows: FinancingRow[]; extraGap: string } | { ok: false; reason: string }

/**
 * With new funding versus operations only. The two runs must cover the same periods, otherwise they
 * are not comparable and the screen says so rather than lining up different months.
 */
export function compareFinancing(
  withFinancing: rc4.Rc4Forecast,
  without: rc4.Rc4Forecast,
): FinancingComparison {
  const a = withFinancing.periods
  const b = without.periods
  if (a.length !== b.length || a.some((p, i) => p.start !== b[i].start))
    return { ok: false, reason: 'The two forecasts do not cover the same periods.' }
  const rows = a.map((p, i) => {
    const w = p.closing
    const wo = b[i].closing
    return {
      start: p.start,
      closingWith: w,
      closingWithout: wo,
      difference: w !== null && wo !== null ? fromPaise(toPaise(w) - toPaise(wo)) : null,
      gapWith: p.gap,
      gapWithout: b[i].gap,
    }
  })
  const peak = (f: rc4.Rc4Forecast) => (f.peak_gap === null ? null : toPaise(f.peak_gap))
  const pw = peak(withFinancing)
  const pwo = peak(without)
  return {
    ok: true,
    rows,
    extraGap: pw !== null && pwo !== null ? fromPaise(pwo - pw) : '',
  }
}

/** Do the project rows add up to the consolidated figure? A non-zero difference is shown, not hidden. */
export function reconcile(
  projects: readonly ProjectRow[],
  periods: readonly rc4.Rc4Period[],
): { inflow: string; outflow: string } {
  const inP = projects.reduce((s, p) => s + p.totalIn, 0n)
  const outP = projects.reduce((s, p) => s + p.totalOut, 0n)
  const ps = (k: (p: rc4.Rc4Period) => string) => periods.reduce((s, p) => s + toPaise(k(p)), 0n)
  const inC = ps((p) => p.collected) + ps((p) => p.other_in) + ps((p) => p.financing_in)
  const outC =
    ps((p) => p.operating_out) +
    ps((p) => p.investing_out) +
    ps((p) => p.principal) +
    ps((p) => p.interest) +
    ps((p) => p.fees)
  return { inflow: fromPaise(inC - inP), outflow: fromPaise(outC - outP) }
}
