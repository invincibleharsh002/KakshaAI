import axios from 'axios'

/**
 * Shared Axios HTTP client configured for the /api backend proxy.
 */
export const apiClient = axios.create({
  baseURL: '/api',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
})

/**
 * Normalizes Axios and network errors into a consistent user-facing shape.
 */
export function normalizeApiError(error, fallbackMessage = 'Request failed') {
  if (error?.code === 'ERR_CANCELED') {
    return { canceled: true, message: 'Request canceled', status: null }
  }

  const status = error?.response?.status ?? null
  const serverMessage = error?.response?.data?.message

  let message = serverMessage || error?.message || fallbackMessage
  if (!serverMessage && (status === 502 || status === 504)) {
    message = 'Backend API is offline or unreachable on port 5000'
  }

  return {
    canceled: false,
    status,
    message,
  }
}
