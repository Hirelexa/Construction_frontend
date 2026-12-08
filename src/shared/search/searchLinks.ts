import type { SearchHit } from './searchApi'

const e = encodeURIComponent

/**
 * The in-app page that shows a search result, or null for a kind this app does not know (a newer
 * server may add kinds). The server sends no links, so each kind is mapped here to a route that exists:
 *
 * - leads, opportunities, bookings and partners have a detail page that takes the record's id;
 * - a buyer opens the owner directory, searched by name, with that customer selected by id;
 * - a unit opens the inventory on that flat. The page finds the flat by its number, which is the
 *   result's title (the id is a database id the page does not read);
 * - an invoice opens the invoice list searched by its title (the invoice number); the list has no
 *   page of its own for one invoice.
 */
export function linkFor(kind: string, hit: Pick<SearchHit, 'id' | 'title'>): string | null {
  switch (kind) {
    case 'leads':
      return `/crm/sales/leads/${e(hit.id)}`
    case 'opportunities':
      return `/crm/sales/opportunities/${e(hit.id)}`
    case 'bookings':
      return `/crm/sales/bookings/${e(hit.id)}`
    case 'buyers':
      return `/crm/owners/directory?q=${e(hit.title)}&owner=${e(hit.id)}`
    case 'units':
      return `/crm/inventory?unit=${e(hit.title)}`
    case 'partners':
      return `/crm/marketing/partners/${e(hit.id)}`
    case 'invoices':
      return `/crm/finance/invoices?q=${e(hit.title)}`
    default:
      return null
  }
}

/** The label of one result in the singular, for its tag ("Lead", "Buyer"). */
const SINGULAR: Record<string, string> = {
  leads: 'Lead',
  opportunities: 'Opportunity',
  buyers: 'Buyer',
  bookings: 'Booking',
  units: 'Unit',
  partners: 'Partner',
  invoices: 'Invoice',
}

export const tagFor = (kind: string, label: string): string => SINGULAR[kind] ?? label
