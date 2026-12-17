import { useState } from 'react'
import { Check, Clock, X } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  Input,
  MenuItem,
  Modal,
  PageHeader,
  Pagination,
  Tabs,
  Text,
  useToast,
  type Column,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { fmtDayYear } from '@shared/utils/format'
import {
  capitalizeStatus,
  listTimesheets,
  updateTimesheetStatus,
  type Timesheet,
} from '../../hrmsApi'
import RowActionMenu from '../../RowActionMenu'
import { TableShimmer } from '../../TableShimmer'
import { BRIGHT_TABLE_CLASS } from '../../ui'

export default function SiteTimesheetsPage() {
  const toast = useToast()
  const [rev, setRev] = useState(0)
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [rejecting, setRejecting] = useState<Timesheet | null>(null)
  const [rejectNote, setRejectNote] = useState('')
  const [busy, setBusy] = useState(false)

  const res = useAsync(`hrms:site:timesheets:${statusFilter}:${rev}`, () =>
    listTimesheets(undefined, (statusFilter || undefined) as never),
  )

  const decide = async (
    row: Timesheet,
    status: 'approved' | 'rejected',
    rejectionNote?: string,
  ) => {
    setBusy(true)
    try {
      await updateTimesheetStatus(row.id, {
        status,
        ...(rejectionNote ? { rejection_note: rejectionNote } : {}),
      })
      toast(`Timesheet ${status}`)
      setRejecting(null)
      setRejectNote('')
      setRev((n) => n + 1)
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const columns: Column<Timesheet>[] = [
    {
      id: 'employee',
      header: 'Employee',
      width: 170,
      render: (row) => (
        <div>
          <span className="block font-medium text-foreground-ink">{row.employee_name}</span>
          <span className="block text-caption text-foreground-muted">{row.employee_code}</span>
        </div>
      ),
    },
    {
      id: 'work_date',
      header: 'Work date',
      width: 115,
      render: (row) => (
        <span className="font-medium text-foreground-ink">{fmtDayYear(row.work_date)}</span>
      ),
    },
    {
      id: 'task_category',
      header: 'Task category',
      width: 130,
      render: (row) => <span className="text-foreground-ink">{row.task_category}</span>,
    },
    {
      id: 'logged',
      header: 'Logged hours',
      width: 130,
      render: (row) => {
        const logged = Number(row.regular_hours) + Number(row.overtime_hours)
        return (
          <div>
            <span className="block font-medium text-foreground-ink">{logged.toFixed(2)}h</span>
            <span className="block text-caption text-foreground-muted">
              {row.regular_hours}h + {row.overtime_hours}h OT
            </span>
          </div>
        )
      },
    },
    {
      id: 'attendance',
      header: 'Attendance',
      width: 105,
      render: (row) => {
        const att = row.attendance_hours != null ? Number(row.attendance_hours) : null
        return (
          <span className="text-foreground-body">{att !== null ? `${att.toFixed(2)}h` : '—'}</span>
        )
      },
    },
    {
      id: 'variance',
      header: 'Variance',
      width: 100,
      render: (row) => {
        const logged = Number(row.regular_hours) + Number(row.overtime_hours)
        const att = row.attendance_hours != null ? Number(row.attendance_hours) : null
        const variance = att !== null ? logged - att : null
        if (variance === null) return <span className="text-foreground-muted">—</span>
        return (
          <span
            className={
              Math.abs(variance) > 0.5 ? 'font-medium text-warning' : 'text-foreground-body'
            }
          >
            {variance > 0 ? '+' : ''}
            {variance.toFixed(2)}h
          </span>
        )
      },
    },
    {
      id: 'note',
      header: 'Notes',
      width: 110,
      render: (row) => (
        <span className="text-foreground-body">
          {row.rejection_note?.trim() || row.notes?.trim() || '—'}
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      width: 110,
      render: (row) => (
        <Badge
          tone={
            row.status === 'approved' ? 'success' : row.status === 'rejected' ? 'danger' : 'warning'
          }
        >
          {capitalizeStatus(row.status)}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      width: 72,
      render: (row) =>
        row.status === 'submitted' ? (
          <RowActionMenu ariaLabel={`Actions for ${row.employee_name}`}>
            {(close) => (
              <>
                <MenuItem
                  onClick={() => {
                    close()
                    if (!busy) void decide(row, 'approved')
                  }}
                >
                  <Check size={14} aria-hidden="true" />
                  Approve
                </MenuItem>
                <MenuItem
                  danger
                  onClick={() => {
                    close()
                    if (!busy) {
                      setRejecting(row)
                      setRejectNote('')
                    }
                  }}
                >
                  <X size={14} aria-hidden="true" />
                  Reject
                </MenuItem>
              </>
            )}
          </RowActionMenu>
        ) : (
          <span className="text-foreground-muted">—</span>
        ),
    },
  ]

  const items = res.data?.items ?? []

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Site operations"
        title="Team timesheets"
        subtitle="Compare logged hours against attendance punches and approve or reject."
      />
      <Tabs
        variant="line"
        label="Timesheet status"
        items={[
          { id: '', label: 'All' },
          { id: 'submitted', label: 'Submitted' },
          { id: 'approved', label: 'Approved' },
          { id: 'rejected', label: 'Rejected' },
        ]}
        active={statusFilter}
        onChange={(id) => {
          setStatusFilter(id)
          setPage(1)
        }}
      />
      {res.error !== undefined ? (
        <p role="alert" className="text-body text-danger">
          {errorMessage(res.error)}
        </p>
      ) : !res.data ? (
        <Card padded={false} className="overflow-hidden p-3">
          <TableShimmer
            label="Loading timesheets"
            rows={4}
            columns={[
              { id: 'employee', header: 'Employee', width: 170, variant: 'double' },
              { id: 'work_date', header: 'Work date', width: 115 },
              { id: 'task_category', header: 'Task category', width: 130 },
              { id: 'logged', header: 'Logged hours', width: 130, variant: 'double' },
              { id: 'attendance', header: 'Attendance', width: 105 },
              { id: 'variance', header: 'Variance', width: 100 },
              { id: 'note', header: 'Notes', width: 110 },
              { id: 'status', header: 'Status', width: 110, variant: 'pill' },
              { id: 'actions', header: 'Actions', width: 72, variant: 'icon' },
            ]}
          />
        </Card>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Clock size={28} />}
          title="No timesheets in your site scope"
          description="Employee timesheets submitted for your sites will appear here for review."
        />
      ) : (
        <Card padded={false} className="overflow-hidden">
          <div className="px-4 py-3.5">
            <Text as="h2" variant="subheading">
              Timesheet submissions
            </Text>
            <Text variant="caption" tone="muted">
              Review logged hours alongside recorded site attendance
            </Text>
          </div>
          <div className={BRIGHT_TABLE_CLASS}>
            <DataTable
              embedded
              columns={columns}
              rows={items.slice((page - 1) * rowsPerPage, page * rowsPerPage)}
              rowKey={(row) => row.id}
            />
          </div>
          <div className="border-t border-line bg-surface px-4 py-3">
            <Pagination
              page={page}
              rows={rowsPerPage}
              total={items.length}
              onPage={setPage}
              onRows={(nextRows) => {
                setRowsPerPage(nextRows)
                setPage(1)
              }}
              rowOptions={[10, 20, 50]}
            />
          </div>
        </Card>
      )}
      <Modal
        open={rejecting !== null}
        onClose={() => setRejecting(null)}
        title="Reject timesheet"
        footer={
          <>
            <Button onClick={() => setRejecting(null)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={busy || !rejectNote.trim()}
              onClick={() => rejecting && void decide(rejecting, 'rejected', rejectNote.trim())}
            >
              Reject
            </Button>
          </>
        }
      >
        <Text variant="body">Provide a reason for rejecting this timesheet entry.</Text>
        <Input
          className="mt-3"
          placeholder="Rejection reason"
          value={rejectNote}
          onChange={(e) => setRejectNote(e.target.value)}
        />
      </Modal>
    </div>
  )
}
