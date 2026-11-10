import { useState } from 'react'
import type { ComponentType, ReactNode } from 'react'
import {
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  CreditCard,
  FileText,
  HardHat,
  IdCard,
  IndianRupee,
  LayoutDashboard,
  LifeBuoy,
  Lock,
  LockKeyhole,
  MessageCircle,
  Plug,
  Receipt,
  Scale,
  ScrollText,
  ShieldCheck,
  ShoppingCart,
  Unlock,
  Users,
  UsersRound,
  Warehouse,
  Wrench,
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { crmNav, navGroups, navRoutes } from './navigation'
import { cn } from '../utils/cn'

type SidebarProps = {
  active?: string
  /** icon-rail mode: only icons are shown, the full label is in the tooltip */
  rail?: boolean
}

const STORAGE_KEY = 'sidebar:locked'

function readLocked(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'false'
  } catch {
    return true
  }
}

type IconType = ComponentType<{ size?: number; strokeWidth?: number; className?: string }>

/** CRM uses a rupee inside a circle, like the reference "Sales" item. */
const CrmIcon: IconType = ({ className }) => (
  <span
    className={cn(
      'flex h-[18px] w-[18px] items-center justify-center rounded-full border-[1.5px] border-current',
      className,
    )}
  >
    <IndianRupee size={10} strokeWidth={2} />
  </span>
)

const ICONS: Record<string, IconType> = {
  Overview: LayoutDashboard,
  Companies: Building2,
  'Users and roles': Users,
  CRM: CrmIcon,
  HRMS: IdCard,
  Projects: HardHat,
  Procurement: ShoppingCart,
  Store: Warehouse,
  Finance: IndianRupee,
  Dashboards: BarChart3,
  'Quality and safety': ShieldCheck,
  Documents: FileText,
  Equipment: Wrench,
  Subcontractors: UsersRound,
  'Client billing': Receipt,
  'WhatsApp and AI': MessageCircle,
  Approvals: CheckCircle2,
  Compliance: Scale,
  Integrations: Plug,
  Notifications: Bell,
  Billing: CreditCard,
  'Support and releases': LifeBuoy,
  'Audit log': ScrollText,
  'Security and data': LockKeyhole,
}

const labelClass = 'text-[10px] font-medium uppercase tracking-[0.06em] text-[#9CA3AF]'

/** Dark tooltip shown on hover of the nearest `group`. */
const Tooltip = ({
  children,
  side = 'right',
}: {
  children: ReactNode
  side?: 'right' | 'below'
}) => (
  <span
    role="tooltip"
    className={cn(
      'pointer-events-none absolute z-50 hidden whitespace-nowrap rounded-[6px] bg-[#111827] px-2 py-1 text-[12px] font-normal normal-case tracking-normal text-white group-hover:block',
      side === 'right' ? 'top-1/2 left-full ml-2 -translate-y-1/2' : 'top-full right-0 mt-1',
    )}
  >
    {children}
  </span>
)

const rowClass = (on: boolean, rail: boolean) =>
  cn(
    'group relative mx-[8px] flex items-center rounded-[6px] text-[14px] hover:bg-[#F3F4F6]',
    rail ? 'h-[40px] justify-center' : 'h-[36px] gap-[10px] px-[12px]',
    on
      ? 'bg-[#DCE7EB] font-semibold text-[#111827] before:absolute before:top-0 before:-left-[8px] before:h-full before:w-[3px] before:rounded-r-[2px] before:bg-[#297D67]'
      : 'font-medium text-[#1F2937]',
  )

const subClass = (on: boolean) =>
  cn(
    'mx-[8px] my-[2px] flex h-[34px] items-center rounded-[6px] pl-[36px] text-[14px]',
    on
      ? 'bg-[#DCE7EB] font-medium text-[#111827]'
      : 'font-normal text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]',
  )

