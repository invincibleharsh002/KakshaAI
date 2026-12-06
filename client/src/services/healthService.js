import { apiClient, normalizeApiError } from './api.js'

/**
 * Queries GET /api/health and maps healthy, degraded (DB down), and offline states.
 */
export async function fetchSystemHealth(signal) {
  try {
    const { data } = await apiClient.get('/health', {
      signal,
      timeout: 5000,
      validateStatus: (status) => status === 200 || status === 503,
    })

    const isOk = data?.status === 'ok' && data?.db === 'connected'
    const isDegraded = data?.status === 'degraded' || (data?.status === 'ok' && data?.db !== 'connected')

    return {
      state: isOk ? 'ok' : isDegraded ? 'degraded' : 'error',
      db: data?.db || 'unknown',
      uptime: typeof data?.uptime === 'number' ? data.uptime : null,
      checks: data?.checks || null,
      checkedAt: new Date(),
      message: isOk
        ? null
        : isDegraded
          ? 'API is reachable, but MongoDB is disconnected.'
          : 'The API returned an unexpected health payload.',
    }
  } catch (error) {
    const normalized = normalizeApiError(error, 'Backend is unavailable')
    if (normalized.canceled) {
      throw error
    }

    return {
      state: 'error',
      db: 'unavailable',
      uptime: null,
      checks: null,
      checkedAt: new Date(),
      message: normalized.message,
    }
  }
}

/**
 * Formats process uptime seconds into a concise human-readable duration.
 */
export function formatUptime(seconds) {
  if (typeof seconds !== 'number' || Number.isNaN(seconds)) {
    return '--'
  }

  const totalMinutes = Math.floor(seconds / 60)
  const days = Math.floor(totalMinutes / 1440)
  const hours = Math.floor((totalMinutes % 1440) / 60)
  const minutes = totalMinutes % 60

  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}
