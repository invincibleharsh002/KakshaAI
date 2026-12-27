import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  ExternalLink,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
} from '../../components/common'
import MathText from '../../components/common/MathText.jsx'
import FigureRenderer from './FigureRenderer.jsx'
import {
  approveBankQuestion,
  fetchBankQuestions,
  generatePreboardPaper,
} from './preboardApi.js'
import './PreboardPaper.css'

const CBSE_CHAPTERS = [
  { no: 1, name: 'Real Numbers' },
  { no: 2, name: 'Polynomials' },
  { no: 3, name: 'Pair of Linear Equations in Two Variables' },
  { no: 4, name: 'Quadratic Equations' },
  { no: 5, name: 'Arithmetic Progressions' },
  { no: 6, name: 'Triangles' },
  { no: 7, name: 'Coordinate Geometry' },
  { no: 8, name: 'Introduction to Trigonometry' },
  { no: 9, name: 'Some Applications of Trigonometry' },
  { no: 10, name: 'Circles' },
  { no: 11, name: 'Areas Related to Circles' },
  { no: 12, name: 'Surface Areas and Volumes' },
  { no: 13, name: 'Statistics' },
  { no: 14, name: 'Probability' },
]

const CHAPTER_NAME_MAP = Object.fromEntries(CBSE_CHAPTERS.map((c) => [c.no, c.name]))

const BLOOM_MIX_OPTIONS = [
  { value: 'auto', label: 'Auto (CBSE Default Mix)' },
  { value: 'foundation', label: 'Foundation (Remember + Understand)' },
  { value: 'application', label: 'Application Focus (Understand + Apply)' },
  { value: 'competency', label: 'Competency / HOTS (Apply + Analyze + Evaluate)' },
  { value: 'analytical', label: 'Analytical (Analyze + Evaluate)' },
  { value: 'balanced', label: 'Balanced Spread (All 4 Core Levels)' },
]

function buildBloomMixFromPreset(preset, count) {
  const n = Math.max(1, Number(count) || 1)
  if (!preset || preset === 'auto') return undefined

  const weightsByPreset = {
    foundation: [
      ['Remember', 0.5],
      ['Understand', 0.5],
    ],
    application: [
      ['Understand', 0.35],
      ['Apply', 0.65],
    ],
    competency: [
      ['Apply', 0.45],
      ['Analyze', 0.35],
      ['Evaluate', 0.2],
    ],
    analytical: [
      ['Analyze', 0.6],
      ['Evaluate', 0.4],
    ],
    balanced: [
      ['Remember', 0.2],
      ['Understand', 0.25],
      ['Apply', 0.35],
      ['Analyze', 0.2],
    ],
  }

  const weights = weightsByPreset[preset]
  if (!weights) return undefined

  const mix = {}
  let assigned = 0
  weights.forEach(([level, weight], idx) => {
    const qty = idx === weights.length - 1 ? Math.max(0, n - assigned) : Math.floor(n * weight)
    if (qty > 0) {
      mix[level] = qty
      assigned += qty
    }
  })

  // Ensure at least 1 item is assigned for very small section counts
  if (Object.keys(mix).length === 0) {
    mix[weights[0][0]] = n
  }
  return mix
}

const DEFAULT_BLUEPRINT = {
  title: 'CBSE Class X Mathematics (Standard) — Pre-Board Examination',
  class: 'Class X',
  subject: 'Mathematics (Standard)',
  sections: [
    {
      name: 'Section A',
      label: 'Multiple Choice & Assertion-Reason Questions',
      type: 'mcq',
      allowedTypes: ['mcq', 'assertion_reason'],
      typeCounts: { mcq: 18, assertion_reason: 2 },
      count: 20,
      marksEach: 1,
      internalChoiceCount: 0,
      minDistinctChapters: 10,
      maxPerChapter: 2,
      chapters: [],
      bloomPreset: 'auto',
    },
    {
      name: 'Section B',
      label: 'Very Short Answer (VSA)',
      type: 'vsa',
      count: 5,
      marksEach: 2,
      internalChoiceCount: 2,
      minDistinctChapters: 4,
      maxPerChapter: 2,
      chapters: [],
      bloomPreset: 'auto',
    },
    {
      name: 'Section C',
      label: 'Short Answer (SA)',
      type: 'sa',
      count: 6,
      marksEach: 3,
      internalChoiceCount: 2,
      minDistinctChapters: 4,
      maxPerChapter: 2,
      chapters: [],
      bloomPreset: 'auto',
    },
    {
      name: 'Section D',
      label: 'Long Answer (LA)',
      type: 'la',
      count: 4,
      marksEach: 5,
      internalChoiceCount: 2,
      minDistinctChapters: 4,
      maxPerChapter: 2,
      chapters: [],
      bloomPreset: 'auto',
    },
    {
      name: 'Section E',
      label: 'Case Study Based Questions',
      type: 'case',
      count: 3,
      marksEach: 4,
      internalChoiceCount: 3,
      minDistinctChapters: 3,
      maxPerChapter: 1,
      chapters: [],
      bloomPreset: 'auto',
    },
  ],
}

