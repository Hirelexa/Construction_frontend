import { useState } from 'react'
import { Check, FileText, Image as ImageIcon } from 'lucide-react'
import { Badge, Button, Drawer, EmptyState, SearchField } from '@shared/components'
import { useAsync } from '@shared/api/useAsync'
import { loadAssets, type MarketingAsset } from './api'

/**
 * Reusable Asset Picker Drawer (E3 / S7) for sharing versioned brochures, floor plans,
 * and current price sheets across Marketing, Campaigns, Pre-Sales, Sales, and Partners.
 */
export default function AssetPickerDrawer({
  open,
  projectId,
  onClose,
  onPick,
}: {
  open: boolean
  projectId: string
  onClose: () => void
  onPick: (asset: MarketingAsset) => void
}) {
  const [q, setQ] = useState('')
  const assets = useAsync(
    open ? `asset-picker:${projectId}` : 'asset-picker:closed',
    () => (open ? loadAssets(projectId, undefined, 50, 0) : Promise.resolve({ items: [], total: 0 })),
  )
  const items = (assets.data?.items ?? []).filter((a) =>
    q.trim() ? a.fileName.toLowerCase().includes(q.trim().toLowerCase()) : true,
  )

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Select from Asset Repository"
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <div className="flex flex-col gap-3">
        <SearchField
          placeholder="Search brochures, floor plans, price sheets..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onClear={() => setQ('')}
        />
        {items.length === 0 ? (
          <EmptyState
            title="No matching assets"
            description="Approved project brochures, floor plans, and price sheets appear here."
          />
        ) : (
          <ul className="divide-y divide-line">
            {items.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  {a.contentType.startsWith('image/') ? (
                    <ImageIcon size={16} className="shrink-0 text-brand" />
                  ) : (
                    <FileText size={16} className="shrink-0 text-brand" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-body font-medium text-foreground-ink">{a.fileName}</p>
                    <div className="flex items-center gap-1.5 text-caption text-foreground-muted">
                      <Badge tone="success">Current</Badge>
                      <span>{(a.sizeBytes / 1024).toFixed(0)} KB</span>
                    </div>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    onPick(a)
                    onClose()
                  }}
                >
                  <Check size={13} className="mr-1" />
                  Use
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Drawer>
  )
}
