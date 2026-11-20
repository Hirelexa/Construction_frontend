import { createContext, useCallback, useContext, useState, type PropsWithChildren } from 'react'

type Toast = { id: number; message: string }
const ToastContext = createContext<(message: string) => void>(() => undefined)

/** Wrap the app once; call `useToast()(message)` anywhere. */
export function ToastProvider({ children }: PropsWithChildren) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const push = useCallback((message: string) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, message }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3000)
  }, [])
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="fixed right-4 bottom-[84px] left-4 z-[60] flex flex-col items-end gap-2 sm:bottom-5 sm:left-auto"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className="anim-pop flex items-center gap-2 rounded-[10px] bg-foreground-ink px-4 py-[10px] text-body text-white shadow-[0_12px_28px_-8px_rgb(0_0_0/0.35)]"
          >
            <span aria-hidden="true" className="h-[7px] w-[7px] shrink-0 rounded-full bg-mint" />
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext)
