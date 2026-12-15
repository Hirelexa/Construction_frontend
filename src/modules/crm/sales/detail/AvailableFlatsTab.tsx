import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, CheckCircle2, ExternalLink, Search } from 'lucide-react'
import { authedFetch } from '@shared/auth/authedFetch'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  Input,
  Pagination,
  Select,
} from '@shared/components'
import { inr, towerLabel } from '@shared/utils/format'
import { loadStructure } from '../../inventory/extension'
import type { BookableUnit } from '../../owners/api'
import type { Lead } from '../types'

function matchesLead(u: BookableUnit, lead: Lead): { budget: boolean; type: boolean } {
  const price = Number(u.price)
  const budget =
    lead.budget !== undefined && lead.budget > 0 && Number.isFinite(price)
      ? price <= lead.budget * 1.1
      : false
  const prefs = lead.propertyTypes ?? []
  const type =
    prefs.length > 0
      ? prefs.some((t) =>
          u.unit_type_name.toLowerCase().includes(t.toLowerCase().replace(/\s+/g, '')),
        ) ||
        prefs.some((t) =>
          u.unit_type_name.toLowerCase().includes(t.toLowerCase()),
        )
      : false
  return { budget, type }
}

export default function AvailableFlatsTab({
  projectId,
  lead,
  onBookUnit,
}: {
  projectId: string | null
  lead: Lead
  onBookUnit?: (unit: { id: string; number: string }) => void
}) {
  const [q, setQ] = useState('')
  const [towerId, setTowerId] = useState('')
  const [typeId, setTypeId] = useState('')
  const [floor, setFloor] = useState('')
  const [onlyMatching, setOnlyMatching] = useState(false)
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)

  const structureAsync = useAsync(
    `lead-available-structure:${projectId ?? 'none'}`,
    () => (projectId ? loadStructure(projectId) : Promise.resolve(null)),
  )
  const towers = useMemo(() => structureAsync.data?.towers ?? [], [structureAsync.data])
  const unitTypes = useMemo(() => structureAsync.data?.unit_types ?? [], [structureAsync.data])
  const floors = useMemo(() => {
    const maxFloor = Math.max(0, ...towers.map((t) => t.floors))
    return Array.from({ length: maxFloor + 1 }, (_, i) => i)
  }, [towers])

  const hasPrefs = Boolean((lead.budget && lead.budget > 0) || (lead.propertyTypes?.length ?? 0) > 0)
  const prefTypeIds = useMemo(() => {
    const prefs = lead.propertyTypes ?? []
    if (!prefs.length) return []
    return unitTypes
      .filter(
        (t) =>
          prefs.some((p) => t.name.toLowerCase().includes(p.toLowerCase().replace(/\s+/g, ''))) ||
          prefs.some((p) => t.name.toLowerCase().includes(p.toLowerCase())),
      )
      .map((t) => t.id)
  }, [lead.propertyTypes, unitTypes])

  const filterKey = JSON.stringify({ q, towerId, typeId, floor, onlyMatching })
  const unitsAsync = useAsync<{ items: BookableUnit[]; total: number }>(
    `lead-available-units:${projectId ?? 'none'}:${filterKey}:${page}:${rowsPerPage}`,
    () => {
      if (!projectId) return Promise.resolve({ items: [], total: 0 })
      const params = new URLSearchParams({
        status: 'open',
        limit: String(rowsPerPage),
        offset: String((page - 1) * rowsPerPage),
      })
      if (q.trim()) params.set('q', q.trim())
      if (towerId) params.set('tower_id', towerId)
      if (typeId) params.set('unit_type_id', typeId)
      if (floor) params.set('floor', floor)
      if (onlyMatching && hasPrefs) {
        if (lead.budget && lead.budget > 0) {
          params.set('price_max', String(Math.round(lead.budget * 1.1)))
        }
        if (!typeId && prefTypeIds.length > 0) {
          for (const id of prefTypeIds) params.append('unit_type_id', id)
        }
      }
      return authedFetch<{ items: BookableUnit[]; total: number }>(
        `/projects/${projectId}/units?${params}`,
      )
    },
  )

  const units = unitsAsync.data?.items ?? []
  const total = unitsAsync.data?.total ?? 0

  if (!projectId) {
    return (
      <Card>
        <EmptyState
          icon={<Building2 size={24} />}
          title="Select a live project"
          description="Available flats load from the active project's Inventory."
        />
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-[200px]">
          <Search
            size={14}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-foreground-muted"
          />
          <Input
            aria-label="Search available flats"
            placeholder="Search flat #..."
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPage(1)
            }}
            className="pl-8"
          />
        </div>
        {towers.length > 0 && (
          <div className="w-[140px]">
            <Select
              aria-label="Filter by tower"
              placeholder="All towers"
              options={towers.map((t) => towerLabel(t.name))}
              value={towerId ? towerLabel(towers.find((t) => t.id === towerId)?.name ?? '') : ''}
              onChange={(e) => {
                const chosen = towers.find((t) => towerLabel(t.name) === e.target.value)?.id ?? ''
                setTowerId(chosen)
                setPage(1)
              }}
            />
          </div>
        )}
        {unitTypes.length > 0 && (
          <div className="w-[140px]">
            <Select
              aria-label="Filter by configuration"
              placeholder="All configs"
              options={unitTypes.map((t) => t.name)}
              value={unitTypes.find((t) => t.id === typeId)?.name ?? ''}
              onChange={(e) => {
                const chosen = unitTypes.find((t) => t.name === e.target.value)?.id ?? ''
                setTypeId(chosen)
                setPage(1)
              }}
            />
          </div>
        )}
        {floors.length > 0 && (
          <div className="w-[130px]">
            <Select
              aria-label="Filter by floor"
              placeholder="All floors"
              options={floors.map((f) => `Floor ${f}`)}
              value={floor ? `Floor ${floor}` : ''}
              onChange={(e) => {
                setFloor(e.target.value.replace('Floor ', ''))
                setPage(1)
              }}
            />
          </div>
        )}
        {hasPrefs && (
          <Checkbox
            label="Matches preferences"
            checked={onlyMatching}
            onChange={(e) => {
              setOnlyMatching(e.target.checked)
              setPage(1)
            }}
          />
        )}
      </div>

      {unitsAsync.loading ? (
        <Card className="p-6 text-body text-foreground-muted">Loading available flats…</Card>
      ) : units.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Building2 size={24} />}
            title="No available flats match"
            description="Try clearing a filter or check Inventory for held/blocked units."
          />
        </Card>
      ) : (
        <>
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-body">
              <thead className="border-b border-line bg-canvas/60 text-caption font-semibold text-foreground-muted">
                <tr>
                  <th className="px-4 py-3">Flat</th>
                  <th className="px-4 py-3">Tower & Floor</th>
                  <th className="px-4 py-3">Config</th>
                  <th className="px-4 py-3">Area</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {units.map((u) => {
                  const match = hasPrefs ? matchesLead(u, lead) : { budget: false, type: false }
                  return (
                    <tr key={u.id} className="hover:bg-canvas/40">
                      <td className="px-4 py-3 font-semibold text-foreground-ink">
                        <div className="flex items-center gap-2">
                          <span>{u.number}</span>
                          {(match.budget || match.type) && (
                            <Badge tone="success">
                              <CheckCircle2 size={11} className="mr-1" />
                              {match.budget && match.type
                                ? 'Fits budget & BHK'
                                : match.budget
                                  ? 'Fits budget'
                                  : 'Fits BHK'}
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-caption">
                        {towerLabel(u.tower_name)} · Floor {u.floor}
                      </td>
                      <td className="px-4 py-3 text-caption">{u.unit_type_name}</td>
                      <td className="px-4 py-3 text-caption">
                        {Number(u.carpet_area).toLocaleString('en-IN')} /{' '}
                        {Number(u.saleable_area).toLocaleString('en-IN')} sq.ft
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground-ink">
                        {inr(Number(u.price))}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link to="/crm/inventory" title="Open Inventory">
                            <Button size="sm">
                              Inventory <ExternalLink size={12} className="ml-1" />
                            </Button>
                          </Link>
                          {onBookUnit && (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => onBookUnit({ id: u.id, number: u.number })}
                            >
                              Book flat
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </Card>
          <Pagination
            page={page}
            rows={rowsPerPage}
            total={total}
            rowOptions={[20, 50, 100]}
            onPage={setPage}
            onRows={(r) => {
              setRowsPerPage(r)
              setPage(1)
            }}
          />
        </>
      )}
    </div>
  )
}
