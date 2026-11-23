import { createContext, useContext } from 'react'

export type Finance = { projectId: string; name: string }
export const FinanceContext = createContext<Finance | null>(null)

/** The backend project the Finance pages work on. Only available inside `FinanceProject`. */
export function useFinance(): Finance {
  const value = useContext(FinanceContext)
  if (!value) throw new Error('useFinance must be used inside FinanceProject')
  return value
}
