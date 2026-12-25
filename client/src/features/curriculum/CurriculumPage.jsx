import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Database,
  FileText,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  Skeleton,
} from '../../components/common'
import { useWorkspace } from '../../hooks/useWorkspace.js'
import ChunkPreviewDrawer from './ChunkPreviewDrawer.jsx'
import {
  createTopic,
  deleteTopic,
  fetchCorpusStatus,
  fetchTopics,
  ingestCorpusPdf,
  seedChapterTopics,
  updateTopic,
} from './curriculumApi.js'
import TopicFormModal from './TopicFormModal.jsx'
import TopicTable from './TopicTable.jsx'
import './Curriculum.css'

function formatFileSize(bytes) {
  if (!bytes) return '0 KB'
  const mb = bytes / (1024 * 1024)
  if (mb >= 1) return `${mb.toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function CurriculumPage() {
  const { subjects, activeSubject, activeChapter, setActiveScope } = useWorkspace()
  const controllerRef = useRef(null)

  const [topicsState, setTopicsState] = useState({
    loading: true,
    error: null,
    topics: [],
    summary: { count: 0, totalWeightage: 0, isBalanced: false },
  })
  const [corpusState, setCorpusState] = useState({
    loading: true,
    error: null,
    dbConnected: true,
    files: [],
    totalIndexedChunks: 0,
  })

  const [modalOpen, setModalOpen] = useState(false)
  const [editingTopic, setEditingTopic] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [seeding, setSeeding] = useState(false)
  const [ingestingPath, setIngestingPath] = useState(null)
  const [actionNotice, setActionNotice] = useState(null)
  const [inspectorState, setInspectorState] = useState({
    open: false,
    selectedFile: null,
  })

  const applyLoadedResults = useCallback((topicsResult, corpusResult) => {
    if (topicsResult.status === 'fulfilled') {
      setTopicsState({
        loading: false,
        error: null,
        topics: topicsResult.value.topics || [],
        summary: topicsResult.value.summary || {
          count: 0,
          totalWeightage: 0,
          isBalanced: false,
        },
      })
    } else {
      setTopicsState({
        loading: false,
        error: topicsResult.reason?.message || 'Failed to load topics',
        topics: [],
        summary: { count: 0, totalWeightage: 0, isBalanced: false },
      })
    }

    if (corpusResult.status === 'fulfilled') {
      setCorpusState({
        loading: false,
        error: null,
        ...corpusResult.value,
      })
    } else {
      setCorpusState({
        loading: false,
        error: corpusResult.reason?.message || 'Failed to inspect NCERT corpus',
        dbConnected: false,
        files: [],
        totalIndexedChunks: 0,
      })
    }
  }, [])

  const loadCurriculumData = useCallback(async () => {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller

    setTopicsState((prev) => ({ ...prev, loading: true, error: null }))
    setCorpusState((prev) => ({ ...prev, loading: true, error: null }))

    const filters = {
      board: activeSubject.board,
      classLevel: activeSubject.classLevel,
      subject: activeSubject.subject,
      chapterNumber: activeChapter.number,
    }

    const [topicsResult, corpusResult] = await Promise.allSettled([
      fetchTopics(filters, controller.signal),
      fetchCorpusStatus(
        { subject: activeSubject.subject, chapterNumber: activeChapter.number },
        controller.signal,
      ),
    ])

    if (!controller.signal.aborted) {
      applyLoadedResults(topicsResult, corpusResult)
    }
  }, [
    activeSubject.board,
    activeSubject.classLevel,
    activeSubject.subject,
    activeChapter.number,
    applyLoadedResults,
  ])

  useEffect(() => {
    const controller = new AbortController()
    controllerRef.current = controller

    const filters = {
      board: activeSubject.board,
      classLevel: activeSubject.classLevel,
      subject: activeSubject.subject,
      chapterNumber: activeChapter.number,
    }

    Promise.allSettled([
      fetchTopics(filters, controller.signal),
      fetchCorpusStatus(
        { subject: activeSubject.subject, chapterNumber: activeChapter.number },
        controller.signal,
      ),
    ]).then(([topicsResult, corpusResult]) => {
      if (!controller.signal.aborted) {
        applyLoadedResults(topicsResult, corpusResult)
      }
    })

    return () => controller.abort()
  }, [
    activeSubject.board,
    activeSubject.classLevel,
    activeSubject.subject,
    activeChapter.number,
    applyLoadedResults,
  ])

  async function handleSaveTopic(payload) {
    if (editingTopic?._id) {
      await updateTopic(editingTopic._id, payload)
      setActionNotice({ tone: 'success', message: `Updated topic "${payload.topic}".` })
    } else {
      await createTopic(payload)
      setActionNotice({ tone: 'success', message: `Added topic "${payload.topic}".` })
    }
    setEditingTopic(null)
    await loadCurriculumData()
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteTarget(null)

    try {
      await deleteTopic(target._id)
      setActionNotice({ tone: 'success', message: `Deleted topic "${target.topic}".` })
      await loadCurriculumData()
    } catch (error) {
      setActionNotice({ tone: 'danger', message: error.message })
    }
  }

  async function handleSeedChapter() {
    setSeeding(true)
    setActionNotice(null)
    try {
      const res = await seedChapterTopics({ chapterNumber: activeChapter.number })
      setActionNotice({
        tone: 'success',
        message:
          res.insertedCount > 0
            ? `Loaded ${res.insertedCount} CBSE starter topics for Chapter ${activeChapter.number}.`
            : `Starter topics for Chapter ${activeChapter.number} are already present.`,
      })
      await loadCurriculumData()
    } catch (error) {
      setActionNotice({ tone: 'danger', message: error.message })
    } finally {
      setSeeding(false)
    }
  }

  async function handleIngestFile(relativePath) {
    setIngestingPath(relativePath)
    setActionNotice(null)
    try {
      const res = await ingestCorpusPdf({ relativePath })
      setActionNotice({
        tone: 'success',
        message: `Indexed ${res.chunksStored} chunks across ${res.totalPages} pages from ${res.sourceFile}.`,
      })
      await loadCurriculumData()
    } catch (error) {
      setActionNotice({ tone: 'danger', message: error.message })
    } finally {
      setIngestingPath(null)
    }
  }

  const totalWeightage = topicsState.summary.totalWeightage
  const clampedWidth = Math.min(totalWeightage, 100)
  const weightageStatus =
    topicsState.summary.count === 0
      ? { tone: 'neutral', label: 'No topics yet' }
      : totalWeightage === 100
        ? { tone: 'success', label: 'Balanced (100%)' }
        : totalWeightage > 100
          ? { tone: 'danger', label: `Over by ${totalWeightage - 100}%` }
          : { tone: 'warning', label: `${100 - totalWeightage}% remaining` }

  return (
    <div className="curriculum-page">
      <div className="curriculum-header">
        <div>
          <p className="section-kicker">STAGE 01 · KNOWLEDGE BASE</p>
          <h1>Curriculum &amp; NCERT Scope</h1>
          <p>
            Manage chapter topics, NEP learning outcomes, syllabus weightage, and inspect
            grounded NCERT textbook chunks before generating plans or assessments.
          </p>
        </div>

        <div className="curriculum-header-actions">
          <Button
            variant="secondary"
            icon={<Search size={15} aria-hidden="true" />}
            onClick={() => setInspectorState({ open: true, selectedFile: null })}
          >
            Search NCERT Chunks
          </Button>
          <Button
            icon={<Plus size={16} aria-hidden="true" />}
            onClick={() => {
              setEditingTopic(null)
              setModalOpen(true)
            }}
          >
            Add Topic
          </Button>
        </div>
      </div>

      {actionNotice && (
        <AlertBanner
          tone={actionNotice.tone}
          message={actionNotice.message}
          action={
            <Button variant="ghost" size="sm" onClick={() => setActionNotice(null)}>
              Dismiss
            </Button>
          }
        />
      )}

      <div className="curriculum-controls-grid">
        <Card className="scope-inline-card">
          <p className="section-kicker">ACTIVE CHAPTER FILTER</p>
          <div className="scope-inline-fields">
            <div className="field-group">
              <label htmlFor="curriculum-subject-select">Subject Track</label>
              <select
                id="curriculum-subject-select"
                className="field-control"
                value={activeSubject.id}
                onChange={(event) => {
                  const nextSubject = subjects.find((s) => s.id === event.target.value)
                  setActiveScope(event.target.value, nextSubject?.chapters[0]?.number ?? 1)
                }}
              >
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.board} · {subject.classLevel} {subject.subject}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="curriculum-chapter-select">NCERT Chapter</label>
              <select
                id="curriculum-chapter-select"
                className="field-control"
                value={activeChapter.number}
                onChange={(event) =>
                  setActiveScope(activeSubject.id, Number(event.target.value))
                }
              >
                {activeSubject.chapters.map((chapter) => (
                  <option key={chapter.number} value={chapter.number}>
                    Ch. {chapter.number} — {chapter.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Card>

        <Card className="weightage-card">
          <div className="weightage-top">
            <div>
              <p className="section-kicker">CHAPTER WEIGHTAGE BALANCE</p>
              <div className="weightage-value">{totalWeightage}%</div>
            </div>
            <Badge tone={weightageStatus.tone} dot>
              {weightageStatus.label}
            </Badge>
          </div>
          <div className="weightage-bar-track" aria-hidden="true">
            <div
              className={`weightage-bar-fill ${
                totalWeightage === 100
                  ? 'is-balanced'
                  : totalWeightage > 100
                    ? 'is-over'
                    : ''
              }`}
              style={{ width: `${clampedWidth}%` }}
            />
          </div>
          <p className="weightage-caption">
            Target 100% total weightage across chapter sub-topics for accurate period allocation.
          </p>
        </Card>
      </div>

      <div className="curriculum-main-grid">
        <Card>
          <CardHeader>
            <div>
              <h2 className="section-card-title">
                Ch. {activeChapter.number}: {activeChapter.title}
              </h2>
              <p className="section-card-subtitle">
                {topicsState.summary.count} topic
                {topicsState.summary.count === 1 ? '' : 's'} configured
              </p>
            </div>
            {activeSubject.id === 'cbse-10-maths' && (
              <Button
                variant="secondary"
                size="sm"
                loading={seeding}
                onClick={() => void handleSeedChapter()}
                icon={<Sparkles size={14} aria-hidden="true" />}
              >
                Load Starter Topics
              </Button>
            )}
          </CardHeader>

          <CardBody>
            {topicsState.loading ? (
              <div className="topic-list">
                <Skeleton height="92px" />
                <Skeleton height="92px" />
              </div>
            ) : topicsState.error ? (
              <AlertBanner
                tone="warning"
                title="Topic database unavailable"
                message={topicsState.error}
                action={
                  <Button variant="secondary" size="sm" onClick={() => void loadCurriculumData()}>
                    Retry
                  </Button>
                }
              />
            ) : topicsState.topics.length === 0 ? (
              <EmptyState
                icon={<BookOpen size={20} />}
                title="No topics added for this chapter yet"
                description="Add syllabus sub-topics manually or load the curated CBSE Class 10 Mathematics starter outcomes to populate this chapter."
                actions={
                  <>
                    {activeSubject.id === 'cbse-10-maths' && (
                      <Button
                        loading={seeding}
                        onClick={() => void handleSeedChapter()}
                        icon={<Sparkles size={15} aria-hidden="true" />}
                      >
                        Load Starter Topics
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setEditingTopic(null)
                        setModalOpen(true)
                      }}
                    >
                      Add Custom Topic
                    </Button>
                  </>
                }
              />
            ) : (
              <TopicTable
                topics={topicsState.topics}
                onEdit={(item) => {
                  setEditingTopic(item)
                  setModalOpen(true)
                }}
                onRequestDelete={(item) => setDeleteTarget(item)}
              />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <h2 className="section-card-title">NCERT &amp; Competency Corpus</h2>
              <p className="section-card-subtitle">
                Linked PDFs detected under <code>data/ncert-chunks/</code>, including the NCERT, question bank, competency, and board-paper material folders
              </p>
            </div>
            <Badge tone={corpusState.dbConnected ? 'success' : 'warning'} dot>
              {corpusState.dbConnected ? 'DB ready' : 'Preview mode'}
            </Badge>
          </CardHeader>

          <CardBody>
            {corpusState.loading ? (
              <div className="corpus-list">
                <Skeleton height="78px" />
                <Skeleton height="78px" />
              </div>
            ) : corpusState.error ? (
              <AlertBanner
                tone="danger"
                title="Corpus scan failed"
                message={corpusState.error}
              />
            ) : corpusState.files.length === 0 ? (
              <EmptyState
                icon={<FileText size={20} />}
                title="No matching PDFs found"
                description={`No PDF files in data/ncert-chunks/ match ${activeSubject.classLevel} ${activeSubject.subject}.`}
              />
            ) : (
              <div className="corpus-list">
                {corpusState.files.map((file) => (
                  <div key={file.relativePath} className="corpus-item">
                    <div className="corpus-item-head">
                      <div>
                        <p className="corpus-item-title">{file.chapterTitle}</p>
                        <p className="corpus-item-meta">
                          <code>{file.sourceFile}</code> · {formatFileSize(file.sizeBytes)}
                        </p>
                      </div>
                      <Badge tone={file.indexed ? 'success' : 'neutral'}>
                        {file.indexed ? `${file.indexedChunks} chunks` : 'Not indexed'}
                      </Badge>
                    </div>

                    <div className="corpus-item-actions">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setInspectorState({ open: true, selectedFile: file })
                        }
                        icon={<Search size={13} aria-hidden="true" />}
                      >
                        Inspect chunks
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={ingestingPath === file.relativePath}
                        disabled={!corpusState.dbConnected}
                        onClick={() => void handleIngestFile(file.relativePath)}
                        icon={<Database size={13} aria-hidden="true" />}
                      >
                        {file.indexed ? 'Re-index PDF' : 'Index to DB'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="module-step-nav">
        <Button
          as={Link}
          to="/"
          variant="ghost"
          size="sm"
          icon={<ArrowLeft size={14} aria-hidden="true" />}
        >
          Overview
        </Button>
        <Button
          as={Link}
          to="/planner"
          variant="ghost"
          size="sm"
          icon={<ArrowRight size={14} aria-hidden="true" />}
        >
          Teaching Planner
        </Button>
      </div>

      {modalOpen && (
        <TopicFormModal
          open={modalOpen}
          initialTopic={editingTopic}
          activeSubject={activeSubject}
          activeChapter={activeChapter}
          onClose={() => {
            setModalOpen(false)
            setEditingTopic(null)
          }}
          onSubmit={handleSaveTopic}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete syllabus topic?"
        description={
          deleteTarget
            ? `Remove "${deleteTarget.topic}" (${deleteTarget.weightage}%) from Ch. ${activeChapter.number}?`
            : ''
        }
        confirmLabel="Delete topic"
        confirmVariant="danger"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      {inspectorState.open && (
        <ChunkPreviewDrawer
          open={inspectorState.open}
          onClose={() => setInspectorState({ open: false, selectedFile: null })}
          activeSubject={activeSubject}
          activeChapter={activeChapter}
          selectedFile={inspectorState.selectedFile}
        />
      )}
    </div>
  )
}

export default CurriculumPage
