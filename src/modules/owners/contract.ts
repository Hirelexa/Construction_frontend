import { createStore } from '@shared/data/createStore'
import type { BookingView } from '@shared/data/selectors'
import { downloadText } from '@shared/utils/download'
import { fmtDayYear, inr } from '@shared/utils/format'

export const PLACEHOLDERS = [
  'customer_name',
  'co_owner',
  'phone',
  'unit',
  'tower',
  'floor',
  'type',
  'area',
  'agreement_value',
  'booking_id',
  'date',
] as const

const DEFAULT_TEMPLATE = `AGREEMENT FOR SALE

This agreement is made on {{date}} between Bonsai Housing (the Promoter) and {{customer_name}} {{co_owner}} (the Allottee), phone {{phone}}.

1. The Promoter agrees to sell flat {{unit}} ({{type}}, floor {{floor}}, Tower {{tower}}, {{area}} sq ft saleable) in Cedar to the Allottee.
2. The total agreement value is {{agreement_value}} (booking reference {{booking_id}}), payable as per the construction-linked payment schedule.
3. Possession is estimated for December 2028, subject to the terms of this agreement.

Signed by the Promoter: ____________________      Signed by the Allottee: ____________________`

const template = createStore<string>(DEFAULT_TEMPLATE)
export const useContractTemplate = template.use
export const setContractTemplate = (text: string) => template.set(text)
export const resetContractTemplate = () => template.set(DEFAULT_TEMPLATE)

/** Fill the template placeholders for one booking. */
export function fillContract(text: string, b: BookingView): string {
  const values: Record<(typeof PLACEHOLDERS)[number], string> = {
    customer_name: b.owner?.name ?? '',
    co_owner: b.coOwner ? `and ${b.coOwner}` : '',
    phone: b.owner?.phone ?? '',
    unit: b.unitId,
    tower: b.unit?.tower ?? '',
    floor: String(b.unit?.floor ?? ''),
    type: b.unit?.type ?? '',
    area: String(b.unit?.saleable ?? ''),
    agreement_value: inr(b.agreementValue),
    booking_id: b.id,
    date: fmtDayYear(b.bookedOn),
  }
  return text.replace(
    /{{\s*(\w+)\s*}}/g,
    (_, key: string) => values[key as (typeof PLACEHOLDERS)[number]] ?? '',
  )
}

/** Download two printable copies (company + customer) as one HTML file. */
export function downloadContractCopies(b: BookingView, filled: string): void {
  const page = (label: string) =>
    `<section style="page-break-after:always;font-family:Georgia,serif;padding:48px;white-space:pre-wrap;line-height:1.6"><p style="font-family:sans-serif;font-size:12px;color:#666">${label}</p>${filled
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')}</section>`
  downloadText(
    `${b.id}-agreement.html`,
    `<!doctype html><meta charset="utf-8"><title>${b.id} agreement</title>${page('Company copy')}${page('Customer copy')}`,
    'text/html',
  )
}
