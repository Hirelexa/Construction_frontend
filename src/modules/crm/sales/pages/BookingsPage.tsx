import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronDown, Info, MoreVertical } from 'lucide-react'
import {
  Avatar,
  Badge,
  Button,
  DataTable,
  MenuItem,
  MultiSelect,
  Pagination,
  Popover,
  Input,
  Text,
  type Column,
} from '@shared/components'
import ExportButton from '@shared/export/ExportButton'
import { BOOKING_STATUSES, bookingTone } from '../constants'
import { fmtDate, fmtRupees } from '../format'
import { userName } from '../services/activityService'
import { useDb, useProject } from '../store'
import type { Booking } from '../types'

type Filters = { tower: string[]; status: string[]; floor: string[]; sales: string[] }

function FilterButton({
  label,
  options,
  value,
  onApply,
}: {
  label: string
  options: readonly string[]
  value: string[]
  onApply: (v: string[]) => void
}) {
  const [draft, setDraft] = useState(value)
  return (
    <Popover
      className="w-[260px]"
      trigger={({ toggle }) => (
        <Button
          onClick={() => {
            setDraft(value)
            toggle()
          }}
        >
          {label}
          {value.length > 0 && (
            <Badge tone="dark" className="ml-2">
              {value.length}
            </Badge>
          )}
          <ChevronDown size={14} className="ml-2" />
        </Button>
      )}
    >
      {(close) => (
        <div className="flex flex-col gap-2">
          <MultiSelect
            options={options}
            value={draft}
            onChange={setDraft}
            searchPlaceholder={`Search ${label.toLowerCase()}`}
          />
          <div className="flex justify-end gap-2">
            <Button onClick={close}>Cancel</Button>
            <Button
              variant="primary"
              onClick={() => {
                onApply(draft)
                close()
              }}
            >
              Apply
            </Button>
          </div>
        </div>
      )}
    </Popover>
  )
}

