import { allPages, docs, useAccess, useP5Query } from '../core'
import { sumQty } from '../orders/qty'

/**
 * Accepted and rejected quantities already posted by other inspections of one receipt, per receipt line key (guidance: the
 * server decides what is still unchecked). `except` leaves out the inspection being edited.
 */
export function useInspected(receiptId: string | undefined, except?: string) {
  const { projectId } = useAccess()
  return useP5Query(
    `inspected:${projectId}:${receiptId ?? ''}:${except ?? ''}`,
    async () => {
      const list = await allPages((cursor) => docs.list(projectId, { kind: 'inspection', source_id: receiptId, cursor, limit: 100 }), 500)
      let complete = list.complete
      const acc = new Map<string, string[]>()
      const rej = new Map<string, string[]>()
      for (const s of list.items.filter((x) => x.status === 'posted' && x.id !== except)) {
        const r = await docs.get('inspection', projectId, s.id).catch(() => ((complete = false), null))
        for (const l of r?.data.lines ?? []) {
          if (l.receipt_line.id !== receiptId || !l.receipt_line.line_key) continue
          const k = l.receipt_line.line_key
          acc.set(k, [...(acc.get(k) ?? []), l.accepted])
          rej.set(k, [...(rej.get(k) ?? []), l.rejected])
        }
      }
      const get = (k: string) => ({
        accepted: sumQty(acc.get(k) ?? []) ?? '0.000',
        rejected: sumQty(rej.get(k) ?? []) ?? '0.000',
      })
      return { get, complete, count: list.items.length }
    },
    Boolean(receiptId),
  )
}
