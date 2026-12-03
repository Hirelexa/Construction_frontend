import {
  Building2,
  Flag,
  Handshake,
  LayoutGrid,
  Megaphone,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

/**
 * Module label for unit inventory (flats and parking). It clashes in meaning with BOQ Studio's
 * "Inventory" (construction material); change the label here once a new name is chosen.
 */
export const INVENTORY_LABEL = 'Inventory'

export type RailItem = {
  id: string
  label: string
  to: string
  match: string
  icon: LucideIcon
  /** Shown only to roles holding this permission (`module:action`). The server checks again. */
  permission?: string
}

/** Main navigation order follows the project overview. */
export const railItems: readonly RailItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    to: '/crm/dashboard',
    match: '/crm/dashboard',
    icon: LayoutGrid,
  },
  {
    id: 'marketing',
    label: 'Marketing',
    to: '/crm/marketing',
    match: '/crm/marketing',
    icon: Megaphone,
  },
  {
    id: 'partners',
    label: 'Partners',
    to: '/crm/partners',
    match: '/crm/partners',
    icon: Handshake,
    permission: 'partners:view',
  },
  { id: 'campaign', label: 'Campaign', to: '/crm/campaign', match: '/crm/campaign', icon: Flag },
  { id: 'sales', label: 'Sales', to: '/crm/sales/leads', match: '/crm/sales', icon: TrendingUp },
  {
    id: 'bookings',
    label: 'Bookings',
    to: '/crm/bookings',
    match: '/crm/bookings',
    icon: Building2,
  },
  {
    id: 'finance',
    label: 'Finance',
    to: '/crm/finance/invoices',
    match: '/crm/finance',
    icon: Wallet,
  },
]
