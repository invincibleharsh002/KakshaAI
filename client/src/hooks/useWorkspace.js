import { useContext } from 'react'
import { WorkspaceContext } from '../store/workspaceContextInstance.js'

/**
 * Accesses active curriculum scope and live backend health inside the workspace.
 */
export function useWorkspace() {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider')
  }
  return ctx
}
