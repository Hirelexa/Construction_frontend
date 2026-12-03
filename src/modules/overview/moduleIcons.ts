import {
  Boxes,
  ChartColumn,
  Contact,
  FileStack,
  FolderKanban,
  Handshake,
  LayoutGrid,
  MessageSquareText,
  ReceiptText,
  ShieldCheck,
  ShoppingCart,
  Truck,
  UserRoundCog,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

/** One icon per business module, so a module reads the same wherever it appears on the page. */
const ICONS: Record<string, LucideIcon> = {
  CRM: Contact,
  HRMS: UserRoundCog,
  'Project management': FolderKanban,
  Procurement: ShoppingCart,
  'Store and inventory': Boxes,
  Finance: Wallet,
  'Dashboards and\nreports': ChartColumn,
  'WhatsApp and AI': MessageSquareText,
  'Quality and safety': ShieldCheck,
  'Documents and drawings': FileStack,
  'Equipment and\nmachinery': Truck,
  Subcontractors: Handshake,
  'Client billing': ReceiptText,
}

export const moduleIcon = (name: string): LucideIcon => ICONS[name] ?? LayoutGrid
