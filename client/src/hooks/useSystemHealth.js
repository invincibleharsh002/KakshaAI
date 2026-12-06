import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchSystemHealth } from '../services/healthService.js'

const INITIAL_HEALTH = {
  state: 'loading',
  db: null,
  uptime: null,
  checks: null,
  checkedAt: null,
  message: null,
  refreshing: true,
}

/**
 * Shared hook that fetches and refreshes backend health status with safe abort handling.
 */
export function useSystemHealth() {
  const controllerRef = useRef(null)
  const [health, setHealth] = useState(INITIAL_HEALTH)

  const refresh = useCallback(async () => {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller

    setHealth((current) => ({ ...current, refreshing: true }))

    try {
      const result = await fetchSystemHealth(controller.signal)
      if (!controller.signal.aborted) {
        setHealth({ ...result, refreshing: false })
      }
    } catch {
      if (!controller.signal.aborted) {
        setHealth((current) => ({
          ...current,
          state: 'error',
          db: 'unavailable',
          checkedAt: new Date(),
          message: 'Backend is unavailable',
          refreshing: false,
        }))
      }
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    controllerRef.current = controller

    fetchSystemHealth(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setHealth({ ...result, refreshing: false })
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setHealth((current) => ({
            ...current,
            state: 'error',
            db: 'unavailable',
            checkedAt: new Date(),
            message: 'Backend is unavailable',
            refreshing: false,
          }))
        }
      })

    return () => controller.abort()
  }, [])

  return { health, refresh }
}
