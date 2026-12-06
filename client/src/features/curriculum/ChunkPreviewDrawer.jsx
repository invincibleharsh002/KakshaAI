import { useCallback, useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import {
  AlertBanner,
  Badge,
  Button,
  EmptyState,
  Skeleton,
  SlideOverDrawer,
} from '../../components/common'
import { searchCurriculumChunks } from './curriculumApi.js'

function renderHighlightedText(text, query) {
  const trimmed = query.trim()
  if (!trimmed) return text

  const terms = trimmed
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))

  if (terms.length === 0) return text

  const regex = new RegExp(`(${terms.join('|')})`, 'gi')
  const parts = text.split(regex)

  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <mark key={`${part}-${index}`} className="chunk-highlight">
        {part}
      </mark>
    ) : (
      part
    ),
  )
}

/**
 * Slide-over NCERT Reference & Chunk Inspector with live RAG retrieval testing.
 */
function ChunkPreviewDrawer({
  open,
  onClose,
  activeSubject,
  activeChapter,
  selectedFile = null,
}) {
  const controllerRef = useRef(null)
  const [query, setQuery] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState(null)
  const [result, setResult] = useState({
    source: null,
    dbConnected: true,
    chunks: [],
  })

  const runSearch = useCallback(
    async (searchText) => {
      controllerRef.current?.abort()
      const controller = new AbortController()
      controllerRef.current = controller

      setLoading(true)
      setErrorMessage(null)

      try {
        const data = await searchCurriculumChunks(
          {
            subject: activeSubject.subject,
            chapterNumber: selectedFile ? undefined : activeChapter.number,
            relativePath: selectedFile?.relativePath,
            q: searchText,
            limit: 12,
          },
          controller.signal,
        )
        if (!controller.signal.aborted) {
          setResult(data)
          setSubmittedQuery(searchText)
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setErrorMessage(error.message)
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    },
    [activeSubject.subject, activeChapter.number, selectedFile],
  )

  useEffect(() => {
    if (!open) return undefined
    const controller = new AbortController()
    controllerRef.current = controller

    searchCurriculumChunks(
      {
        subject: activeSubject.subject,
        chapterNumber: selectedFile ? undefined : activeChapter.number,
        relativePath: selectedFile?.relativePath,
        q: '',
        limit: 12,
      },
      controller.signal,
    )
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult(data)
          setSubmittedQuery('')
          setErrorMessage(null)
          setLoading(false)
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setErrorMessage(error.message)
          setLoading(false)
        }
      })

    return () => controller.abort()
  }, [open, activeSubject.subject, activeChapter.number, selectedFile])

  function handleSubmit(event) {
    event.preventDefault()
    void runSearch(query)
  }

  const drawerTitle = selectedFile
    ? `NCERT Inspector · ${selectedFile.sourceFile}`
    : `NCERT Inspector · Ch. ${activeChapter.number}`

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      title={drawerTitle}
      className="chunk-drawer"
    >
      <form className="chunk-search-form" onSubmit={handleSubmit}>
        <input
          className="field-control"
          type="search"
          placeholder="Search concept, theorem, or formula (e.g. discriminant)"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search NCERT chunks"
        />
        <Button
          type="submit"
          size="md"
          loading={loading}
          icon={<Search size={15} aria-hidden="true" />}
        >
          Search
        </Button>
      </form>

      <div className="chunk-search-meta">
        {result.source === 'mongodb' && (
          <Badge tone="success" dot>
            MongoDB Indexed Knowledge Base
          </Badge>
        )}
        {result.source === 'local-pdf-preview' && (
          <Badge tone="warning" dot>
            {result.dbConnected
              ? 'Local PDF Preview (not yet indexed in DB)'
              : 'Local PDF Preview (MongoDB offline)'}
          </Badge>
        )}
        <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
          {result.chunks.length} passage{result.chunks.length === 1 ? '' : 's'} shown
        </span>
      </div>

      {errorMessage && (
        <AlertBanner
          tone="danger"
          title="Could not inspect NCERT passages"
          message={errorMessage}
        />
      )}

      {loading ? (
        <div className="chunk-cards">
          <Skeleton height="110px" />
          <Skeleton height="110px" />
          <Skeleton height="110px" />
        </div>
      ) : result.chunks.length === 0 ? (
        <EmptyState
          icon={<Search size={20} />}
          title="No matching passages found"
          description={
            submittedQuery
              ? `No text chunks matched "${submittedQuery}" in this chapter scope. Try another term or clear the query.`
              : 'No PDF corpus file is mapped to the current chapter yet.'
          }
          actions={
            submittedQuery ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setQuery('')
                  void runSearch('')
                }}
              >
                Clear search
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="chunk-cards">
          {result.chunks.map((chunk) => (
            <article key={chunk._id} className="chunk-card">
              <div className="chunk-card-header">
                <h3 className="chunk-heading">
                  {chunk.heading || chunk.chapterTitle || chunk.sourceFile}
                </h3>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <Badge tone="neutral">p. {chunk.pageNumber}</Badge>
                  <Badge tone="info">#{chunk.chunkIndex + 1}</Badge>
                </div>
              </div>
              <p className="chunk-content">
                {renderHighlightedText(chunk.content, submittedQuery)}
              </p>
            </article>
          ))}
        </div>
      )}
    </SlideOverDrawer>
  )
}

export default ChunkPreviewDrawer
