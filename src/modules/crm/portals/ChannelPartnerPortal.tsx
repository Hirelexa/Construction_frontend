import { Navigate, Route, Routes } from 'react-router-dom'
import { Handshake } from 'lucide-react'
import { Badge, Card, Text } from '@shared/components'
import { useSession } from '@shared/auth/session'

function PartnerHomePage() {
  const session = useSession()

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pale text-brand">
              <Handshake size={18} aria-hidden="true" />
            </span>
            <div>
              <Text variant="caption" tone="muted">
                Channel Partner Portal
              </Text>
              <Text as="h1" variant="heading">
                Welcome{session?.name ? `, ${session.name}` : ''}
              </Text>
            </div>
          </div>
          <Badge tone="info">Partner access</Badge>
        </div>
        <Text variant="body" tone="muted" className="mt-3">
          This dedicated portal is scoped to your registered leads, site visits, and commission
          payouts. Internal company CRM sections remain hidden.
        </Text>
      </Card>
    </div>
  )
}

export default function ChannelPartnerPortal() {
  return (
    <Routes>
      <Route index element={<Navigate to="/crm/partner/home" replace />} />
      <Route path="home" element={<PartnerHomePage />} />
      <Route path="*" element={<Navigate to="/crm/partner/home" replace />} />
    </Routes>
  )
}
