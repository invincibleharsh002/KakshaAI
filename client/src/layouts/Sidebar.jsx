import { Link, NavLink } from 'react-router-dom'
import { NAV_SECTIONS } from './navigation.js'

const FOOTER_LABELS = {
  ok: 'API & MongoDB connected',
  degraded: 'API online · DB disconnected',
  loading: 'Checking services...',
  error: 'Backend offline',
}

/**
 * Shared navigation content rendered inside both the desktop sidebar and mobile drawer.
 */
function SidebarContent({ healthState, onNavigate }) {
  const dotClass =
    healthState === 'degraded'
      ? 'sidebar-footer-dot dot-degraded'
      : healthState === 'error'
        ? 'sidebar-footer-dot dot-error'
        : 'sidebar-footer-dot'

  return (
    <div className="sidebar-nav-surface">
      <Link className="brand" to="/" onClick={onNavigate} aria-label="KakshaAI overview">
        <span className="brand-mark" aria-hidden="true">K</span>
        <span className="brand-copy">
          <strong>KakshaAI</strong>
          <span>TEACHER STUDIO</span>
        </span>
      </Link>

      <nav className="sidebar-sections" aria-label="Primary navigation">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            <p className="sidebar-section-label">{section.label}</p>
            {section.items.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    isActive ? 'sidebar-link active' : 'sidebar-link'
                  }
                >
                  <Icon size={16} className="sidebar-link-icon" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="sidebar-note">
        <span className="note-icon" aria-hidden="true">K</span>
        <p className="sidebar-note-title">Teacher-in-the-loop</p>
        <p className="sidebar-note-copy">
          Every AI-generated plan, item, and remedial step stays an editable draft until approved.
        </p>
      </div>

      <div className="sidebar-footer">
        <span className={dotClass} aria-hidden="true" />
        <span>{FOOTER_LABELS[healthState] || FOOTER_LABELS.loading}</span>
      </div>
    </div>
  )
}

/**
 * Fixed desktop sidebar shell.
 */
function Sidebar({ healthState }) {
  return (
    <aside className="sidebar-desktop" aria-label="Workspace sidebar">
      <SidebarContent healthState={healthState} />
    </aside>
  )
}

export { SidebarContent }
export default Sidebar
