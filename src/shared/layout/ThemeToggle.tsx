import { Moon, Sun } from 'lucide-react'
import { PALETTES, setPalette, usePalette } from '../theme/palette'
import { BAR_BUTTON } from './barStyles'

const LIGHT = 'buildaxis'
const DARK = 'buildaxis-dark'

/** Top bar button that flips between the light and dark BuildAxis themes. */
export default function ThemeToggle() {
  const id = usePalette()
  const dark = PALETTES.find((p) => p.id === id)?.tone === 'dark'
  return (
    <button
      type="button"
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={dark ? 'Light mode' : 'Dark mode'}
      onClick={() => setPalette(dark ? LIGHT : DARK)}
      className={BAR_BUTTON}
    >
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  )
}
