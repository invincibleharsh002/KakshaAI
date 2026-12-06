import { useState } from 'react'
import { BookMarked, ChevronDown, Menu } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { Button, SlideOverDrawer, StatusPill } from '../components/common'
import { useWorkspace } from '../hooks/useWorkspace.js'
import { findRouteMeta } from './navigation.js'

const HEALTH_BADGE_MAP = {
  ok: { status: 'ok', label: 'Connected' },
  degraded: { status: 'degraded', label: 'DB disconnected' },
  loading: { status: 'loading', label: 'Checking API' },
  error: { status: 'error', label: 'Backend offline' },
}

/**
 * Sticky application topbar with mobile menu trigger, breadcrumb, chapter scope picker, and live health pill.
 */
function Topbar({ onOpenMobileNav }) {
  const { pathname } = useLocation()
  const { subjects, activeSubject, activeChapter, setActiveScope, health } = useWorkspace()
  const [scopeDrawerOpen, setScopeDrawerOpen] = useState(false)

  const routeMeta = findRouteMeta(pathname)
  const badge = HEALTH_BADGE_MAP[health.state] || HEALTH_BADGE_MAP.loading

  return (
    <>
      <header className="topbar">
        <div className="topbar-left">
          <Button
            variant="secondary"
            size="sm"
            className="mobile-nav-trigger"
            onClick={onOpenMobileNav}
            aria-label="Open navigation menu"
            icon={<Menu size={16} aria-hidden="true" />}
          >
            Menu
          </Button>
          <div className="breadcrumb" aria-label="Breadcrumb">
            <span className="breadcrumb-root">Teacher Studio</span>
            <span className="breadcrumb-divider" aria-hidden="true">/</span>
            <strong>{routeMeta.label}</strong>
          </div>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="scope-trigger"
            onClick={() => setScopeDrawerOpen(true)}
            aria-label={`Change active chapter: ${activeSubject.classLevel} ${activeSubject.subject}, Chapter ${activeChapter.number}`}
          >
            <BookMarked size={14} aria-hidden="true" />
            <span className="scope-trigger-label">
              {activeSubject.classLevel} {activeSubject.subject} · Ch. {activeChapter.number}
            </span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>

          <Link
            to="/system"
            className="topbar-health-link"
            aria-label={`System status: ${badge.label}`}
          >
            <StatusPill status={badge.status} label={badge.label} live />
          </Link>
        </div>
      </header>

      <SlideOverDrawer
        open={scopeDrawerOpen}
        onClose={() => setScopeDrawerOpen(false)}
        title="Active Chapter Workspace"
      >
        <div className="scope-drawer-form">
          <p className="scope-meta-box">
            <strong>Contextual Workspace Filter</strong>
            Selecting your Board, Class, Subject, and Chapter keeps planning, assessment
            drafting, diagnostics, and remediation aligned to the same NCERT scope.
          </p>

          <div className="scope-field">
            <label htmlFor="workspace-subject-select">Board, Class & Subject</label>
            <select
              id="workspace-subject-select"
              className="scope-select"
              value={activeSubject.id}
              onChange={(event) => {
                const nextSubject = subjects.find((s) => s.id === event.target.value)
                const firstChapter = nextSubject?.chapters[0]?.number ?? 1
                setActiveScope(event.target.value, firstChapter)
              }}
            >
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.board} · {subject.classLevel} · {subject.subject}
                </option>
              ))}
            </select>
          </div>

          <div className="scope-field">
            <label htmlFor="workspace-chapter-select">NCERT Chapter</label>
            <select
              id="workspace-chapter-select"
              className="scope-select"
              value={activeChapter.number}
              onChange={(event) =>
                setActiveScope(activeSubject.id, Number(event.target.value))
              }
            >
              {activeSubject.chapters.map((chapter) => (
                <option key={chapter.number} value={chapter.number}>
                  Ch. {chapter.number} — {chapter.title}
                </option>
              ))}
            </select>
          </div>

          <div className="scope-meta-box">
            <strong>Knowledge Corpus Status</strong>
            <span>{activeSubject.corpusLabel}</span>
            {activeChapter.sourceFile ? (
              <div>Source PDF detected: <code>{activeChapter.sourceFile}</code></div>
            ) : (
              <div>No local PDF indexed for this track yet.</div>
            )}
          </div>

          <Button onClick={() => setScopeDrawerOpen(false)}>Done</Button>
        </div>
      </SlideOverDrawer>
    </>
  )
}

export default Topbar
