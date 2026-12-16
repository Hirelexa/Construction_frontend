import { useState } from 'react'
import { Building2, Pencil, Plus, Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  DataTable,
  Drawer,
  EmptyState,
  FormField,
  Input,
  MenuItem,
  Modal,
  PageHeader,
  Textarea,
  useToast,
  type Column,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  createDepartment,
  deleteDepartment,
  loadDepartments,
  updateDepartment,
  type Department,
  type DepartmentInput,
} from './api'
import RowActionMenu from './RowActionMenu'
import { Gate, IdSelect, Problem } from './ui'
import { blank, useEmployeeOptions, useRevision } from './helpers'

export default function DepartmentsPage() {
  return (
    <Gate permission="hrms:view">
      <Departments />
    </Gate>
  )
}

function Departments() {
  const canManage = useCan('hrms:manage')
  const toast = useToast()
  const [revision, bump] = useRevision()
  const [showClosed, setShowClosed] = useState(false)
  const [editing, setEditing] = useState<Department | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Department | null>(null)
  const [deletingBusy, setDeletingBusy] = useState(false)
  const [deleteError, setDeleteError] = useState<string>()
  const list = useAsync(`hrms:departments:${showClosed}:${revision}`, () =>
    loadDepartments(showClosed),
  )
  const rows = list.data ?? []
  const people = rows.reduce((sum, d) => sum + d.headcount, 0)

  const confirmDelete = async () => {
    if (!deleting || deleting.headcount > 0) return
    setDeletingBusy(true)
    setDeleteError(undefined)
    try {
      await deleteDepartment(deleting.id)
      toast('Department deleted')
      setDeleting(null)
      bump()
    } catch (e) {
      setDeleteError(errorMessage(e))
    } finally {
      setDeletingBusy(false)
    }
  }

  const columns: Column<Department>[] = [
    {
      id: 'name',
      header: 'Department',
      width: 240,
      render: (d) => (
        <span>
          <span className="block text-subheading">{d.name}</span>
          <span className="block text-caption text-foreground-muted">
            {[d.code, d.parent_name ? `under ${d.parent_name}` : null]
              .filter(Boolean)
              .join(' · ') || 'Top level'}
          </span>
        </span>
      ),
    },
    { id: 'head', header: 'Head', width: 180, render: (d) => d.head_name ?? '—' },
    { id: 'people', header: 'People', width: 90, render: (d) => d.headcount },
    { id: 'open', header: 'Open positions', width: 130, render: (d) => d.open_positions },
    {
      id: 'status',
      header: 'Status',
      width: 100,
      render: (d) => (
        <Badge tone={d.is_active ? 'success' : 'neutral'}>
          {d.is_active ? 'Active' : 'Closed'}
        </Badge>
      ),
    },
    ...(canManage
      ? [
          {
            id: 'actions',
            header: 'Actions',
            width: 60,
            render: (d: Department) => (
              <RowActionMenu ariaLabel={`Actions for ${d.name}`}>
                {(close) => (
                  <>
                    <MenuItem
                      onClick={() => {
                        close()
                        setEditing(d)
                      }}
                    >
                      <Pencil size={14} aria-hidden="true" />
                      Edit
                    </MenuItem>
                    <MenuItem
                      danger
                      onClick={() => {
                        close()
                        setDeleteError(undefined)
                        setDeleting(d)
                      }}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      Delete
                    </MenuItem>
                  </>
                )}
              </RowActionMenu>
            ),
          },
        ]
      : []),
  ]

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Workforce & site operations"
        title="Departments"
        hideTitle
        subtitle="Structure, reporting lines and who heads each department."
        kpis={[
          { label: 'Departments', value: String(rows.filter((d) => d.is_active).length) },
          { label: 'People', value: String(people), info: 'Not including those who left' },
        ]}
        actions={
          canManage && (
            <Button variant="primary" onClick={() => setEditing('new')}>
              <Plus size={15} className="mr-1.5" />
              Add department
            </Button>
          )
        }
      />
      <div className="flex items-center justify-between">
        <Checkbox
          label="Show closed departments"
          checked={showClosed}
          onChange={(e) => setShowClosed(e.target.checked)}
        />
      </div>
      {list.error !== undefined && <Problem>{errorMessage(list.error)}</Problem>}
      {!list.loading && rows.length === 0 && list.error === undefined ? (
        <EmptyState
          icon={<Building2 size={28} />}
          title="No departments yet"
          description="Add the first department, then add people to it."
        />
      ) : (
        <Card padded={false}>
          <DataTable columns={columns} rows={rows} rowKey={(d) => d.id} />
        </Card>
      )}
      {editing && (
        <DepartmentDrawer
          key={editing === 'new' ? 'new' : editing.id}
          department={editing === 'new' ? null : editing}
          departments={rows}
          onClose={() => setEditing(null)}
          onDone={bump}
        />
      )}
      {deleting && (
        <Modal
          open
          onClose={() => {
            if (!deletingBusy) setDeleting(null)
          }}
          title={`Delete ${deleting.name}`}
          footer={
            <div className="flex justify-end gap-2">
              <Button disabled={deletingBusy} onClick={() => setDeleting(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={deletingBusy || deleting.headcount > 0}
                onClick={() => void confirmDelete()}
              >
                {deletingBusy ? 'Deleting…' : 'Delete department'}
              </Button>
            </div>
          }
        >
          <div className="space-y-3 text-body">
            {deleting.headcount > 0 ? (
              <Problem>
                Cannot delete {deleting.name} because {deleting.headcount}{' '}
                {deleting.headcount === 1 ? 'employee is' : 'employees are'} still mapped to it.
                Reassign or unassign them first.
              </Problem>
            ) : (
              <p className="text-foreground-body">
                Permanently delete <strong>{deleting.name}</strong>? This action cannot be undone.
              </p>
            )}
            {deleteError && <Problem>{deleteError}</Problem>}
          </div>
        </Modal>
      )}
    </div>
  )
}

function DepartmentDrawer({
  department,
  departments,
  onClose,
  onDone,
}: {
  department: Department | null
  departments: readonly Department[]
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const people = useEmployeeOptions()
  const [name, setName] = useState(department?.name ?? '')
  const [code, setCode] = useState(department?.code ?? '')
  const [description, setDescription] = useState(department?.description ?? '')
  const [parentId, setParentId] = useState(department?.parent_id ?? '')
  const [headId, setHeadId] = useState(department?.head_id ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  const parents = departments
    .filter((d) => d.is_active && d.id !== department?.id)
    .map((d) => ({ id: d.id, label: d.name }))
  const valid = name.trim() !== ''

  const run = async (body: DepartmentInput, done: string) => {
    setSaving(true)
    setError(undefined)
    try {
      if (department) await updateDepartment(department.id, body)
      else await createDepartment(body)
      toast(done)
      onDone()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const save = () =>
    run(
      {
        name: name.trim(),
        code: blank(code),
        description: blank(description),
        parent_id: parentId || null,
        head_id: headId || null,
      },
      department ? 'Department saved' : 'Department added',
    )

  return (
    <Drawer
      open
      onClose={onClose}
      title={department ? `Edit ${department.name}` : 'Add department'}
      closeOnBackdrop={!saving}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {department ? (
            <Button
              disabled={saving}
              onClick={() =>
                run(
                  { is_active: !department.is_active },
                  department.is_active ? 'Department closed' : 'Department reopened',
                )
              }
            >
              {department.is_active ? 'Close department' : 'Reopen department'}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" disabled={!valid || saving} onClick={save}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <Problem>{error}</Problem>}
        <FormField label="Name" required>
          <Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <FormField label="Code">
          <Input value={code} maxLength={20} onChange={(e) => setCode(e.target.value)} />
        </FormField>
        <FormField label="Sits under">
          <IdSelect
            label="Sits under"
            value={parentId}
            onChange={setParentId}
            options={parents}
            empty="Top level"
          />
        </FormField>
        <FormField label="Head of department">
          <IdSelect
            label="Head of department"
            value={headId}
            onChange={setHeadId}
            options={people}
            empty="No head yet"
          />
        </FormField>
        <FormField label="Description">
          <Textarea
            value={description}
            maxLength={2000}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
      </div>
    </Drawer>
  )
}
