import { displayMoney } from '@shared/planning'

export { displayMoney }
export type PagedState = {
  hasMore: boolean
  loadingMore: boolean
  moreError: string | null
  loadMore: () => void
}
