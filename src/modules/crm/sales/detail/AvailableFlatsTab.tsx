import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, CheckCircle2, ExternalLink, Search } from 'lucide-react'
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
import { findBookableUnits, type BookableUnit } from '../../owners/api'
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
  const [tower, setTower] = useState('')
  const [config, setConfig] = useState('')
  const [floor, setFloor] = useState('')
  const [onlyMatching, setOnlyMatching] = useState(false)
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)

  const unitsAsync = useAsync<BookableUnit[]>(
    `lead-available-units:${projectId ?? 'none'}`,
    () => (projectId ? findBookableUnits(projectId, '', 100) : Promise.resolve([])),
  )

  const allUnits = useMemo(() => unitsAsync.data ?? [], [unitsAsync.data])
  const towers = useMemo(
    () => [...new Set(allUnits.map((u) => u.tower_name))].sort(),
    [allUnits],
  )
  const configs = useMemo(
    () => [...new Set(allUnits.map((u) => u.unit_type_name))].sort(),
    [allUnits],
  )
  const floors = useMemo(
    () => [...new Set(allUnits.map((u) => u.floor))].sort((a, b) => a - b),
    [allUnits],
  )

  const hasPrefs = Boolean((lead.budget && lead.budget > 0) || (lead.propertyTypes?.length ?? 0) > 0)

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    return allUnits.filter((u) => {
      if (tower && u.tower_name !== tower) return false
      if (config && u.unit_type_name !== config) return false
      if (floor && String(u.floor) !== floor) return false
      if (term) {
        const hay = `${u.number} ${u.tower_name} ${u.unit_type_name}`.toLowerCase()
        if (!hay.includes(term)) return false
      }
      if (onlyMatching && hasPrefs) {
        const m = matchesLead(u, lead)
        if (!m.budget && !m.type) return false
      }
      return true
    })
  }, [allUnits, tower, config, floor, q, onlyMatching, hasPrefs, lead])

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
              options={towers.map((t) => towerLabel(t))}
              value={tower ? towerLabel(tower) : ''}
              onChange={(e) => {
                const chosen = towers.find((t) => towerLabel(t) === e.target.value) ?? ''
                setTower(chosen)
                setPage(1)
              }}
            />
          </div>
        )}
        {configs.length > 0 && (
          <div className="w-[140px]">
            <Select
              aria-label="Filter by configuration"
              placeholder="All configs"
              options={configs}
              value={config}
              onChange={(e) => {
                setConfig(e.target.value)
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
      ) : filtered.length === 0 ? (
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
                {filtered.slice((page - 1) * rowsPerPage, page * rowsPerPage).map((u) => {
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
            total={filtered.length}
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
