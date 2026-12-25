import { useState } from 'react'
import { BookOpen, Search } from 'lucide-react'
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
} from '../../components/common'
import MathText from '../../components/common/MathText.jsx'
import { normalizeApiError } from '../../services/api.js'
import { searchKnowledgeChunks } from './knowledgeApi.js'
import './KnowledgeSearch.css'

const CLASS_10_MATHS_CHAPTERS = [
  { number: 1, title: 'Real Numbers' },
  { number: 2, title: 'Polynomials' },
  { number: 3, title: 'Pair of Linear Equations in Two Variables' },
  { number: 4, title: 'Quadratic Equations' },
  { number: 5, title: 'Arithmetic Progressions' },
  { number: 6, title: 'Triangles' },
  { number: 7, title: 'Coordinate Geometry' },
  { number: 8, title: 'Introduction to Trigonometry' },
  { number: 9, title: 'Some Applications of Trigonometry' },
  { number: 10, title: 'Circles' },
  { number: 12, title: 'Areas Related to Circles' },
  { number: 13, title: 'Surface Areas and Volumes' },
  { number: 14, title: 'Statistics' },
  { number: 15, title: 'Probability' },
]

const SAMPLE_QUERIES = [
  'discriminant and nature of roots of a quadratic equation',
  'sum of first n terms of an arithmetic progression',
  'basic proportionality theorem for triangles',
]

function KnowledgeSearchPage() {
  const [query, setQuery] = useState('')
  const [chapterNo, setChapterNo] = useState('')
  const [topK, setTopK] = useState(5)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [response, setResponse] = useState(null)

  const runSearch = async (searchText = query) => {
    const trimmed = searchText.trim()
    if (!trimmed) {
      setError('Enter a concept, theorem, or formula query to search the NCERT knowledge base.')
      return
    }
    if (trimmed.length > 300) {
      setError('Query must be at most 300 characters.')
      return
    }

    setLoading(true)
    setError(null)
    try {
      const data = await searchKnowledgeChunks({
        query: trimmed,
        chapterNo: chapterNo === '' ? undefined : Number(chapterNo),
        topK: Number(topK) || 5,
      })
      setResponse(data)
    } catch (err) {
      const normalized = normalizeApiError(err, 'Knowledge search failed.')
      setError(normalized.message)
      setResponse(null)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    runSearch()
  }

  const handleSampleClick = (sample) => {
    setQuery(sample)
    runSearch(sample)
  }

  return (
    <div className="knowledge-search-page">
      <section className="knowledge-hero">
        <div>
          <p className="knowledge-hero-kicker">NCERT VECTOR KNOWLEDGE BASE</p>
          <h1>Knowledge Search</h1>
          <p>
            Semantic search over indexed CBSE Class X Mathematics chunks using Gemini embeddings,
            Atlas Vector Search (with automatic cosine fallback), and KaTeX math rendering.
          </p>
        </div>
      </section>

      {error && (
        <AlertBanner tone="danger" title="Search error" message={error} />
      )}

      <Card>
        <CardHeader>
          <div>
            <h2 className="section-card-title">Semantic Retrieval Query</h2>
            <p className="section-card-subtitle">
              Search by concept, theorem, or formula (up to 300 characters)
            </p>
          </div>
        </CardHeader>
        <CardBody>
          <form className="knowledge-form" onSubmit={handleSubmit}>
            <div className="knowledge-form-row">
              <div className="knowledge-field">
                <div className="knowledge-field-label-row">
                  <label htmlFor="knowledge-query-input">Query</label>
                  <span className="knowledge-char-count">{query.length} / 300</span>
                </div>
                <input
                  id="knowledge-query-input"
                  type="text"
                  maxLength={300}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="e.g. How does the discriminant determine real roots?"
                />
              </div>

              <div className="knowledge-field">
                <label htmlFor="knowledge-chapter-select">Chapter (optional)</label>
                <select
                  id="knowledge-chapter-select"
                  value={chapterNo}
                  onChange={(e) => setChapterNo(e.target.value)}
                >
                  <option value="">All Chapters</option>
                  {CLASS_10_MATHS_CHAPTERS.map((ch) => (
                    <option key={ch.number} value={ch.number}>
                      Ch. {ch.number} — {ch.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="knowledge-field">
                <label htmlFor="knowledge-topk-select">Top K</label>
                <select
                  id="knowledge-topk-select"
                  value={topK}
                  onChange={(e) => setTopK(Number(e.target.value))}
                >
                  <option value={3}>Top 3</option>
                  <option value={5}>Top 5</option>
                  <option value={10}>Top 10</option>
                </select>
              </div>

              <Button type="submit" loading={loading} icon={<Search size={15} />}>
                Search
              </Button>
            </div>

            <div className="knowledge-suggestions">
              <span>Try:</span>
              {SAMPLE_QUERIES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  className="knowledge-suggestion-chip"
                  onClick={() => handleSampleClick(sample)}
                >
                  {sample}
                </button>
              ))}
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <h2 className="section-card-title">Retrieved Chunks</h2>
            <p className="section-card-subtitle">
              Ranked by cosine similarity with LaTeX formulas rendered via KaTeX
            </p>
          </div>
          {response && (
            <Badge tone={response.retrievalPath === 'atlas-vector-search' ? 'success' : 'sage'}>
              {response.retrievalPath === 'atlas-vector-search'
                ? 'Atlas $vectorSearch'
                : 'In-Node Cosine Fallback'}
            </Badge>
          )}
        </CardHeader>
        <CardBody>
          {!response ? (
            <EmptyState
              icon={<BookOpen size={28} />}
              title="Search the NCERT knowledge base"
              description="Enter a CBSE Class X Mathematics query above and optionally filter by chapter to inspect matching embedded chunks."
            />
          ) : response.results.length === 0 ? (
            <EmptyState
              icon={<Search size={28} />}
              title="No matching chunks found"
              description="Make sure you have ingested markdown chapters with embeddings (npm run ingest -- --sample) and try broadening the chapter filter."
            />
          ) : (
            <div>
              <div className="knowledge-results-meta">
                <span>
                  Showing <strong>{response.results.length}</strong> result(s) for{' '}
                  <strong>&ldquo;{response.query}&rdquo;</strong>
                </span>
              </div>

              <div className="knowledge-results-list">
                {response.results.map((item, idx) => (
                  <article className="knowledge-result-card" key={item.id || idx}>
                    <div className="knowledge-result-header">
                      <h3 className="knowledge-result-title">
                        {item.heading || `Chunk ${idx + 1}`}
                      </h3>
                      <div className="knowledge-result-badges">
                        <Badge tone="sage">
                          {item.chapterNo ? `Ch. ${item.chapterNo}` : 'NCERT'}
                          {item.chapter ? ` · ${item.chapter}` : ''}
                        </Badge>
                        <Badge tone="info">Score: {Number(item.score).toFixed(4)}</Badge>
                      </div>
                    </div>
                    <div className="knowledge-result-body">
                      <MathText text={item.text} />
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  )
}

export default KnowledgeSearchPage
