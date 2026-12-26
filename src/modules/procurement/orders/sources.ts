import type { rc5 } from '@shared/api/planning'
import { docs, type RecordOf } from '../core'

/** One line an order may take from its source, with the supplier it belongs to (null for a direct request). */
export type Candidate = {
  /** The award or requisition line key; used to tell whether it is already on the order. */
  sourceKey: string
  vendorId: string | null
  line: Omit<rc5.Rc5OrderLine, 'key'>
}

export type SourceResult = { candidates: Candidate[]; problems: string[]; note?: string }

/**
 * The lines of one approved award, resolved through its quotations, RFQ invitations and requisition lines: supplier, item,
 * awarded quantity, offered cost, delivery date, store and budget dimensions. Each line carries the award line and the
 * requisition line at their current versions. A line the person cannot trace (no access, or a changed source) is reported, not
 * guessed.
 */
export async function loadAwardCandidates(projectId: string, awardId: string): Promise<SourceResult> {
  const award = await docs.get('award', projectId, awardId)
  const quotes = new Map<string, Promise<RecordOf<'quote'>>>()
  const rfqs = new Map<string, Promise<RecordOf<'rfq'>>>()
  const reqs = new Map<string, Promise<RecordOf<'requisition'>>>()
  const once = <T,>(m: Map<string, Promise<T>>, id: string, load: () => Promise<T>) => {
    if (!m.has(id)) m.set(id, load())
    return m.get(id) as Promise<T>
  }
  const candidates: Candidate[] = []
  const problems: string[] = []
  for (const w of award.data.lines) {
    try {
      const quote = await once(quotes, w.offer.id, () => docs.get('quote', projectId, w.offer.id))
      const offer = quote.data.lines.find((l) => l.key === w.offer.line_key)
      if (!offer) throw new Error('the quoted line is no longer on the quotation')
      const rfq = await once(rfqs, offer.invitation.id, () => docs.get('rfq', projectId, offer.invitation.id))
      const invite = rfq.data.lines.find((l) => l.key === offer.invitation.line_key)
      if (!invite) throw new Error('the invited line is no longer on the RFQ')
      const req = await once(reqs, invite.need.id, () => docs.get('requisition', projectId, invite.need.id))
      const need = req.data.lines.find((l) => l.key === invite.need.line_key)
      if (!need) throw new Error('the requested line is no longer on the requisition')
      candidates.push({
        sourceKey: w.key,
        vendorId: quote.data.vendor_id,
        line: {
          need: { kind: 'requisition', id: req.id, version: req.version, line_key: need.key },
          award_line: { kind: 'award', id: award.id, version: award.version, line_key: w.key },
          item_id: need.item_id,
          cost: { ...offer.cost, quantity: w.quantity },
          delivery_on: offer.delivery_on,
          ...(need.store_id ? { store_id: need.store_id } : {}),
          dimensions: need.dimensions,
        },
      })
    } catch (e) {
      problems.push(`Award line ${w.key.slice(0, 8)}: ${e instanceof Error ? e.message : 'could not be traced'}`)
    }
  }
  return { candidates, problems, note: award.data.selection_reason }
}

/**
 * The lines of one approved requisition for a direct purchase: item, requested quantity, estimated rate, need date, store and
 * dimensions. Tax and charges start at zero for the buyer to enter. The supplier is chosen on the order.
 */
export async function loadRequisitionCandidates(projectId: string, requisitionId: string): Promise<SourceResult> {
  const req = await docs.get('requisition', projectId, requisitionId)
  return {
    candidates: req.data.lines.map((n) => ({
      sourceKey: n.key,
      vendorId: null,
      line: {
        need: { kind: 'requisition', id: req.id, version: req.version, line_key: n.key },
        item_id: n.item_id,
        cost: {
          quantity: n.quantity,
          unit_rate: n.estimated_rate,
          discount: '0.00',
          tax_rate: '0',
          freight: '0.00',
          other: '0.00',
        },
        delivery_on: n.needed_on,
        ...(n.store_id ? { store_id: n.store_id } : {}),
        dimensions: n.dimensions,
      },
    })),
    problems: [],
    note: req.data.justification,
  }
}

/** The source line key an order line came from (award line first, then requisition line). */
export const sourceKeyOf = (l: Pick<rc5.Rc5OrderLine, 'award_line' | 'need'>): string =>
  l.award_line?.line_key ?? l.need.line_key ?? ''
