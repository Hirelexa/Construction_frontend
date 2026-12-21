import { useEffect } from 'react'

/**
 * Warns before leaving a page with unsaved edits: closing the tab, and any in-app link. (The app
 * uses a plain BrowserRouter, so route blockers are not available.)
 */
export function useUnsavedWarning(
  dirty: boolean,
  message = 'You have unsaved changes. Leave without saving?',
): void {
  useEffect(() => {
    if (!dirty) return
    const beforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]')
      if (!a || a.getAttribute('target') === '_blank' || a.closest('[data-keep-unsaved]')) return
      if (!window.confirm(message)) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', beforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', beforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [dirty, message])
}
