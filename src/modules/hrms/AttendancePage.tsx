import { useState } from 'react'
import { PageHeader, Segmented } from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import AttendanceBoard from './AttendanceBoard'
import MyAttendance from './MyAttendance'
import SitesPanel from './SitesPanel'

type Tab = 'board' | 'sites' | 'mine'

/**
 * Attendance by QR code and GPS: the daily board, the sites with their codes, and each person's
 * own record. Anyone linked to an employee can see their own; the rest needs HRMS access.
 */
export default function AttendancePage() {
  const canView = useCan('hrms:view')
  const canEdit = useCan('hrms:attendance')
  const [tab, setTab] = useState<Tab>(canEdit ? 'board' : 'mine')
  const tabs: { id: Tab; label: string }[] = [
    ...(canView
      ? [
          { id: 'board' as const, label: 'Daily board' },
          { id: 'sites' as const, label: 'Sites & QR codes' },
        ]
      : []),
    { id: 'mine', label: 'My attendance' },
  ]

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Workforce & site operations"
        title="Attendance (QR & GPS)"
        hideTitle
        subtitle="Check in and out by scanning a site's QR code; the server confirms the person is on site."
      />
      <Segmented label="Attendance view" options={tabs} value={tab} onChange={setTab} />
      {tab === 'board' && canView && <AttendanceBoard />}
      {tab === 'sites' && canView && <SitesPanel />}
      {tab === 'mine' && <MyAttendance />}
    </div>
  )
}
