import { createContext, useContext } from 'react'

/**
 * A place in the top bar, right beside the company logo, that a page can fill with its own actions
 * (see `NotificationsPage`). `null` until the bar has drawn, and wherever there is no bar (a page
 * shown on its own), so a page must keep its actions on the page itself in that case.
 */
export const HeaderSlotContext = createContext<HTMLElement | null>(null)

export const useHeaderSlot = (): HTMLElement | null => useContext(HeaderSlotContext)
