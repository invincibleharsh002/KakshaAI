import { apiClient } from '../../services/api.js'

export async function fetchDefaultPreboardBlueprint() {
  const response = await apiClient.get('/assessments/preboard/default-blueprint')
  return response.data
}

export async function fetchPreboardTopics() {
  const response = await apiClient.get('/topics')
  return response.data
}

export async function fetchBankQuestions(params = {}) {
  const response = await apiClient.get('/questions', { params })
  return response.data
}

export async function approveBankQuestion(id) {
  const response = await apiClient.patch(`/questions/${id}/approve`)
  return response.data
}

export async function generatePreboardPaper(blueprint) {
  const response = await apiClient.post('/assessments/preboard', blueprint)
  return response.data
}

export async function fetchPreboardAssessment(id) {
  const response = await apiClient.get(`/assessments/${id}`)
  return response.data
}

export async function fetchChapterTestPresets() {
  const response = await apiClient.get('/assessments/chapter/presets')
  return response.data
}

export async function generateChapterAssessmentApi(payload) {
  const response = await apiClient.post('/assessments/chapter', payload)
  return response.data
}
