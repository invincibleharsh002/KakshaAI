import { useCallback, useMemo, useState } from 'react'
import { useSystemHealth } from '../hooks/useSystemHealth.js'
import { DEFAULT_SCOPE, SUBJECT_OPTIONS } from './workspaceCatalog.js'
import { WorkspaceContext } from './workspaceContextInstance.js'

const STORAGE_KEY = 'kakshaai.workspace.scope'

function readInitialScope() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_SCOPE
    const parsed = JSON.parse(raw)
    const subject = SUBJECT_OPTIONS.find((item) => item.id === parsed.subjectId)
    if (!subject) return DEFAULT_SCOPE
    const chapter = subject.chapters.find((c) => c.number === parsed.chapterNumber)
    return {
      subjectId: subject.id,
      chapterNumber: chapter ? chapter.number : subject.chapters[0].number,
    }
  } catch {
    return DEFAULT_SCOPE
  }
}

/**
 * Provides active curriculum scope selection and live platform health state.
 */
export function WorkspaceProvider({ children }) {
  const [scope, setScope] = useState(readInitialScope)
  const { health, refresh: refreshHealth } = useSystemHealth()

  const setActiveScope = useCallback((nextSubjectId, nextChapterNumber) => {
    const subject =
      SUBJECT_OPTIONS.find((item) => item.id === nextSubjectId) || SUBJECT_OPTIONS[0]
    const chapter =
      subject.chapters.find((item) => item.number === Number(nextChapterNumber)) ||
      subject.chapters[0]

    const next = {
      subjectId: subject.id,
      chapterNumber: chapter.number,
    }

    setScope(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage quota or private-mode restrictions.
    }
  }, [])

  const value = useMemo(() => {
    const activeSubject =
      SUBJECT_OPTIONS.find((item) => item.id === scope.subjectId) || SUBJECT_OPTIONS[0]
    const activeChapter =
      activeSubject.chapters.find((item) => item.number === scope.chapterNumber) ||
      activeSubject.chapters[0]

    return {
      subjects: SUBJECT_OPTIONS,
      activeSubject,
      activeChapter,
      setActiveScope,
      health,
      refreshHealth,
    }
  }, [scope, setActiveScope, health, refreshHealth])

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}
