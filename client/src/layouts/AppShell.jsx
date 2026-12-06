import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { SlideOverDrawer } from '../components/common'
import { useWorkspace } from '../hooks/useWorkspace.js'
import Sidebar, { SidebarContent } from './Sidebar.jsx'
import Topbar from './Topbar.jsx'
import './AppShell.css'

/**
 * Persistent application layout providing desktop sidebar, responsive mobile drawer, and sticky topbar.
 */
function AppShell() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const { health } = useWorkspace()

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <Sidebar healthState={health.state} />

      <SlideOverDrawer
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        title="KakshaAI Navigation"
        side="left"
        className="sidebar-mobile-drawer"
      >
        <SidebarContent
          healthState={health.state}
          onNavigate={() => setMobileNavOpen(false)}
        />
      </SlideOverDrawer>

      <div className="main-content">
        <Topbar onOpenMobileNav={() => setMobileNavOpen(true)} />
        <main className="page-content" id="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export default AppShell
