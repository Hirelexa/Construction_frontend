import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Badge, Button, DataTable, FormField, Input } from '@shared/components'
import { fpna, type rc4_1 } from '@shared/api/planning'
import { useFpna } from '../fpnaState'
import { usePagedList } from '../usePagedList'
import ActionDialog from '../../spcf/ActionDialog'
import { QueryBoundary } from '@shared/planning'
import { LoadMore, Panel } from '../ui'

/**
 * S24 Lender master (RC4.1). Lenders are what a company facility is borrowed from. A name is unique
 * (case-insensitive); a lender with facilities in progress cannot be deactivated, and the server's
 * reason is shown as it is. Changing a lender never changes a facility already sanctioned.
 */
export default function Lenders() {
  const { projectId, can } = useFpna()
  const manage = can('fpna_setup:manage')
  const [active, setActive] = useState<'all' | 'active' | 'inactive'>('all')
  const list = usePagedList(`fpna-lenders:${projectId}:${active}`, (cursor) =>
    fpna.setup.lenders.list(projectId, {
      ...(active === 'all' ? {} : { active: active === 'active' }),
      limit: 50,
      cursor,
    }),
  )
  const [edit, setEdit] = useState<rc4_1.Rc41Lender | 'new' | null>(null)
  const [toggle, setToggle] = useState<rc4_1.Rc41Lender | null>(null)
  const [name, setName] = useState('')
  const open = (l: rc4_1.Rc41Lender | 'new') => {
    setName(l === 'new' ? '' : l.name)
    setEdit(l)
  }
  const done = () => {
    setEdit(null)
    setToggle(null)
    list.reload()
  }
  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Lenders"
        actions={
          manage ? (
            <Button size="sm" variant="primary" onClick={() => open('new')}>
              <Plus size={14} aria-hidden="true" /> New lender
            </Button>
          ) : undefined
        }
      >
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Show">
          {(['all', 'active', 'inactive'] as const).map((a) => (
            <Button
              key={a}
              size="sm"
              variant={active === a ? 'primary' : 'outline'}
              onClick={() => setActive(a)}
            >
              {a === 'all' ? 'All' : a === 'active' ? 'Active' : 'Inactive'}
            </Button>
          ))}
        </div>
        <QueryBoundary
          query={list.query}
          what="Lenders"
          operations={['rc41ListLenders']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No lenders yet"
          emptyHint={
            manage
              ? 'Add the banks and institutions the company borrows from.'
              : 'Ask someone with setup rights to add one.'
          }
        >
          {() => (
            <>
              <DataTable
                embedded
                rowKey={(l) => l.id}
                rows={list.items}
                columns={[
                  { id: 'n', header: 'Lender', render: (l) => l.name },
                  {
                    id: 's',
                    header: 'Status',
                    render: (l) => (
                      <Badge tone={l.active ? 'success' : 'neutral'}>
                        {l.active ? 'Active' : 'Inactive'}
                      </Badge>
                    ),
                  },
                  {
                    id: 'a',
                    header: 'Actions',
                    render: (l) =>
                      manage ? (
                        <span className="flex gap-2">
                          <Button size="sm" onClick={() => open(l)}>
                            Edit
                          </Button>
                          <Button size="sm" onClick={() => setToggle(l)}>
                            {l.active ? 'Deactivate' : 'Activate'}
                          </Button>
                        </span>
                      ) : (
                        '—'
                      ),
                  },
                ]}
              />
              <LoadMore list={list} />
            </>
          )}
        </QueryBoundary>
        {!manage && (
          <p className="mt-2 text-caption text-foreground-muted">
            You can view lenders. Adding or changing one needs the setup management permission.
          </p>
        )}
      </Panel>
      {edit === 'new' && (
        <ActionDialog
          title="New lender"
          intent="lender-create"
          body={{ name: name.trim() }}
          canConfirm={name.trim().length >= 2}
          doneMessage="Lender added"
          run={(key) => fpna.setup.lenders.create(projectId, key, { name: name.trim() })}
          onClose={() => setEdit(null)}
          onDone={done}
        >
          <FormField label="Lender name" required>
            <Input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
          </FormField>
        </ActionDialog>
      )}
      {toggle && (
        <ActionDialog
          title={`${toggle.active ? 'Deactivate' : 'Activate'} ${toggle.name}`}
          intent={`lender-active-${toggle.id}`}
          body={{ active: !toggle.active, v: toggle.version }}
          danger={toggle.active}
          confirmLabel={toggle.active ? 'Deactivate' : 'Activate'}
          doneMessage={toggle.active ? 'Lender deactivated' : 'Lender activated'}
          run={(key) =>
            fpna.setup.lenders.update(projectId, key, toggle.id, {
              expected_version: toggle.version,
              active: !toggle.active,
            })
          }
          onClose={() => setToggle(null)}
          onDone={done}
        >
          <p className="text-body">
            {toggle.active
              ? 'It will no longer be offered for new facilities. The server refuses this while a facility with this lender is in progress.'
              : 'It will be offered for new facilities again.'}
          </p>
        </ActionDialog>
      )}
      {edit && edit !== 'new' && (
        <>
          <ActionDialog
            title={`Edit ${edit.name}`}
            intent={`lender-${edit.id}`}
            body={{ name: name.trim(), v: edit.version }}
            canConfirm={name.trim().length >= 2 && name.trim() !== edit.name}
            confirmLabel="Rename"
            doneMessage="Lender renamed"
            run={(key) =>
              fpna.setup.lenders.update(projectId, key, edit.id, {
                expected_version: edit.version,
                name: name.trim(),
              })
            }
            onClose={() => setEdit(null)}
            onDone={done}
          >
            <FormField label="Lender name" required>
              <Input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
            </FormField>
            <p className="mt-2 text-caption text-foreground-muted">
              {edit.active
                ? 'To stop using this lender, deactivate it from the list; it cannot be deactivated while a facility is in progress.'
                : 'This lender is inactive.'}
            </p>
          </ActionDialog>
        </>
      )}
    </div>
  )
}
