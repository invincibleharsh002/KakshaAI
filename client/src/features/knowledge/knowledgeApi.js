import { apiClient } from '../../services/api.js'

export async function searchKnowledgeChunks({ query, chapterNo, topK = 5 }, signal) {
  const payload = {
    query,
    topK,
  }
  if (chapterNo !== '' && chapterNo !== null && chapterNo !== undefined) {
    payload.chapterNo = Number(chapterNo)
  }

  const { data } = await apiClient.post('/knowledge/search', payload, { signal })
  return data
}
