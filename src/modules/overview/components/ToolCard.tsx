import { useNavigate } from 'react-router-dom'
import { Button, Card, Text } from '@shared/components'

type ToolCardProps = {
  name: string
  desc: string
  to?: string
  disabled?: boolean
}

export default function ToolCard({ name, desc, to, disabled = false }: ToolCardProps) {
  const navigate = useNavigate()
  return (
    <Card>
      <Text as="h3" variant="subheading">
        {name}
      </Text>
      <Text variant="caption" tone="muted" className="mt-[6px] whitespace-pre-line">
        {desc}
      </Text>
      <div className="mt-[16px]">
        <Button size="lg" disabled={disabled || !to} onClick={() => to && navigate(to)}>
          {to ? 'Open' : 'Coming soon'}
        </Button>
      </div>
    </Card>
  )
}
