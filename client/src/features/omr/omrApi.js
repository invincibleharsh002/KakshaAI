import { apiClient } from '../../services/api.js'

export async function listOmrAssessments() {
  const { data } = await apiClient.get('/omr/assessments')
  return data.items || []
}

export async function downloadCustomOmrPdf(payload) {
  const response = await apiClient.post('/omr/custom', payload, {
    responseType: 'blob',
  })
  return response.data
}

export async function fetchCustomOmrLayout(payload) {
  const { data } = await apiClient.post('/omr/custom', payload, {
    params: { format: 'json' },
  })
  return data
}

export async function fetchOmrConfig(assessmentId) {
  const { data } = await apiClient.get(`/assessments/${assessmentId}/omr/config`)
  return data
}

export async function downloadOmrPdf(assessmentId, payload) {
  const response = await apiClient.post(`/assessments/${assessmentId}/omr`, payload, {
    responseType: 'blob',
  })
  return response.data
}

export async function downloadOmrAnswerKeyPdf(assessmentId, setCode = 'A') {
  const response = await apiClient.get(`/assessments/${assessmentId}/omr/key`, {
    params: { setCode, format: 'pdf' },
    responseType: 'blob',
  })
  return response.data
}

export async function scoreOmrBatchApi(assessmentId, payload) {
  const { data } = await apiClient.post(`/assessments/${assessmentId}/omr/score`, payload)
  return data
}

export async function downloadOmrResultsCsv(assessmentId) {
  const response = await apiClient.get(`/assessments/${assessmentId}/omr/results.csv`, {
    responseType: 'blob',
  })
  return response.data
}

export async function fetchOmrAnalytics(assessmentId) {
  const { data } = await apiClient.get(`/assessments/${assessmentId}/omr/analytics`)
  return data
}