export default function BookingsPage() {
  const db = useDb()
  const navigate = useNavigate()
  const project = useProject()
  const [q, setQ] = useState('')
  const [f, setF] = useState<Filters>({ tower: [], status: [], floor: [], sales: [] })
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState(20)

  const filtered = useMemo(
    () =>
      db.bookings.filter((b) => {
        const hay = `${b.unitNumber} ${b.ownerName} ${b.bookingId}`.toLowerCase()
        const sales = userName(db, b.salesPersonId)
        return (
          hay.includes(q.toLowerCase()) &&
          (!f.tower.length || f.tower.includes(b.tower)) &&
          (!f.status.length || f.status.includes(b.status)) &&
          (!f.floor.length || f.floor.includes(b.floorNo)) &&
          (!f.sales.length || f.sales.includes(sales))
        )
      }),
    [db, q, f],
  )
  const shown = filtered.slice((page - 1) * rows, page * rows)
  const apply = (k: keyof Filters) => (v: string[]) => {
    setF({ ...f, [k]: v })
    setPage(1)
  }

  const columns: Column<Booking>[] = [
    {
      id: 'unit',
      header: 'Unit Number',
      render: (b) => (
        <Link to={`/crm/sales/bookings/${b.id}`} className="font-medium">
          {b.unitNumber} • {b.tower}
        </Link>
      ),
    },
    {
      id: 'owner',
      header: 'Owner Name',
      render: (b) => (
        <span className="flex items-center gap-2">
          <Avatar name={b.ownerName} />
          {b.ownerName}
        </span>
      ),
    },
    {
      id: 'tsc',
      header: 'TSC',
      render: (b) => fmtRupees(b.tsc),
    },
    { id: 'paid', header: 'Amount Paid', render: (b) => fmtRupees(b.amountPaid) },
    {
      id: 'sales',
      header: 'Sales Person',
      render: (b) => (b.salesPersonId ? userName(db, b.salesPersonId) : '—'),
    },
    {
      id: 'salesExec',
      header: 'Sales executive',
      render: (b) => (b.salesUserId ? userName(db, b.salesUserId) : '—'),
    },
    { id: 'bid', header: 'Booking ID', render: (b) => b.bookingId },
    { id: 'date', header: 'Booking Date', render: (b) => fmtDate(b.bookingDate) },
    {
      id: 'status',
      header: 'Status',
      render: (b) => <Badge tone={bookingTone(b.status)}>{b.status}</Badge>,
    },
    {
      id: 'actions',
      header: 'Actions',
      width: 80,
      render: (b) => (
        <Popover
          align="right"
          trigger={({ toggle }) => (
            <button type="button" aria-label={`Actions for ${b.unitNumber}`} onClick={toggle}>
              <MoreVertical size={16} />
            </button>
          )}
        >
          {(close) => (
            <>
              <MenuItem onClick={() => (close(), navigate(`/crm/sales/bookings/${b.id}`))}>
                View
              </MenuItem>
              <MenuItem
                onClick={() => (close(), navigate(`/crm/sales/bookings/${b.id}?section=agreement`))}
              >
                Edit form
              </MenuItem>
            </>
          )}
        </Popover>
      ),
    },
  ]
  // header with tooltip for TSC
  const withTip = columns.map((c) => (c.id === 'tsc' ? { ...c, header: 'TSC' } : c))

  return (
    <div className="flex flex-col gap-4">
      <header>
        <Text as="h1" variant="title">
          Bookings
        </Text>
        <Text variant="body" tone="muted">
          All bookings in {project.name}
        </Text>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="sm:w-[320px]"
          placeholder="Search by Unit No, Owner Name, Booking Id"
          aria-label="Search bookings"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setPage(1)
          }}
        />
        <FilterButton
          label="Tower Name"
          options={[...new Set(db.bookings.map((b) => b.tower))]}
          value={f.tower}
          onApply={apply('tower')}
        />
        <FilterButton
          label="Status"
          options={BOOKING_STATUSES}
          value={f.status}
          onApply={apply('status')}
        />
        <FilterButton
          label="Floor No"
          options={[...new Set(db.bookings.map((b) => b.floorNo))]}
          value={f.floor}
          onApply={apply('floor')}
        />
        <FilterButton
          label="Sales Executive"
          options={db.users.map((u) => u.name)}
          value={f.sales}
          onApply={apply('sales')}
        />
        <span
          className="inline-flex items-center gap-1 text-caption text-foreground-muted"
          title="Total Sale Consideration"
        >
          <Info size={12} /> TSC = Total Sale Consideration
        </span>
        <ExportButton
          className="ml-auto"
          filename="bookings"
          rows={filtered}
          columns={[
            { header: 'Unit number', value: (b) => b.unitNumber },
            { header: 'Tower', value: (b) => b.tower },
            { header: 'Floor', value: (b) => b.floorNo },
            { header: 'Owner name', value: (b) => b.ownerName },
            { header: 'TSC', value: (b) => b.tsc },
            { header: 'Amount paid', value: (b) => b.amountPaid },
            {
              header: 'Sales person',
              value: (b) => (b.salesPersonId ? userName(db, b.salesPersonId) : ''),
            },
            {
              header: 'Sales executive',
              value: (b) => (b.salesUserId ? userName(db, b.salesUserId) : ''),
            },
            { header: 'Booking ID', value: (b) => b.bookingId },
            { header: 'Booking date', value: (b) => fmtDate(b.bookingDate) },
            { header: 'Status', value: (b) => b.status },
          ]}
        />
      </div>
      <DataTable
        columns={withTip}
        rows={shown}
        rowKey={(b) => b.id}
        emptyMessage="No bookings found"
      />
      <Pagination
        page={page}
        rows={rows}
        total={filtered.length}
        onPage={setPage}
        onRows={(r) => (setRows(r), setPage(1))}
      />
    </div>
  )
}