function NavigationGroups({ active, rail = false }: SidebarProps) {
  const { pathname } = useLocation()
  const inCrm = pathname.startsWith('/crm')

  const subItems = crmNav.items.map(([text, href]) => {
    const on = pathname.startsWith(href)
    return (
      <Link
        key={href}
        to={href}
        aria-label={rail ? text : undefined}
        aria-current={on ? 'page' : undefined}
        className={subClass(on)}
      >
        {text}
      </Link>
    )
  })

  const rowContent = (item: string) => {
    const Icon = ICONS[item]
    const hasChildren = item === 'CRM'
    return (
      <>
        <Icon size={18} strokeWidth={1.5} className="shrink-0 text-[#4B5563]" />
        {rail ? (
          <Tooltip>{item}</Tooltip>
        ) : (
          <>
            <span className="min-w-0 flex-1 truncate">{item}</span>
            {hasChildren &&
              (inCrm ? (
                <ChevronDown size={16} className="shrink-0 text-[#6B7280]" aria-hidden="true" />
              ) : (
                <ChevronRight size={16} className="shrink-0 text-[#6B7280]" aria-hidden="true" />
              ))}
          </>
        )}
      </>
    )
  }

  return (
    <nav aria-label="Main navigation">
      {navGroups.map((group, gi) => (
        <div key={group.label}>
          {!rail && <div className={cn('px-4 pt-4 pb-[6px]', labelClass)}>{group.label}</div>}
          {rail && gi > 0 && <div className="mx-[12px] my-2 h-px bg-[#E5E7EB]" />}
          {group.items.map((item) => {
            const to = navRoutes[item as string]
            const on = item === active
            return (
              <div key={item} className={cn(rail && item === 'CRM' && 'group/crm relative')}>
                {to ? (
                  <Link
                    to={to}
                    aria-label={rail ? item : undefined}
                    aria-current={on ? 'page' : undefined}
                    className={rowClass(on, rail)}
                  >
                    {rowContent(item)}
                  </Link>
                ) : (
                  <div aria-label={rail ? item : undefined} className={rowClass(false, rail)}>
                    {rowContent(item)}
                  </div>
                )}
                {item === 'CRM' && !rail && inCrm && (
                  <div className="relative mb-1">
                    <div className={cn('px-4 pt-3 pb-[6px]', labelClass)}>
                      {crmNav.label.toUpperCase()}
                    </div>
                    <span
                      aria-hidden="true"
                      className="absolute top-[30px] bottom-0 left-[28px] w-px bg-[#E5E7EB]"
                    />
                    {subItems}
                  </div>
                )}
                {item === 'CRM' && rail && (
                  <div className="absolute top-0 left-full z-50 hidden w-[200px] rounded-[8px] border border-[#E5E7EB] bg-white py-1 shadow-[0_4px_16px_rgba(17,24,39,0.12)] group-hover/crm:block">
                    <div className={cn('px-4 pt-2 pb-[6px]', labelClass)}>
                      {crmNav.label.toUpperCase()}
                    </div>
                    {subItems}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ))}
    </nav>
  )
}

/** Sidebar: items with a route are links; the active item follows the current URL. */
export default function Sidebar({ active: activeProp }: SidebarProps) {
  const { pathname } = useLocation()
  const [locked, setLocked] = useState(readLocked)
  const [hover, setHover] = useState(false)
  const expanded = locked || hover
  const toggleLock = () => {
    const next = !locked
    setLocked(next)
    // collapse right away on unlock; otherwise the stale hover keeps the sidebar open
    if (!next) setHover(false)
    try {
      window.localStorage.setItem(STORAGE_KEY, String(next))
    } catch {
      /* storage unavailable */
    }
  }
  const active =
    activeProp ?? (pathname.startsWith('/crm') ? 'CRM' : pathname === '/' ? 'Overview' : undefined)
  return (
    <>
      <div
        className={cn(
          'hidden shrink-0 transition-[width] duration-150 lg:block',
          locked ? 'w-[220px]' : 'w-[56px]',
        )}
      >
        <aside
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          onFocus={() => setHover(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setHover(false)
          }}
          style={{ WebkitFontSmoothing: 'antialiased' }}
          className={cn(
            'z-40 h-screen overflow-y-auto border-r border-[#E5E7EB] bg-white pb-[24px] font-sans lg:sticky lg:top-0',
            '[scrollbar-color:#D1D5DB_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-[4px] [&::-webkit-scrollbar-thumb]:bg-[#D1D5DB] [&::-webkit-scrollbar-track]:bg-transparent',
            'transition-[width] duration-150',
            expanded ? 'w-[220px]' : 'w-[56px]',
            expanded && !locked && 'shadow-[4px_0_16px_rgba(17,24,39,0.12)]',
          )}
        >
          <div
            className={cn(
              'flex items-start justify-between pt-[22px]',
              expanded ? 'px-4' : 'justify-center',
            )}
          >
            {expanded ? (
              <div>
                <div className={labelClass}>PLATFORM</div>
                <div className="mt-[2px] text-[16px] leading-6 font-semibold text-[#111827]">
                  Super admin
                </div>
              </div>
            ) : (
              <ChevronsLeft className="rotate-180 text-[#6B7280]" size={16} aria-hidden="true" />
            )}
            {expanded && (
              <button
                type="button"
                aria-label={locked ? 'Unlock Sidebar' : 'Lock Sidebar'}
                onClick={toggleLock}
                className="group relative rounded-[6px] p-1 text-[#6B7280] hover:bg-[#F3F4F6]"
              >
                {locked ? <Lock size={16} /> : <Unlock size={16} />}
                <Tooltip side="below">{locked ? 'Unlock Sidebar' : 'Lock Sidebar'}</Tooltip>
              </button>
            )}
          </div>
          <div className="mx-0 my-2 h-px bg-[#E5E7EB]" />
          <NavigationGroups active={active} rail={!expanded} />
        </aside>
      </div>

      <header className="border-b border-[#E5E7EB] bg-white px-4 py-3 font-sans text-[#111827] sm:px-6 lg:hidden">
        <div className="flex items-center justify-between gap-4">
          <div className="text-[16px] font-semibold">Super admin</div>
          <details className="group relative">
            <summary className="cursor-pointer rounded-[6px] border border-[#E5E7EB] px-3 py-2 text-[14px] font-medium">
              Menu
            </summary>
            <div className="absolute top-full right-0 z-10 mt-2 max-h-[70vh] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-[8px] border border-[#E5E7EB] bg-white py-2 shadow-[0_4px_16px_rgba(17,24,39,0.12)]">
              <NavigationGroups active={active} />
            </div>
          </details>
        </div>
      </header>
    </>
  )
}
