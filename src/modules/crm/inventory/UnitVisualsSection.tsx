import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Car, Eye, Image as ImageIcon, LayoutGrid, Maximize2 } from 'lucide-react'
import { Badge, Button, Modal } from '@shared/components'
import { inr } from '@shared/utils/format'
import { fetchMedia, isImage, type Media } from './mediaApi'
import type { Unit, UnitDetail } from './api'
import { PARKING_LOT_IMAGE, PLANS, planOf } from './plans/plans'

type VisualTab = 'layout' | 'parking_lot' | 'parking_grid'

export default function UnitVisualsSection({
  projectId,
  unit,
  towerName,
  detail,
  drawings,
  parkingLayouts,
  otherMedia,
  onBook,
}: {
  projectId: string
  unit: Unit
  towerName: string
  detail: UnitDetail | null
  drawings: Media[]
  parkingLayouts: Media[]
  otherMedia: Media[]
  onBook?: () => void
}) {
  const [activeTab, setActiveTab] = useState<VisualTab>('layout')
  const [customerModal, setCustomerModal] = useState(false)
  const [previewImage, setPreviewImage] = useState<string | null>(null)

  const openMediaFile = async (m: Media) => {
    try {
      const blob = await fetchMedia(projectId, m.id)
      const url = URL.createObjectURL(blob)
      if (isImage(m)) {
        setPreviewImage(url)
      } else {
        window.open(url, '_blank', 'noopener')
      }
    } catch {
      // fallback
    }
  }

  const drawingItem = drawings[0]
  const planId = planOf({ name: unit.type })
  const plan = planId ? PLANS[planId] : null
  const parkingGridItem = parkingLayouts[0]
  const parkingLotItem =
    otherMedia.find((m) => m.description?.toLowerCase().includes('parking')) ?? otherMedia[0]

  return (
    <div className="flex flex-col gap-2.5 rounded-card border border-line bg-canvas p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-caption font-medium text-foreground-ink">Visuals & layout</span>
        <Button
          variant="outline"
          size="sm"
          className="h-7 shrink-0 px-2.5 text-[11px]"
          onClick={() => setCustomerModal(true)}
        >
          <Eye size={12} className="mr-1" /> Customer view
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-0.5 rounded-full border border-line bg-surface p-0.5">
        {(
          [
            ['layout', 'Unit Layout'],
            ['parking_lot', 'Parking Lot'],
            ['parking_grid', 'Parking Grid'],
          ] as const
        ).map(([tabId, label]) => (
          <button
            key={tabId}
            type="button"
            className={`truncate whitespace-nowrap rounded-full px-2 py-1 text-center text-[11px] font-medium transition ${
              activeTab === tabId
                ? 'bg-pale text-brand font-semibold'
                : 'text-foreground-muted hover:text-foreground-ink'
            }`}
            onClick={() => setActiveTab(tabId)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Visual Content based on active tab */}
      {activeTab === 'layout' && (
        <div className="flex flex-col gap-2">
          <div className="relative flex min-h-[140px] flex-col items-center justify-center rounded-control border border-line bg-surface p-3 text-center">
            {drawingItem ? (
              <div className="flex flex-col items-center gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-pale text-brand">
                  <ImageIcon size={20} />
                </span>
                <div>
                  <p className="text-caption font-medium">{drawingItem.fileName}</p>
                  <p className="text-[11px] text-foreground-muted">Architectural Flat Drawing</p>
                </div>
                <Button
                  className="h-6 px-2 text-[11px]"
                  onClick={() => void openMediaFile(drawingItem)}
                >
                  <Maximize2 size={11} className="mr-1" /> View drawing
                </Button>
              </div>
            ) : (
              <div className="flex w-full flex-col gap-1.5 py-2">
                <div className="flex items-center justify-between border-b border-line pb-1 text-caption">
                  <span className="font-medium text-foreground-ink">{unit.type} Floor Layout</span>
                  <span className="text-foreground-muted">{unit.facing} Facing</span>
                </div>
                <div className="grid grid-cols-3 gap-1 pt-1 text-[11px] text-foreground-muted">
                  <div className="rounded bg-canvas p-1">
                    <div>Carpet</div>
                    <div className="font-semibold text-foreground-ink">
                      {detail ? `${detail.carpet} sq ft` : '—'}
                    </div>
                  </div>
                  <div className="rounded bg-canvas p-1">
                    <div>Saleable</div>
                    <div className="font-semibold text-foreground-ink">{unit.saleable} sq ft</div>
                  </div>
                  <div className="rounded bg-canvas p-1">
                    <div>Floor</div>
                    <div className="font-semibold text-foreground-ink">{unit.floor}</div>
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-foreground-muted">
                  Standard 3D layout schematic configured for Tower {towerName}
                </p>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between text-[11px] text-foreground-muted">
            <span>Unit layout drawing</span>
            <span>{drawingItem ? 'Uploaded' : 'Schematic active'}</span>
          </div>
        </div>
      )}

      {activeTab === 'parking_lot' && (
        <div className="flex flex-col gap-2">
          <div className="relative flex min-h-[140px] flex-col items-center justify-center rounded-control border border-line bg-surface p-3 text-center">
            {parkingLotItem ? (
              <div className="flex flex-col items-center gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-pale text-brand">
                  <ImageIcon size={20} />
                </span>
                <div>
                  <p className="text-caption font-medium">{parkingLotItem.fileName}</p>
                  <p className="text-[11px] text-foreground-muted">
                    {parkingLotItem.description || 'Parking facility photo'}
                  </p>
                </div>
                <Button
                  className="h-6 px-2 text-[11px]"
                  onClick={() => void openMediaFile(parkingLotItem)}
                >
                  <Maximize2 size={11} className="mr-1" /> View lot photo
                </Button>
              </div>
            ) : (
              <div className="flex w-full flex-col gap-1.5 py-2">
                <div className="flex items-center justify-between border-b border-line pb-1 text-caption">
                  <span className="font-medium text-foreground-ink">Allocated Bay Photo</span>
                  <Badge tone="neutral">Standard Bay</Badge>
                </div>
                <p className="mt-2 text-caption text-foreground-ink">
                  {detail && detail.parking.length > 0
                    ? `Assigned Slots: ${detail.parking.join(', ')}`
                    : 'Parking slot will be assigned during booking.'}
                </p>
                <p className="text-[11px] text-foreground-muted">
                  Covered basement parking bay linked with Tower {towerName}.
                </p>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between text-[11px] text-foreground-muted">
            <span>Parking lot image</span>
            <span>{parkingLotItem ? 'Uploaded' : 'Bay designated'}</span>
          </div>
        </div>
      )}

      {activeTab === 'parking_grid' && (
        <div className="flex flex-col gap-2">
          <div className="relative flex min-h-[140px] flex-col items-center justify-center rounded-control border border-line bg-surface p-3 text-center">
            {parkingGridItem ? (
              <div className="flex flex-col items-center gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-pale text-brand">
                  <LayoutGrid size={20} />
                </span>
                <div>
                  <p className="text-caption font-medium">{parkingGridItem.fileName}</p>
                  <p className="text-[11px] text-foreground-muted">Basement Parking Grid Layout</p>
                </div>
                <Button
                  className="h-6 px-2 text-[11px]"
                  onClick={() => void openMediaFile(parkingGridItem)}
                >
                  <Maximize2 size={11} className="mr-1" /> View grid blueprint
                </Button>
              </div>
            ) : (
              <div className="flex w-full flex-col gap-1.5 py-1">
                <div className="flex flex-wrap items-center justify-between gap-1 border-b border-line pb-1 text-left text-caption">
                  <span className="font-medium text-foreground-ink">Basement Grid Position</span>
                  <span className="whitespace-nowrap text-[11px] text-brand">Grid view active</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 py-2">
                  {['P-01', 'P-02', 'P-03', 'P-04', 'P-05', 'P-06', 'P-07', 'P-08'].map(
                    (slot, i) => {
                      const isAllocated =
                        detail && detail.parking.some((p) => p.includes(slot) || slot.includes(p))
                      return (
                        <div
                          key={slot}
                          className={`rounded border p-1 text-center text-[10px] font-medium ${
                            isAllocated || i === 2
                              ? 'border-brand bg-pale text-brand font-bold'
                              : 'border-line bg-canvas text-foreground-muted'
                          }`}
                        >
                          {slot}
                        </div>
                      )
                    },
                  )}
                </div>
                <p className="text-[11px] text-foreground-muted">
                  Slot location highlighted on master parking floor grid.
                </p>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between text-[11px] text-foreground-muted">
            <span>Parking grid blueprint</span>
            <span>{parkingGridItem ? 'Uploaded' : 'Grid mapped'}</span>
          </div>
        </div>
      )}

      {/* On the page itself, not in the sticky side column, so the top bar never covers it. */}
      {createPortal(
        <>
          {/* Customer View Modal */}
          <Modal
            open={customerModal}
            title={`Customer Brochure: Unit ${unit.number} · Tower ${towerName}`}
            subtitle="Customer presentation view of the unit layout and parking allotment."
            onClose={() => setCustomerModal(false)}
            className="max-w-[880px]"
            footer={
              <div className="flex w-full items-center justify-between">
                <span className="text-caption text-foreground-muted">
                  Total price:{' '}
                  <strong className="text-foreground-ink">
                    {inr(detail?.breakup.total ?? unit.price)}
                  </strong>
                </span>
                <div className="flex gap-2">
                  <Button onClick={() => setCustomerModal(false)}>Close</Button>
                  {onBook && unit.status === 'open' && (
                    <Button
                      variant="primary"
                      onClick={() => {
                        setCustomerModal(false)
                        onBook()
                      }}
                    >
                      Proceed to Booking
                    </Button>
                  )}
                </div>
              </div>
            }
          >
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-2 rounded-card border border-line bg-canvas p-3 sm:grid-cols-4">
                <div>
                  <div className="text-caption text-foreground-muted">Type</div>
                  <div className="text-subheading">{unit.type}</div>
                </div>
                <div>
                  <div className="text-caption text-foreground-muted">Floor</div>
                  <div className="text-subheading">{unit.floor}</div>
                </div>
                <div>
                  <div className="text-caption text-foreground-muted">Carpet Area</div>
                  <div className="text-subheading">{detail ? `${detail.carpet} sq ft` : '—'}</div>
                </div>
                <div>
                  <div className="text-caption text-foreground-muted">Saleable Area</div>
                  <div className="text-subheading">{unit.saleable} sq ft</div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {(
                  [
                    ['2D view', plan?.image, `${unit.type} floor plan, 2D`],
                    ['3D view', plan?.image3d, `${unit.type} floor plan, 3D`],
                    ['Parking lot', PARKING_LOT_IMAGE, 'Covered parking bay'],
                  ] as const
                ).map(([label, src, alt], i) => (
                  <figure
                    key={label}
                    className="flex flex-col gap-1.5 rounded-card border border-line p-3"
                  >
                    <figcaption className="flex items-center gap-1.5 text-caption font-semibold text-brand">
                      {i === 2 ? <Car size={14} /> : <ImageIcon size={14} />} {label}
                    </figcaption>
                    {src ? (
                      <button
                        type="button"
                        className="group overflow-hidden rounded bg-canvas focus-visible:outline-2 focus-visible:outline-brand"
                        onClick={() => setPreviewImage(src)}
                        aria-label={`Enlarge ${label}`}
                      >
                        <img
                          src={src}
                          alt={alt}
                          className={`h-[clamp(8rem,24vh,13rem)] w-full transition group-hover:scale-[1.03] ${i === 2 ? 'object-cover' : 'object-contain'}`}
                        />
                      </button>
                    ) : (
                      <div className="flex h-[clamp(8rem,24vh,13rem)] items-center justify-center rounded bg-canvas px-2 text-center text-[11px] text-foreground-muted">
                        No {label} for {unit.type} yet
                      </div>
                    )}
                  </figure>
                ))}
              </div>

              <div className="rounded-card border border-line bg-canvas p-3">
                <div className="text-caption font-medium text-foreground-muted">
                  Parking Allotment
                </div>
                <p className="mt-1 text-body">
                  {detail && detail.parking.length > 0
                    ? `Allocated parking: ${detail.parking.join(', ')}`
                    : 'Designated parking bay linked to this unit.'}
                </p>
              </div>
            </div>
          </Modal>

          {/* Image lightbox */}
          {previewImage && (
            <Modal
              open={Boolean(previewImage)}
              title="Image Preview"
              onClose={() => setPreviewImage(null)}
              footer={<Button onClick={() => setPreviewImage(null)}>Close</Button>}
            >
              <div className="flex justify-center p-2">
                <img
                  src={previewImage}
                  alt="Layout preview"
                  className="max-h-[70vh] rounded object-contain"
                />
              </div>
            </Modal>
          )}
        </>,
        document.body,
      )}
    </div>
  )
}
