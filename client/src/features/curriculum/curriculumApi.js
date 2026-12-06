import { apiClient, normalizeApiError } from '../../services/api.js'

export async function fetchTopics(filters, signal) {
  try {
    const { data } = await apiClient.get('/curriculum/topics', {
      params: filters,
      signal,
    })
    return data
  } catch (error) {
    const normalized = normalizeApiError(error, 'Failed to load curriculum topics')
    if (normalized.canceled) throw error
    throw new Error(normalized.message)
  }
}

export async function createTopic(payload) {
  try {
    const { data } = await apiClient.post('/curriculum/topics', payload)
    return data.topic
  } catch (error) {
    const normalized = normalizeApiError(error, 'Failed to create topic')
    throw new Error(normalized.message)
  }
}

export async function updateTopic(id, payload) {
  try {
    const { data } = await apiClient.patch(`/curriculum/topics/${id}`, payload)
    return data.topic
  } catch (error) {
    const normalized = normalizeApiError(error, 'Failed to update topic')
    throw new Error(normalized.message)
  }
}

export async function deleteTopic(id) {
  try {
    const { data } = await apiClient.delete(`/curriculum/topics/${id}`)
    return data
  } catch (error) {
    const normalized = normalizeApiError(error, 'Failed to delete topic')
    throw new Error(normalized.message)
  }
}

export async function seedChapterTopics(payload) {
  try {
    const { data } = await apiClient.post('/curriculum/topics/seed', payload)
    return data
  } catch (error) {
    const normalized = normalizeApiError(error, 'Failed to seed starter topics')
    throw new Error(normalized.message)
  }
}

export async function fetchCorpusStatus(filters, signal) {
  try {
    const { data } = await apiClient.get('/curriculum/corpus', {
      params: filters,
      signal,
    })
    return data
  } catch (error) {
    const normalized = normalizeApiError(error, 'Failed to inspect NCERT corpus')
    if (normalized.canceled) throw error
    throw new Error(normalized.message)
  }
}

export async function ingestCorpusPdf(payload) {
  try {
    const { data } = await apiClient.post('/curriculum/corpus/ingest', payload, {
      timeout: 60000,
    })
    return data
  } catch (error) {
    const normalized = normalizeApiError(error, 'Failed to index NCERT PDF')
    throw new Error(normalized.message)
  }
}

export async function searchCurriculumChunks(params, signal) {
  try {
    const { data } = await apiClient.get('/curriculum/chunks/search', {
      params,
      signal,
      timeout: 20000,
    })
    return data
  } catch (error) {
    const normalized = normalizeApiError(error, 'Failed to search NCERT chunks')
    if (normalized.canceled) throw error
    throw new Error(normalized.message)
  }
}
