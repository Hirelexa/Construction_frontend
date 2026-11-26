import { Card, PageHeader } from '@shared/components'
import ThemePicker from '@shared/theme/ThemePicker'

/** Settings > Appearance: the colour theme of the app on this device. */
export default function AppearancePage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Settings"
        title="Appearance"
        subtitle="Choose the colour theme for this app."
      />
      <Card>
        <ThemePicker />
      </Card>
    </div>
  )
}
