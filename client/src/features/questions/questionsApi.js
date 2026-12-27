import { apiClient } from '../../services/api.js'

export async function generateQuestionsApi(payload) {
  const { data } = await apiClient.post('/questions/generate', payload, {
    timeout: 90000,
  })
  return data
}

export async function listQuestionsApi(params = {}) {
  const { data } = await apiClient.get('/questions', { params })
  return data
}

export async function approveQuestionApi(id) {
  const { data } = await apiClient.patch(`/questions/${id}/approve`)
  return data
}

export async function updateQuestionApi(id, payload) {
  const { data } = await apiClient.patch(`/questions/${id}`, payload)
  return data
}

export async function rejectQuestionApi(id, reason) {
  const { data } = await apiClient.patch(`/questions/${id}/reject`, { reason })
  return data
}
