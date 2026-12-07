import type { SetupStepId } from './setupApi'

/**
 * Where to go to finish a step: only screens that exist today. A step with no entry has nowhere
 * to go yet, so it shows no link. The payment plan has no screen in the app yet.
 */
export const SETUP_LINKS: Partial<Record<SetupStepId, { to: string; label: string }>> = {
  structure: { to: '/crm/inventory', label: 'Open Inventory' },
  units: { to: '/crm/inventory', label: 'Open Inventory' },
  parking: { to: '/crm/inventory', label: 'Open Inventory' },
  bank_account: { to: '/crm/finance/reconciliation', label: 'Add a bank account' },
}
