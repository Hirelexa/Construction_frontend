import { Route, Routes } from 'react-router-dom'
import AppShell from '@shared/layout/AppShell'
import { CrmModule } from '@modules/crm'
import { OverviewPage } from '@modules/overview'

function NotFoundPage() {
  return (
    <section className="rounded-card border border-line bg-surface p-card">
      <h1 className="text-heading">Page not found</h1>
      <p className="mt-2 text-body text-foreground-muted">The requested page does not exist.</p>
    </section>
  )
}

export default function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/crm/*" element={<CrmModule />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AppShell>
  )
}
