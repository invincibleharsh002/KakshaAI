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
import {
  approveBankQuestion,
  fetchBankQuestions,
  generatePreboardPaper,
} from './preboardApi.js'
import './PreboardPaper.css'

const CHAPTER_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]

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
      bloomText: '',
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
      bloomText: '',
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
      bloomText: '',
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
      bloomText: '',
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
      bloomText: '',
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

function parseBloomText(text) {
  const result = {}
  const parts = String(text || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  for (const part of parts) {
    const [levelRaw, countRaw] = part.split(':').map((s) => s.trim())
    const count = Number(countRaw)
    if (levelRaw && Number.isInteger(count) && count > 0) {
      result[levelRaw] = count
    }
  }
  return Object.keys(result).length > 0 ? result : undefined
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

  const resetToDefault = () => {
    setTitle(DEFAULT_BLUEPRINT.title)
    setSections(DEFAULT_BLUEPRINT.sections.map((s) => ({ ...s, chapters: [] })))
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
          const bloomMix = parseBloomText(sec.bloomText)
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
                          Chapters filter (optional)
                          {section.chapters?.length > 0 ? ` — ${section.chapters.length} selected` : ' — All'}
                        </label>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                          {CHAPTER_NUMBERS.map((chNo) => {
                            const active = (section.chapters || []).includes(chNo)
                            return (
                              <button
                                key={chNo}
                                type="button"
                                onClick={() => toggleSectionChapter(index, chNo)}
                                style={{
                                  padding: '2px 7px',
                                  fontSize: '0.72rem',
                                  borderRadius: 999,
                                  border: active ? '1px solid var(--accent-primary)' : '1px solid var(--border-strong)',
                                  background: active ? 'var(--accent-primary)' : 'var(--bg-surface)',
                                  color: active ? 'var(--ink-on-dark)' : 'var(--ink-secondary)',
                                  cursor: 'pointer',
                                }}
                              >
                                {chNo}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                      <div className="preboard-field">
                        <label>Bloom mix (optional)</label>
                        <input
                          type="text"
                          placeholder="e.g. Apply:3, Analyze:2"
                          value={section.bloomText}
                          onChange={(e) => updateSection(index, 'bloomText', e.target.value)}
                        />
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
                                {Array.isArray(q.caseStudy.subParts) && (
                                  <ul className="rendered-options" style={{ marginTop: 6 }}>
                                    {q.caseStudy.subParts.map((part) => (
                                      <li key={part.label}>
                                        <strong>({part.label}) [{part.marks}m] </strong>
                                        <MathText text={part.text} />
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            )}

                            {!q.caseStudy && (
                              <div className="rendered-question-text">
                                <MathText text={q.stem || q.text} />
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
