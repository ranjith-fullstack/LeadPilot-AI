import {
  Bell,
  Check,
  Database,
  Monitor,
  Moon,
  Palette,
  Settings2,
  Sun,
  UserRound,
} from 'lucide-react'
import { Badge } from '../../components/common/Badge'
import { Input } from '../../components/common/Input'
import { PageHeader } from '../../components/common/PageHeader'
import { THEME_MODES } from '../../config/theme'
import { useTheme } from '../../hooks/useTheme'
import { API_BASE_URL } from '../../services/api'

const MODE_ICONS = { light: Sun, dark: Moon, system: Monitor }

const SETTINGS_SECTIONS = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'workspace', label: 'Workspace', icon: Settings2 },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'api', label: 'API connection', icon: Database },
  { id: 'about', label: 'Build information', icon: UserRound },
]

function PreviewToggle({ label, description, checked }) {
  return (
    <div className="setting-row">
      <div className="setting-row__copy">
        <p className="setting-row__label">{label}</p>
        <p className="setting-row__description">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={`${label} (locked preview)`}
        className={`switch ${checked ? 'is-on' : ''}`}
        disabled
      >
        <span className="switch__thumb" aria-hidden="true" />
      </button>
    </div>
  )
}

export function SettingsPage() {
  const { mode, setMode } = useTheme()

  return (
    <div className="page settings-page">
      <PageHeader
        eyebrow="System"
        title="Settings"
        description="Appearance is active in this preview. Workspace, notification and integration settings unlock once account services exist."
        actions={<Badge tone="neutral">Module 01 preview</Badge>}
      />

      <div className="settings-layout">
        <aside className="settings-nav card" aria-label="Settings sections">
          <p className="settings-nav__label">On this page</p>
          <nav aria-label="Settings navigation">
            <ul className="settings-nav__list">
              {SETTINGS_SECTIONS.map((section) => {
                const Icon = section.icon
                return (
                  <li key={section.id}>
                    <a className="settings-nav__link" href={`#${section.id}`}>
                      <Icon size={16} aria-hidden="true" />
                      {section.label}
                    </a>
                  </li>
                )
              })}
            </ul>
          </nav>
        </aside>

        <div className="settings-content">
          <section
            className="card settings-card"
            id="appearance"
            aria-labelledby="appearance-title"
          >
            <header className="settings-card__header">
              <div>
                <h2 className="type-section" id="appearance-title">
                  Appearance
                </h2>
                <p className="type-small">
                  Choose how LeadPilot looks on this device.
                </p>
              </div>
              <Badge tone="success" dot>
                Active
              </Badge>
            </header>

            <fieldset className="theme-fieldset">
              <legend className="sr-only">Theme preference</legend>
              <div className="theme-options">
                {THEME_MODES.map((item) => {
                  const Icon = MODE_ICONS[item.value]
                  const selected = mode === item.value
                  return (
                    <label
                      key={item.value}
                      className={`theme-option ${selected ? 'is-selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="theme"
                        value={item.value}
                        checked={selected}
                        onChange={() => setMode(item.value)}
                        className="theme-option__radio"
                      />
                      <span
                        className={`theme-option__preview theme-option__preview--${item.value}`}
                        aria-hidden="true"
                      >
                        <span />
                        <span />
                        <span />
                      </span>
                      <span className="theme-option__meta">
                        <span className="theme-option__name">
                          <Icon size={15} aria-hidden="true" />
                          {item.label}
                        </span>
                        <span className="theme-option__description">
                          {item.description}
                        </span>
                      </span>
                      <span className="theme-option__check" aria-hidden="true">
                        {selected ? <Check size={14} /> : null}
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>
            <p className="settings-note">
              Your preference is saved in this browser. Dark mode uses the same
              semantic tokens as light mode, so contrast stays consistent.
            </p>
          </section>

          <section
            className="card settings-card"
            id="workspace"
            aria-labelledby="workspace-title"
          >
            <header className="settings-card__header">
              <div>
                <h2 className="type-section" id="workspace-title">
                  Workspace
                </h2>
                <p className="type-small">
                  Basic workspace identity for this preview.
                </p>
              </div>
              <Badge tone="neutral">Read only</Badge>
            </header>

            <div className="settings-grid">
              <Input
                label="Workspace name"
                defaultValue="LeadPilot Labs"
                disabled
                hint="Editable after workspace services are connected."
              />
              <Input
                label="Workspace URL"
                defaultValue="leadpilot-labs"
                disabled
                hint="Used for shareable links and sign-in later."
              />
              <Input
                label="Primary region"
                defaultValue="US East (N. Virginia)"
                disabled
                hint="Data residency controls arrive with the backend."
              />
              <Input
                label="Default currency"
                defaultValue="USD — United States dollar"
                disabled
              />
            </div>
          </section>

          <section
            className="card settings-card"
            id="notifications"
            aria-labelledby="notifications-title"
          >
            <header className="settings-card__header">
              <div>
                <h2 className="type-section" id="notifications-title">
                  Notifications
                </h2>
                <p className="type-small">
                  Preview of the alert preferences surface.
                </p>
              </div>
              <Badge tone="warning">Locked preview</Badge>
            </header>

            <div className="settings-rows">
              <PreviewToggle
                label="Weekly pipeline digest"
                description="A Monday summary of pipeline movement and stalled deals."
                checked
              />
              <PreviewToggle
                label="Lead assignment alerts"
                description="Notify me when a high-intent lead is assigned to me."
                checked
              />
              <PreviewToggle
                label="Enrichment completion"
                description="Tell me when a batch of records finishes enriching."
                checked={false}
              />
              <PreviewToggle
                label="Product updates"
                description="Occasional updates about new LeadPilot capabilities."
                checked={false}
              />
            </div>
            <p className="settings-note">
              These controls are intentionally disabled. No notification
              channels are connected in Module 01.
            </p>
          </section>

          <section
            className="card settings-card"
            id="api"
            aria-labelledby="api-title"
          >
            <header className="settings-card__header">
              <div>
                <h2 className="type-section" id="api-title">
                  API connection
                </h2>
                <p className="type-small">
                  The single integration point reserved for later modules.
                </p>
              </div>
              <Badge tone={API_BASE_URL ? 'info' : 'neutral'} dot>
                {API_BASE_URL ? 'Base URL configured' : 'Not configured'}
              </Badge>
            </header>

            <Input
              label="API base URL"
              value={
                API_BASE_URL ||
                'No base URL set — requests would use the current origin'
              }
              readOnly
              disabled
              hint="Set VITE_API_BASE_URL in a local .env file to point at your backend."
            />

            <div className="api-detail">
              <div>
                <p className="settings-label">Frontend service layer</p>
                <code className="inline-code">src/services/api.js</code>
              </div>
              <div>
                <p className="settings-label">Expected environment key</p>
                <code className="inline-code">VITE_API_BASE_URL</code>
              </div>
            </div>

            <p className="settings-note">
              Module 01 makes no network requests. Pages marked “Awaiting
              implementation” contain no live data and cannot mutate workspace
              records.
            </p>
          </section>

          <section
            className="card settings-card"
            id="about"
            aria-labelledby="about-build-title"
          >
            <header className="settings-card__header">
              <div>
                <h2 className="type-section" id="about-build-title">
                  Build information
                </h2>
                <p className="type-small">
                  Reference details for this interface preview.
                </p>
              </div>
            </header>

            <dl className="build-list">
              <div>
                <dt>Module</dt>
                <dd>01 — Premium UI/UX design system</dd>
              </div>
              <div>
                <dt>Interface version</dt>
                <dd>0.1.0 preview</dd>
              </div>
              <div>
                <dt>Application</dt>
                <dd>React · Vite · React Router</dd>
              </div>
              <div>
                <dt>Data mode</dt>
                <dd>Local demo data only</dd>
              </div>
              <div>
                <dt>Authentication</dt>
                <dd>Not implemented in this module</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  )
}

export default SettingsPage
