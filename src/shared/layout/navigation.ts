import {
  Building2,
  Flag,
  Handshake,
  Home,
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

/** Side rail: Finance last, Owners just above it (below Inventory). */
export const railItems: readonly RailItem[] = [
  { id: 'dashboard', label: 'Dashboard', to: '/dashboard', match: '/dashboard', icon: LayoutGrid },
  { id: 'marketing', label: 'Marketing', to: '/marketing', match: '/marketing', icon: Megaphone },
  { id: 'campaign', label: 'Campaign', to: '/campaign', match: '/campaign', icon: Flag },
  {
    id: 'partners',
    label: 'Partners',
    to: '/partners',
    match: '/partners',
    icon: Handshake,
    permission: 'partners:view',
  },
  { id: 'sales', label: 'Sales', to: '/sales/leads', match: '/sales', icon: TrendingUp },
  {
    id: 'inventory',
    label: INVENTORY_LABEL,
    to: '/inventory',
    match: '/inventory',
    icon: Building2,
  },
  { id: 'owners', label: 'Owners', to: '/owners/bookings', match: '/owners', icon: Home },
  { id: 'finance', label: 'Finance', to: '/finance/invoices', match: '/finance', icon: Wallet },
]
