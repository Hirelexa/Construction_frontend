import {
  Bell,
  Building2,
  KeyRound,
  ListChecks,
  Palette,
  PlugZap,
  ScrollText,
  Users,
  type LucideIcon,
} from 'lucide-react'

/** One icon per administration tool, shared by the governance panel and the search results. */
const ICONS: Record<string, LucideIcon> = {
  'Projects & sites': Building2,
  'Roles & permissions': KeyRound,
  'Users & invitations': Users,
  'Lead sources & keys': PlugZap,
  'Organization branding': Palette,
  'Audit log': ScrollText,
  'Notification centre': Bell,
  'Onboarding setup': ListChecks,
}

export const toolIcon = (name: string): LucideIcon => ICONS[name] ?? ListChecks
