import { Monitor, Moon, Sun } from 'lucide-react'
import { THEME_MODES } from '../../config/theme'
import { useTheme } from '../../hooks/useTheme'
import {
  Dropdown,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
} from '../common/Dropdown'

const MODE_ICONS = {
  light: Sun,
  dark: Moon,
  system: Monitor,
}

export function ThemeMenu() {
  const { mode, setMode } = useTheme()
  const current = THEME_MODES.find((item) => item.value === mode) || THEME_MODES[2]
  const CurrentIcon = MODE_ICONS[current.value]

  return (
    <Dropdown
      menuLabel="Theme"
      trigger={
        <button
          type="button"
          className="icon-btn icon-btn--ghost"
          aria-label={`Theme: ${current.label}`}
          title="Change theme"
        >
          <CurrentIcon size={18} aria-hidden="true" />
        </button>
      }
    >
      <DropdownLabel>Appearance</DropdownLabel>
      {THEME_MODES.map((item) => {
        const Icon = MODE_ICONS[item.value]
        return (
          <DropdownItem
            key={item.value}
            icon={Icon}
            selected={mode === item.value}
            description={item.description}
            onSelect={() => setMode(item.value)}
          >
            {item.label}
          </DropdownItem>
        )
      })}
      <DropdownSeparator />
      <p className="theme-menu__note">
        Your theme preference is saved on this device.
      </p>
    </Dropdown>
  )
}

export default ThemeMenu
