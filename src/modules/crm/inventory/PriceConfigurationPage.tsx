import { useState } from 'react'
import { Calculator, Plus } from 'lucide-react'
import {
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { authedFetch } from '@shared/auth/authedFetch'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { inr } from '@shared/utils/format'

type PriceConfig = {
  id: string
  version: number
  base_rate_per_sqft: string
  gst_percent: string
  components: {
    id: string
    code: string
    label: string
    calc_type: string
    rate_or_amount: string
    taxable: boolean
  }[]
}

type CalcResult = {
  lines: { code: string; label: string; amount: string; taxable: boolean }[]
  base_price: string
  discount: string
  gst_amount: string
  grand_total: string
}

export default function PriceConfigurationPage({ projectId }: { projectId: string }) {
  const toast = useToast()
  const canPricing = useCan('inventory:pricing')
  const canManageInv = useCan('inventory:manage')
  const canPrice = canPricing || canManageInv
  const [rev, setRev] = useState(0)
  const [baseRate, setBaseRate] = useState('6500')
  const [gstPercent, setGstPercent] = useState('5')
  const [amenitiesFlat, setAmenitiesFlat] = useState('250000')
  const [areaSqft, setAreaSqft] = useState('1450')
  const [floorNo, setFloorNo] = useState('6')
  const [parkingAmt, setParkingAmt] = useState('350000')
  const [discountAmt, setDiscountAmt] = useState('0')
  const [calc, setCalc] = useState<CalcResult | null>(null)
  const [busy, setBusy] = useState(false)

  const configs = useAsync<PriceConfig[]>(`price-configs:${projectId}:${rev}`, () =>
    authedFetch<PriceConfig[]>(`/projects/${projectId}/price-configs`),
  )

  const saveConfig = async () => {
    setBusy(true)
    try {
      await authedFetch(`/projects/${projectId}/price-configs`, {
        method: 'POST',
        body: {
          base_rate_per_sqft: Number(baseRate || 6500),
          gst_percent: Number(gstPercent || 5),
          version: (configs.data?.length ?? 0) + 1,
          components: [
            {
              code: 'AMENITIES',
              label: 'Clubhouse & Amenities',
              calc_type: 'flat',
              rate_or_amount: Number(amenitiesFlat || 0),
              taxable: true,
            },
          ],
        },
      })
      toast('Price configuration saved')
      setRev((r) => r + 1)
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const runCalculator = async () => {
    setBusy(true)
    try {
      const res = await authedFetch<CalcResult>(`/projects/${projectId}/cost-sheets/calculate`, {
        method: 'POST',
        quiet: true,
        body: {
          area_sqft: Number(areaSqft || 1200),
          floor_number: Number(floorNo || 1),
          base_rate_per_sqft: Number(baseRate || 6500),
          gst_percent: Number(gstPercent || 5),
          parking_amount: Number(parkingAmt || 0),
          discount_amount: Number(discountAmt || 0),
          components: configs.data?.[0]?.components ?? [
            {
              code: 'AMENITIES',
              label: 'Clubhouse & Amenities',
              calc_type: 'flat',
              rate_or_amount: Number(amenitiesFlat || 0),
              taxable: true,
            },
          ],
        },
      })
      setCalc(res)
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Inventory & Pricing"
        title="Price Configuration & Cost Sheet Calculator"
        subtitle="Configure project base rates, GST, and deterministic unit cost sheet breakdowns."
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-4">
          <h3 className="text-subheading">Project Rate Master</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField label="Base rate / sq.ft (₹)">
              <Input type="number" value={baseRate} onChange={(e) => setBaseRate(e.target.value)} />
            </FormField>
            <FormField label="GST (%)">
              <Input
                type="number"
                value={gstPercent}
                onChange={(e) => setGstPercent(e.target.value)}
              />
            </FormField>
            <FormField label="Clubhouse / Amenities (₹)">
              <Input
                type="number"
                value={amenitiesFlat}
                onChange={(e) => setAmenitiesFlat(e.target.value)}
              />
            </FormField>
          </div>
          {canPrice && (
            <div className="flex justify-end">
              <Button variant="primary" disabled={busy} onClick={() => void saveConfig()}>
                <Plus size={14} className="mr-1.5" />
                Save Rate Version
              </Button>
            </div>
          )}
          {(configs.data?.length ?? 0) === 0 ? (
            <EmptyState
              title="No saved rate versions"
              description="Save a base rate version to lock standard pricing rules."
            />
          ) : (
            <div className="divide-y divide-line text-caption">
              {configs.data!.map((c) => (
                <div key={c.id} className="flex items-center justify-between py-2">
                  <span>
                    v{c.version} · {inr(Number(c.base_rate_per_sqft))}/sq.ft · GST {c.gst_percent}%
                  </span>
                  <span className="text-foreground-muted">{c.components.length} components</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <h3 className="text-subheading">Interactive Cost Sheet Calculator</h3>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Super built-up area (sq.ft)">
              <Input type="number" value={areaSqft} onChange={(e) => setAreaSqft(e.target.value)} />
            </FormField>
            <FormField label="Floor number">
              <Input type="number" value={floorNo} onChange={(e) => setFloorNo(e.target.value)} />
            </FormField>
            <FormField label="Parking allocation (₹)">
              <Input
                type="number"
                value={parkingAmt}
                onChange={(e) => setParkingAmt(e.target.value)}
              />
            </FormField>
            <FormField label="Discount (₹)">
              <Input
                type="number"
                value={discountAmt}
                onChange={(e) => setDiscountAmt(e.target.value)}
              />
            </FormField>
          </div>
          <div className="flex justify-end">
            <Button variant="primary" disabled={busy} onClick={() => void runCalculator()}>
              <Calculator size={14} className="mr-1.5" />
              Calculate Cost Sheet
            </Button>
          </div>
          {calc && (
            <div className="space-y-2 rounded-control border border-line bg-canvas p-3 text-caption">
              {calc.lines.map((l) => (
                <div key={l.code} className="flex justify-between">
                  <span>{l.label}</span>
                  <span className="font-mono">{inr(Number(l.amount))}</span>
                </div>
              ))}
              {Number(calc.discount) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span className="font-mono">-{inr(Number(calc.discount))}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-line pt-1.5">
                <span>GST</span>
                <span className="font-mono">{inr(Number(calc.gst_amount))}</span>
              </div>
              <div className="flex justify-between border-t border-line pt-1.5 text-body font-semibold">
                <span>Grand Total</span>
                <span className="font-mono">{inr(Number(calc.grand_total))}</span>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
