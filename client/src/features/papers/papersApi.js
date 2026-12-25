import { apiClient } from '../../services/api.js'

export async function fetchServerBoardLibrary(params = {}) {
  const response = await apiClient.get('/papers/library', { params })
  return response.data
}

export async function fetchPyqPapers(params = {}) {
  const response = await apiClient.get('/papers/pyq', { params })
  return response.data
}

export async function uploadPyqPaper(file, metadata) {
  const form = new FormData()
  form.append('file', file)
  Object.entries(metadata).forEach(([key, value]) => form.append(key, value))
  const response = await apiClient.post('/papers/pyq/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 45000,
  })
  return response.data
}

export async function fetchSamplePapers(params = {}) {
  const response = await apiClient.get('/sample-papers', { params })
  return response.data
}

export async function generateSamplePaper(payload) {
  const response = await apiClient.post('/sample-papers/generate', payload, {
    timeout: 45000,
  })
  return response.data
}

export async function getSamplePaper(id) {
  const response = await apiClient.get(`/sample-papers/${id}`)
  return response.data
}

export async function patchSamplePaper(id, payload) {
  const response = await apiClient.patch(`/sample-papers/${id}`, payload)
  return response.data
}
