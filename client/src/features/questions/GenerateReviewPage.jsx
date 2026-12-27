import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  Pencil,
  Save,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react'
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
import { FigureEngine } from '../../figures'
import { normalizeApiError } from '../../services/api.js'
import {
  approveQuestionApi,
  generateQuestionsApi,
  listQuestionsApi,
  rejectQuestionApi,
  updateQuestionApi,
} from './questionsApi.js'
import './GenerateReview.css'

const CHAPTERS = [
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
  { number: 11, title: 'Areas Related to Circles' },
  { number: 12, title: 'Surface Areas and Volumes' },
  { number: 13, title: 'Statistics' },
  { number: 14, title: 'Probability' },
]

const TYPE_DEFAULT_MARKS = {
  mcq: 1,
  assertion_reason: 1,
  vsa: 2,
  sa: 3,
  la: 5,
  case: 4,
}

const BLOOM_LEVELS = ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create']

function ValidatorBadge({ label, check }) {
  if (!check) return null
  return (
    <Badge tone={check.passed ? 'success' : 'danger'}>
      {label}: {check.passed ? 'PASS' : 'FAIL'}
    </Badge>
  )
}

export default function GenerateReviewPage() {
  const [chapterNo, setChapterNo] = useState(4)
  const [type, setType] = useState('mcq')
  const [marks, setMarks] = useState(1)
  const [bloomLevel, setBloomLevel] = useState('Apply')
  const [competencyBased, setCompetencyBased] = useState(true)
  const [count, setCount] = useState(2)

  const [statusFilter, setStatusFilter] = useState('draft')
  const [questions, setQuestions] = useState([])
  const [generating, setGenerating] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [editDraft, setEditDraft] = useState({ stem: '', answerKey: '', solutionText: '' })
  const [banner, setBanner] = useState(null)

  const loadQuestions = useCallback(async (status = statusFilter) => {
    try {
      const data = await listQuestionsApi({ status })
      setQuestions(data.questions || [])
    } catch (err) {
      const normalized = normalizeApiError(err, 'Could not load questions from bank.')
      setBanner({ tone: 'danger', text: normalized.message })
    }
  }, [statusFilter])

  useEffect(() => {
    let active = true
    listQuestionsApi({ status: statusFilter })
      .then((data) => {
        if (active) setQuestions(data.questions || [])
      })
      .catch((err) => {
        if (!active) return
        const normalized = normalizeApiError(err, 'Could not load questions from bank.')
        setBanner({ tone: 'danger', text: normalized.message })
      })
    return () => {
      active = false
    }
  }, [statusFilter])

  const handleTypeChange = (nextType) => {
    setType(nextType)
    setMarks(TYPE_DEFAULT_MARKS[nextType] || 1)
  }

  const handleGenerate = async (event) => {
    event.preventDefault()
    setGenerating(true)
    setBanner(null)
    try {
      const data = await generateQuestionsApi({
        chapterNo: Number(chapterNo),
        type,
        marks: Number(marks),
        bloomLevel,
        competencyBased,
        count: Number(count),
      })
      setBanner({
        tone: data.rejectedCount > 0 && data.draftCount === 0 ? 'warning' : 'success',
        text: `Generated ${data.generatedCount} question(s) using ${data.model} (${data.promptVersion}): ${data.draftCount} saved as draft, ${data.rejectedCount} auto-rejected by validators.`,
      })
      await loadQuestions(statusFilter)
    } catch (err) {
      const normalized = normalizeApiError(err, 'RAG question generation failed.')
      setBanner({ tone: 'danger', text: normalized.message })
    } finally {
      setGenerating(false)
    }
  }

  const startEdit = (q) => {
    setEditingId(q._id)
    setEditDraft({
      stem: q.stem || q.text || '',
      answerKey: q.answerKey || q.answer || '',
      solutionText: (q.solutionSteps || []).join('\n'),
    })
  }

  const handleSaveEdit = async (id) => {
    setBusyId(id)
    setBanner(null)
    try {
      const steps = editDraft.solutionText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
      const { question } = await updateQuestionApi(id, {
        stem: editDraft.stem,
        answerKey: editDraft.answerKey,
        solutionSteps: steps,
      })
      setQuestions((curr) => curr.map((q) => (q._id === id ? question : q)))
      setEditingId(null)
      setBanner({ tone: 'success', text: 'Question edits saved.' })
    } catch (err) {
      const normalized = normalizeApiError(err, 'Failed to save edits.')
      setBanner({ tone: 'danger', text: normalized.message })
    } finally {
      setBusyId(null)
    }
  }

  const handleApprove = async (id) => {
    setBusyId(id)
    setBanner(null)
    try {
      await approveQuestionApi(id)
      setQuestions((curr) => curr.filter((q) => q._id !== id))
      setBanner({ tone: 'success', text: 'Question passed quality gate and was approved.' })
    } catch (err) {
      const normalized = normalizeApiError(err, 'Question failed quality gate.')
      setBanner({ tone: 'danger', text: normalized.message })
      await loadQuestions(statusFilter)
    } finally {
      setBusyId(null)
    }
  }

  const handleReject = async (id) => {
    setBusyId(id)
    setBanner(null)
    try {
      await rejectQuestionApi(id, 'Rejected by teacher during review.')
      setQuestions((curr) => curr.filter((q) => q._id !== id))
      setBanner({ tone: 'info', text: 'Question marked as rejected.' })
    } catch (err) {
      const normalized = normalizeApiError(err, 'Failed to reject question.')
      setBanner({ tone: 'danger', text: normalized.message })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="generate-review-page">
      <section className="gen-hero">
        <p className="gen-hero-kicker">RAG QUESTION STUDIO &amp; 5-STAGE VERIFICATION</p>
        <h1>Generate and Review</h1>
        <p>
          Generate original CBSE Class X Mathematics (Standard) items grounded in retrieved NCERT
          chunks, verified automatically by the quality gate, mathjs numeric check, independent
          Gemini solve, duplicate similarity filter, and shared Zod figure schema.
        </p>
      </section>

      {banner && (
        <AlertBanner
          tone={banner.tone}
          title={banner.tone === 'danger' ? 'Action failed' : 'Status'}
          message={banner.text}
        />
      )}

      <Card>
        <CardHeader>
          <div>
            <h2 className="section-card-title">1. Generate Questions (RAG + Gemini)</h2>
            <p className="section-card-subtitle">
              Up to 5 items per request; failing items are automatically stored as rejected
            </p>
          </div>
        </CardHeader>
        <CardBody>
          <form onSubmit={handleGenerate}>
            <div className="gen-form-grid">
              <div className="gen-field">
                <label htmlFor="gen-chapter">Chapter</label>
                <select
                  id="gen-chapter"
                  value={chapterNo}
                  onChange={(e) => setChapterNo(Number(e.target.value))}
                >
                  {CHAPTERS.map((ch) => (
                    <option key={ch.number} value={ch.number}>
                      Ch. {ch.number} — {ch.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="gen-field">
                <label htmlFor="gen-type">Question Type</label>
                <select
                  id="gen-type"
                  value={type}
                  onChange={(e) => handleTypeChange(e.target.value)}
                >
                  <option value="mcq">MCQ (1m)</option>
                  <option value="assertion_reason">Assertion-Reason (1m)</option>
                  <option value="vsa">VSA (2m)</option>
                  <option value="sa">SA (3m)</option>
                  <option value="la">LA (5m)</option>
                  <option value="case">Case Study (4m)</option>
                </select>
              </div>

              <div className="gen-field">
                <label htmlFor="gen-marks">Marks</label>
                <input
                  id="gen-marks"
                  type="number"
                  min={1}
                  max={5}
                  value={marks}
                  onChange={(e) => setMarks(Number(e.target.value))}
                />
              </div>

              <div className="gen-field">
                <label htmlFor="gen-bloom">Bloom&apos;s Level</label>
                <select
                  id="gen-bloom"
                  value={bloomLevel}
                  onChange={(e) => setBloomLevel(e.target.value)}
                >
                  {BLOOM_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>

              <div className="gen-field">
                <label htmlFor="gen-count">Count (1–5)</label>
                <input
                  id="gen-count"
                  type="number"
                  min={1}
                  max={5}
                  value={count}
                  onChange={(e) => setCount(Math.min(5, Math.max(1, Number(e.target.value) || 1)))}
                />
              </div>

              <Button type="submit" loading={generating} icon={<Sparkles size={15} />}>
                Generate
              </Button>
            </div>

            <label className="gen-checkbox-row">
              <input
                type="checkbox"
                checked={competencyBased}
                onChange={(e) => setCompetencyBased(e.target.checked)}
              />
              Competency-based item (counts toward CBSE 50% competency requirement)
            </label>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <h2 className="section-card-title">2. Teacher Review Queue</h2>
            <p className="section-card-subtitle">
              Inspect rendered figures, mathjs &amp; solver checks, edit, and approve into the preboard bank
            </p>
          </div>
          <Badge tone="sage">{questions.length} shown</Badge>
        </CardHeader>
        <CardBody>
          <div className="review-filter-tabs">
            {['draft', 'rejected', 'approved', 'invalid'].map((st) => (
              <button
                key={st}
                type="button"
                className={`review-tab-btn ${statusFilter === st ? 'active' : ''}`}
                onClick={() => setStatusFilter(st)}
              >
                {st.charAt(0).toUpperCase() + st.slice(1)}
              </button>
            ))}
          </div>

          {questions.length === 0 ? (
            <EmptyState
              icon={<Sparkles size={28} />}
              title={`No ${statusFilter} questions`}
              description="Generate new items above or switch the status filter tab."
            />
          ) : (
            <div className="review-list">
              {questions.map((q) => {
                const isEditing = editingId === q._id
                const v = q.validatorReport

                return (
                  <article className="review-card" key={q._id}>
                    <div className="review-card-head">
                      <div className="review-badges">
                        <Badge tone="sage">
                          Ch. {q.chapterNo || q.topicId?.chapterNo || '?'}
                        </Badge>
                        <Badge tone="info">{q.type}</Badge>
                        <Badge tone="neutral">{q.marks}m</Badge>
                        <Badge tone="neutral">{q.bloomLevel}</Badge>
                        {q.competencyBased && <Badge tone="success">Competency</Badge>}
                        <Badge tone={q.status === 'approved' ? 'success' : q.status === 'draft' ? 'warning' : 'danger'}>
                          {q.status}
                        </Badge>
                      </div>
                      {q.generationMeta?.model && (
                        <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                          {q.generationMeta.model} · {q.generationMeta.promptVersion}
                        </span>
                      )}
                    </div>

                    {v && (
                      <div className="review-validators">
                        <ValidatorBadge label="Quality Gate" check={v.qualityGate} />
                        <ValidatorBadge label="mathjs" check={v.mathjs} />
                        <ValidatorBadge label="2nd Solve" check={v.independentSolve} />
                        <ValidatorBadge label="Duplicate" check={v.duplicateCheck} />
                        <ValidatorBadge label="Figure Schema" check={v.figureSchema} />
                      </div>
                    )}

                    {q.rejectionReason && (
                      <AlertBanner
                        tone="warning"
                        title="Validation / Rejection Reason"
                        message={q.rejectionReason}
                      />
                    )}

                    {isEditing ? (
                      <div className="review-edit-box">
                        <div className="gen-field">
                          <label>Stem</label>
                          <textarea
                            value={editDraft.stem}
                            onChange={(e) => setEditDraft({ ...editDraft, stem: e.target.value })}
                          />
                        </div>
                        <div className="gen-field">
                          <label>Answer Key</label>
                          <textarea
                            value={editDraft.answerKey}
                            onChange={(e) => setEditDraft({ ...editDraft, answerKey: e.target.value })}
                          />
                        </div>
                        <div className="gen-field">
                          <label>Solution Steps (one per line)</label>
                          <textarea
                            value={editDraft.solutionText}
                            onChange={(e) => setEditDraft({ ...editDraft, solutionText: e.target.value })}
                          />
                        </div>
                        <div className="review-actions">
                          <Button
                            size="sm"
                            loading={busyId === q._id}
                            onClick={() => handleSaveEdit(q._id)}
                            icon={<Save size={14} />}
                          >
                            Save Changes
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingId(null)}
                            icon={<X size={14} />}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="review-body">
                          {q.type === 'assertion_reason' ? (
                            <>
                              <div>
                                <strong>Assertion (A):</strong> <MathText text={q.assertion || ''} />
                              </div>
                              <div>
                                <strong>Reason (R):</strong> <MathText text={q.reason || ''} />
                              </div>
                            </>
                          ) : q.type === 'case' && q.caseStudy ? (
                            <>
                              <p style={{ margin: '0 0 8px' }}>
                                <MathText text={q.caseStudy.passage} />
                              </p>
                              {q.caseStudy.figureSpec && (
                                <FigureEngine figureSpec={q.caseStudy.figureSpec} />
                              )}
                              {(q.caseStudy.subParts || []).map((part) => (
                                <div key={part.label} style={{ marginTop: 4 }}>
                                  <strong>({part.label}) [{part.marks}m] </strong>
                                  <MathText text={part.text} />
                                </div>
                              ))}
                            </>
                          ) : (
                            <>
                              <MathText text={q.stem || q.text} />
                              {q.figureSpec && <FigureEngine figureSpec={q.figureSpec} />}
                              {q.options?.length > 0 && (
                                <ul className="review-options">
                                  {q.options.map((opt) => (
                                    <li key={opt.key}>
                                      <strong>({opt.key})</strong> <MathText text={opt.text} />
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </>
                          )}
                        </div>

                        <div className="review-answer-panel">
                          <div>
                            <strong>Answer Key:</strong>{' '}
                            <MathText text={q.answerKey || q.answer} />
                          </div>
                          {q.solutionSteps?.length > 0 && (
                            <div>
                              <strong>Steps:</strong>{' '}
                              {q.solutionSteps.map((step, sIdx) => (
                                <div key={sIdx}>
                                  {sIdx + 1}. <MathText text={step} />
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="review-actions">
                          {q.status !== 'approved' && (
                            <Button
                              size="sm"
                              loading={busyId === q._id}
                              onClick={() => handleApprove(q._id)}
                              icon={<CheckCircle2 size={14} />}
                            >
                              Approve
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => startEdit(q)}
                            icon={<Pencil size={14} />}
                          >
                            Edit
                          </Button>
                          {q.status !== 'rejected' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              loading={busyId === q._id}
                              onClick={() => handleReject(q._id)}
                              icon={<XCircle size={14} />}
                            >
                              Reject
                            </Button>
                          )}
                        </div>
                      </>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  )
}