const QUESTION_TYPE_LABELS = {
  mcq: 'MCQ',
  assertion_reason: 'Assertion-Reason',
  vsa: 'VSA',
  sa: 'SA',
  la: 'LA',
  case: 'Case-Based',
}

function PreboardPaperPage() {
  const [title, setTitle] = useState(DEFAULT_BLUEPRINT.title)
  const [sections, setSections] = useState(DEFAULT_BLUEPRINT.sections)
  const [result, setResult] = useState(null)
  const [showAnswers, setShowAnswers] = useState(true)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [draftQuestions, setDraftQuestions] = useState([])
  const [approvingId, setApprovingId] = useState(null)

  useEffect(() => {
    let active = true
    fetchBankQuestions({ status: 'draft' })
      .then((data) => {
        if (active) setDraftQuestions(data.questions || [])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const targetMarks = useMemo(
    () =>
      sections.reduce(
        (sum, s) => sum + (Number(s.count) || 0) * (Number(s.marksEach) || 0),
        0,
      ),
    [sections],
  )

  const totalRequestedQuestions = useMemo(
    () => sections.reduce((sum, s) => sum + (Number(s.count) || 0), 0),
    [sections],
  )

  const updateSection = (index, field, value) => {
    setSections((current) =>
      current.map((sec, idx) =>
        idx === index
          ? {
              ...sec,
              [field]: field === 'count' || field === 'marksEach' ? Number(value) : value,
            }
          : sec,
      ),
    )
  }

  const toggleSectionChapter = (sectionIndex, chapterNo) => {
    setSections((current) =>
      current.map((sec, idx) => {
        if (idx !== sectionIndex) return sec
        const existing = Array.isArray(sec.chapters) ? sec.chapters : []
        const next = existing.includes(chapterNo)
          ? existing.filter((n) => n !== chapterNo)
          : [...existing, chapterNo].sort((a, b) => a - b)
        return { ...sec, chapters: next }
      }),
    )
  }

  const handleChapterDropdownChange = (sectionIndex, rawValue) => {
    if (rawValue === 'all') {
      updateSection(sectionIndex, 'chapters', [])
      return
    }
    const chNo = Number(rawValue)
    if (!Number.isInteger(chNo) || chNo < 1) return
    toggleSectionChapter(sectionIndex, chNo)
  }

  const resetToDefault = () => {
    setTitle(DEFAULT_BLUEPRINT.title)
    setSections(DEFAULT_BLUEPRINT.sections.map((s) => ({ ...s, chapters: [], bloomPreset: 'auto' })))
  }

  const handleGenerate = async (event) => {
    event?.preventDefault()
    setLoading(true)
    setErrorMsg('')
    try {
      const payload = {
        title,
        class: 'Class X',
        subject: 'Mathematics (Standard)',
        sections: sections.map((sec) => {
          const chapters = Array.isArray(sec.chapters) ? sec.chapters : []
          const bloomMix = buildBloomMixFromPreset(sec.bloomPreset, sec.count)
          return {
            name: sec.name,
            label: sec.label,
            type: sec.type,
            ...(sec.allowedTypes ? { allowedTypes: sec.allowedTypes } : {}),
            ...(sec.typeCounts ? { typeCounts: sec.typeCounts } : {}),
            count: Number(sec.count),
            marksEach: Number(sec.marksEach),
            ...(sec.internalChoiceCount != null ? { internalChoiceCount: sec.internalChoiceCount } : {}),
            ...(sec.minDistinctChapters != null ? { minDistinctChapters: sec.minDistinctChapters } : {}),
            ...(sec.maxPerChapter != null ? { maxPerChapter: sec.maxPerChapter } : {}),
            ...(chapters.length > 0 ? { chapters } : {}),
            ...(bloomMix ? { bloomMix } : {}),
          }
        }),
      }
      const data = await generatePreboardPaper(payload)
      setResult(data)
    } catch (error) {
      setErrorMsg(
        error.response?.data?.message ||
          'Failed to generate preboard paper. Ensure MongoDB is connected and questions are seeded/approved.',
      )
    } finally {
      setLoading(false)
    }
  }

  const handleApproveDraft = async (questionId) => {
    setApprovingId(questionId)
    try {
      await approveBankQuestion(questionId)
      setDraftQuestions((current) => current.filter((q) => String(q._id) !== String(questionId)))
    } catch (error) {
      setErrorMsg(error.response?.data?.message || 'Failed to approve question.')
    } finally {
      setApprovingId(null)
    }
  }

  const coverage = result?.coverageReport
  const paper = result?.paper

  return (
    <div className="preboard-page">
      <section className="preboard-hero">
        <div>
          <p className="preboard-kicker">CBSE CLASS X MATHEMATICS (STANDARD)</p>
          <h1>Preboard Paper</h1>
          <p>
            Configure the CBSE 80-mark blueprint and assemble a non-repeating pre-board paper from approved question bank items with live unit coverage, Bloom distribution, and KaTeX math rendering.
          </p>
        </div>
        <div className="preboard-hero-metrics">
          <div className="preboard-metric-chip">
            <span>Blueprint Total</span>
            <strong>{targetMarks} marks</strong>
          </div>
          <div className="preboard-metric-chip">
            <span>Questions</span>
            <strong>{totalRequestedQuestions} items</strong>
          </div>
          <div className="preboard-metric-chip">
            <span>Draft Bank</span>
            <strong>{draftQuestions.length} pending</strong>
          </div>
        </div>
      </section>

      {errorMsg && (
        <AlertBanner tone="danger" title="Generation Error" message={errorMsg} />
      )}

      <div className="preboard-grid">
        <Card>
          <CardHeader>
            <div>
              <h2 className="section-card-title">Blueprint Configuration</h2>
              <p className="section-card-subtitle">
                Prefilled with the CBSE Standard 80-mark pattern (A–E)
              </p>
            </div>
            <Badge tone={targetMarks === 80 ? 'success' : 'info'}>
              {targetMarks} Marks
            </Badge>
          </CardHeader>
          <CardBody>
            <form onSubmit={handleGenerate}>
              <div className="preboard-field">
                <label htmlFor="preboard-title">Assessment Title</label>
                <input
                  id="preboard-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="preboard-section-cards">
                {sections.map((section, index) => (
                  <div className="preboard-section-editor" key={section.name}>
                    <div className="preboard-section-editor-head">
                      <span>
                        {section.name} · {section.label}
                      </span>
                      <Badge tone="neutral">
                        {section.count * section.marksEach}m
                      </Badge>
                    </div>

                    <div className="preboard-section-editor-row">
                      <div className="preboard-field">
                        <label>Type</label>
                        <select
                          value={section.type}
                          onChange={(e) => updateSection(index, 'type', e.target.value)}
                        >
                          <option value="mcq">MCQ (or A/R)</option>
                          <option value="assertion_reason">Assertion-Reason</option>
                          <option value="vsa">VSA (2m)</option>
                          <option value="sa">SA (3m)</option>
                          <option value="la">LA (5m)</option>
                          <option value="case">Case-Based (4m)</option>
                        </select>
                      </div>
                      <div className="preboard-field">
                        <label>Count</label>
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={section.count}
                          onChange={(e) => updateSection(index, 'count', e.target.value)}
                        />
                      </div>
                      <div className="preboard-field">
                        <label>Marks</label>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={section.marksEach}
                          onChange={(e) => updateSection(index, 'marksEach', e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="preboard-advanced-row">
                      <div className="preboard-field">
                        <label>
                          Chapter filter (optional)
                          {section.chapters?.length > 0 ? ` — ${section.chapters.length} selected` : ' — All chapters'}
                        </label>
                        <select
                          value=""
                          onChange={(e) => handleChapterDropdownChange(index, e.target.value)}
                        >
                          <option value="">+ Add / toggle chapter...</option>
                          <option value="all">All Chapters (Clear filter)</option>
                          {CBSE_CHAPTERS.map((ch) => {
                            const selected = (section.chapters || []).includes(ch.no)
                            return (
                              <option key={ch.no} value={ch.no}>
                                {selected ? '✓ ' : ''}Ch {ch.no} — {ch.name}
                              </option>
                            )
                          })}
                        </select>
                        {section.chapters?.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                            {section.chapters.map((chNo) => (
                              <button
                                key={chNo}
                                type="button"
                                onClick={() => toggleSectionChapter(index, chNo)}
                                title="Click to remove chapter"
                                style={{
                                  padding: '2px 8px',
                                  fontSize: '0.72rem',
                                  borderRadius: 999,
                                  border: '1px solid var(--accent-primary)',
                                  background: 'var(--accent-primary)',
                                  color: 'var(--ink-on-dark)',
                                  cursor: 'pointer',
                                }}
                              >
                                Ch {chNo}: {CHAPTER_NAME_MAP[chNo]} ×
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="preboard-field">
                        <label>Bloom mix</label>
                        <select
                          value={section.bloomPreset || 'auto'}
                          onChange={(e) => updateSection(index, 'bloomPreset', e.target.value)}
                        >
                          {BLOOM_MIX_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="preboard-actions">
                <Button
                  type="submit"
                  loading={loading}
                  icon={<Sparkles size={15} />}
                >
                  Generate Preboard Paper
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={resetToDefault}
                  icon={<RotateCcw size={15} />}
                >
                  Reset CBSE 80m
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        <div className="preboard-output-stack">
          {!result ? (
            <Card>
              <CardBody>
                <AlertBanner
                  tone="info"
                  title="Ready to Assemble Preboard Paper"
                  message="Click Generate Preboard Paper to build a non-repeating paper from approved questions and inspect unit/Bloom coverage and any missing-question shortfalls."
                />
              </CardBody>
            </Card>
          ) : (
            <>
              <Card>
                <CardHeader>
                  <div>
                    <h2 className="section-card-title">Coverage Report</h2>
                    <p className="section-card-subtitle">
                      Achieved {coverage.achievedMarks} / {coverage.targetMarks} marks across{' '}
                      {coverage.selectedQuestions} / {coverage.requestedQuestions} questions
                    </p>
                  </div>
                  <Badge tone={coverage.isComplete ? 'success' : 'warning'}>
                    {coverage.isComplete ? 'Complete' : `${coverage.shortfalls.length} Shortfall(s)`}
                  </Badge>
                </CardHeader>
                <CardBody>
                  {coverage.shortfalls.length > 0 ? (
                    <AlertBanner
                      tone="warning"
                      title={`Insufficient approved questions (missing ${coverage.missingMarks} marks)`}
                      message={
                        <ul className="shortfall-list">
                          {coverage.shortfalls.map((item, idx) => (
                            <li key={`${item.section}-${item.scope}-${idx}`}>
                              {item.message}
                            </li>
                          ))}
                        </ul>
                      }
                    />
                  ) : (
                    <AlertBanner
                      tone="success"
                      title="Blueprint completely fulfilled"
                      message="Every section and Bloom requirement was met with unique approved questions."
                    />
                  )}

                  <div className="coverage-grid">
                    <div className="coverage-box">
                      <h3>Marks per Unit</h3>
                      <div className="coverage-bar-list">
                        {coverage.marksPerUnit.map((unitRow) => (
                          <div className="coverage-bar-item" key={unitRow.unit}>
                            <div className="coverage-bar-label">
                              <span>{unitRow.unit}</span>
                              <strong>
                                {unitRow.marks}m ({unitRow.questionCount} Qs · {unitRow.sharePercent}%)
                              </strong>
                            </div>
                            <div className="coverage-bar-track">
                              <div
                                className="coverage-bar-fill"
                                style={{ width: `${Math.min(100, unitRow.sharePercent)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="coverage-box">
                      <h3>Bloom&apos;s Taxonomy Distribution</h3>
                      <div className="coverage-bar-list">
                        {coverage.bloomDistribution.map((bloomRow) => (
                          <div className="coverage-bar-item" key={bloomRow.bloomLevel}>
                            <div className="coverage-bar-label">
                              <span>{bloomRow.bloomLevel}</span>
                              <strong>
                                {bloomRow.count} Qs · {bloomRow.marks}m ({bloomRow.sharePercent}%)
                              </strong>
                            </div>
                            <div className="coverage-bar-track">
                              <div
                                className="coverage-bar-fill"
                                style={{ width: `${Math.min(100, bloomRow.sharePercent)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </CardBody>
              </Card>

              <Card>
                <CardHeader>
                  <div>
                    <h2 className="section-card-title">Rendered Preboard Paper</h2>
                    <p className="section-card-subtitle">
                      Mathematical expressions rendered with KaTeX
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {result?.assessment?._id && (
                      <Link
                        to={`/paper/${result.assessment._id}`}
                        state={{ paper }}
                        className="ui-button ui-button-primary ui-button-sm"
                      >
                        <ExternalLink size={14} /> Open CBSE Paper (/paper/:id)
                      </Link>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setShowAnswers((prev) => !prev)}
                      icon={showAnswers ? <EyeOff size={14} /> : <Eye size={14} />}
                    >
                      {showAnswers ? 'Hide Answers' : 'Show Answers'}
                    </Button>
                  </div>
                </CardHeader>
                <CardBody>
                  <div className="paper-sheet-header">
                    <h3>{paper.title}</h3>
                    <div className="paper-sheet-meta">
                      <span>Class: {paper.class}</span>
                      <span>Subject: {paper.subject}</span>
                      <span>
                        Marks: {paper.totalMarks} / {paper.targetMarks}
                      </span>
                    </div>
                  </div>

                  {paper.sections.map((section) => (
                    <div key={section.name}>
                      <div className="rendered-section-title">
                        <span>
                          {section.name} ({section.fulfilledCount}/{section.requestedCount} Qs ×{' '}
                          {section.marksEach}m)
                        </span>
                        <span>
                          {section.sectionAchievedMarks} / {section.sectionTargetMarks} marks
                        </span>
                      </div>

                      {section.questions.length === 0 ? (
                        <AlertBanner
                          tone="warning"
                          title={`No approved questions available for ${section.name}`}
                          message={`Approve ${section.requestedCount} question(s) of type ${section.allowedTypes.join('/')} (${section.marksEach} marks each) to populate this section.`}
                        />
                      ) : (
                        section.questions.map((q) => (
                          <article className="rendered-question-card" key={q._id}>
                            <div className="rendered-question-head">
                              <strong>
                                Q{q.questionNumber}. Ch. {q.chapterNo} — {q.chapter} ({q.unit})
                              </strong>
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                <Badge tone="neutral">
                                  {QUESTION_TYPE_LABELS[q.type] || q.type}
                                </Badge>
                                <Badge tone="sage">{q.bloomLevel}</Badge>
                                <Badge tone="info">
                                  {q.marks} {q.marks === 1 ? 'mark' : 'marks'}
                                </Badge>
                              </div>
                            </div>

                            {q.caseStudy && (
                              <div className="rendered-case-study">
                                <strong>Case Study: </strong>
                                <MathText
                                  text={
                                    typeof q.caseStudy === 'string'
                                      ? q.caseStudy
                                      : q.caseStudy.passage
                                  }
                                />
                                {q.caseStudy.figureSpec && (
                                  <div style={{ margin: '10px 0' }}>
                                    <FigureRenderer figureSpec={q.caseStudy.figureSpec} />
                                  </div>
                                )}
                                {Array.isArray(q.caseStudy.subParts) && (
                                  <ul className="rendered-options" style={{ marginTop: 6 }}>
                                    {q.caseStudy.subParts.map((part) => (
                                      <li key={part.label}>
                                        <strong>({part.label}) [{part.marks}m] </strong>
                                        <MathText text={part.text} />
                                        {part.alternative?.text && (
                                          <div style={{ marginTop: 4, paddingLeft: 10, borderLeft: '2px solid var(--border-strong)' }}>
                                            <strong>OR </strong>
                                            <MathText text={part.alternative.text} />
                                          </div>
                                        )}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            )}

                            {!q.caseStudy && q.type === 'assertion_reason' && (q.assertion || q.reason) && (
                              <div className="rendered-question-text">
                                <p style={{ margin: '0 0 4px' }}>
                                  <strong>Assertion (A): </strong>
                                  <MathText text={q.assertion} />
                                </p>
                                <p style={{ margin: 0 }}>
                                  <strong>Reason (R): </strong>
                                  <MathText text={q.reason} />
                                </p>
                              </div>
                            )}

                            {!q.caseStudy && !(q.type === 'assertion_reason' && (q.assertion || q.reason)) && (
                              <div className="rendered-question-text">
                                <MathText text={q.stem || q.text} />
                              </div>
                            )}

                            {!q.caseStudy && q.figureSpec && (
                              <div style={{ margin: '10px 0' }}>
                                <FigureRenderer figureSpec={q.figureSpec} />
                              </div>
                            )}

                            {q.alternative?.stem && (
                              <div style={{ margin: '8px 0', padding: '8px 10px', borderLeft: '3px solid var(--accent-primary)', background: 'var(--bg-muted)', borderRadius: 6 }}>
                                <strong>OR</strong>
                                <div className="rendered-question-text" style={{ marginTop: 4 }}>
                                  <MathText text={q.alternative.stem} />
                                </div>
                                {q.alternative.figureSpec && (
                                  <div style={{ marginTop: 8 }}>
                                    <FigureRenderer figureSpec={q.alternative.figureSpec} />
                                  </div>
                                )}
                              </div>
                            )}

                            {q.options?.length > 0 && (
                              <ul className="rendered-options">
                                {q.options.map((opt, optIdx) => (
                                  <li key={opt?.key || optIdx}>
                                    {typeof opt === 'string' ? (
                                      <MathText text={opt} />
                                    ) : (
                                      <>
                                        <strong>({opt.key}) </strong>
                                        <MathText text={opt.text} />
                                      </>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            )}

                            {showAnswers && (
                              <div className="rendered-answer-box">
                                <div>
                                  <strong>Answer Key: </strong>
                                  <MathText text={q.answerKey || q.answer} />
                                </div>
                                {q.explanation && (
                                  <div>
                                    <strong>Explanation: </strong>
                                    <MathText text={q.explanation} />
                                  </div>
                                )}
                              </div>
                            )}
                          </article>
                        ))
                      )}
                    </div>
                  ))}
                </CardBody>
              </Card>
            </>
          )}

          {draftQuestions.length > 0 && (
            <Card>
              <CardHeader>
                <div>
                  <h2 className="section-card-title">Draft Seed Questions Pending Approval</h2>
                  <p className="section-card-subtitle">
                    Only approved questions are included when generating a Preboard Paper
                  </p>
                </div>
                <Badge tone="warning">
                  <AlertTriangle size={12} style={{ marginRight: 4 }} />
                  {draftQuestions.length} Draft
                </Badge>
              </CardHeader>
              <CardBody>
                <div className="draft-approve-list">
                  {draftQuestions.slice(0, 12).map((q) => (
                    <div className="draft-approve-row" key={q._id}>
                      <div>
                        <div style={{ marginBottom: 4, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <Badge tone="info">{QUESTION_TYPE_LABELS[q.type] || q.type}</Badge>
                          <Badge tone="neutral">{q.marks}m</Badge>
                          <Badge tone="sage">{q.bloomLevel}</Badge>
                        </div>
                        <MathText text={q.text} />
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={approvingId === q._id}
                        onClick={() => handleApproveDraft(q._id)}
                        icon={<CheckCircle2 size={14} />}
                      >
                        Approve
                      </Button>
                    </div>
                  ))}
                </div>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

export default PreboardPaperPage
