import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ArrowLeft, Printer } from 'lucide-react'
import { AlertBanner, Button } from '../../components/common'
import MathText from '../../components/common/MathText.jsx'
import { FigureEngine, validateFigureSpec } from '../../figures'
import { normalizeApiError } from '../../services/api.js'
import { fetchPreboardAssessment } from './preboardApi.js'
import './PaperView.css'

const FALLBACK_AR_OPTIONS = [
  { key: 'A', text: 'Both Assertion (A) and Reason (R) are true and Reason (R) is the correct explanation of Assertion (A).' },
  { key: 'B', text: 'Both Assertion (A) and Reason (R) are true and Reason (R) is not the correct explanation of Assertion (A).' },
  { key: 'C', text: 'Assertion (A) is true but Reason (R) is false.' },
  { key: 'D', text: 'Assertion (A) is false but Reason (R) is true.' },
]

function QuestionPaperSheet({ paper }) {
  const arOptions = paper.standardAssertionReasonOptions || FALLBACK_AR_OPTIONS
  const instructions = paper.generalInstructions || []
  const durationHours =
    paper.durationMinutes && paper.durationMinutes % 60 === 0
      ? `${paper.durationMinutes / 60} Hours`
      : `${paper.durationMinutes || 180} Minutes`

  return (
    <article className="cbse-paper-sheet">
      <div className="cbse-paper-top-strip">
        <div className="cbse-roll-box">
          <strong>Roll No.</strong>
          <div className="cbse-roll-cells" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
        </div>
        <div>
          <strong>Q.P. Code:</strong> 30/1/1 &nbsp;|&nbsp; <strong>Set:</strong> 1
        </div>
      </div>

      <header className="cbse-paper-header">
        <p className="cbse-paper-school">
          {paper.schoolName || 'CBSE Pre-Board Examination'}
        </p>
        <h1 className="cbse-paper-title">{paper.title}</h1>
        <p className="cbse-paper-subject">
          {paper.class || 'Class X'} &nbsp;—&nbsp; {paper.subject || 'Mathematics (Standard)'}
          {paper.subjectCode ? ` (Code ${paper.subjectCode})` : ' (Code 041)'}
        </p>
        <div className="cbse-paper-meta-bar">
          <span>Time Allowed: {durationHours}</span>
          <span>Maximum Marks: {paper.targetMarks || paper.totalMarks || 80}</span>
        </div>
      </header>

      {instructions.length > 0 && (
        <section className="cbse-instructions">
          <h2 className="cbse-instructions-title">General Instructions:</h2>
          <ol>
            {instructions.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ol>
        </section>
      )}

      {(paper.sections || []).map((section) => {
        const questions = section.questions || []
        const firstArIndex = questions.findIndex((q) => q.type === 'assertion_reason')
        const arNumbers = questions
          .filter((q) => q.type === 'assertion_reason')
          .map((q) => q.questionNumber)

        return (
          <section className="cbse-section-block" key={section.name}>
            <div className="cbse-section-heading">
              <h2>
                {section.name} ({section.marksFormula || `${section.requestedCount} × ${section.marksEach} = ${section.sectionTargetMarks}`})
              </h2>
              {section.label && <p>{section.label}</p>}
            </div>

            {questions.map((q, idx) => (
              <div key={q._id || q.questionNumber}>
                {idx === firstArIndex && (
                  <div className="cbse-ar-directions">
                    <p>
                      <strong>
                        DIRECTION (Q.No. {arNumbers.join(' & ')}):
                      </strong>{' '}
                      In the following questions, a statement of Assertion (A) is followed by a statement of Reason (R). Choose the correct option:
                    </p>
                    <ul className="cbse-ar-options-list">
                      {arOptions.map((opt) => (
                        <li key={opt.key}>
                          <strong>({opt.key})</strong> {opt.text}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="cbse-question-row">
                  <div className="cbse-q-num">{q.questionNumber}.</div>

                  <div className="cbse-q-content">
                    {q.type === 'assertion_reason' ? (
                      <div className="cbse-ar-statements">
                        <div>
                          <strong>Assertion (A):</strong>{' '}
                          <MathText text={q.assertion || ''} />
                        </div>
                        <div>
                          <strong>Reason (R):</strong>{' '}
                          <MathText text={q.reason || ''} />
                        </div>
                      </div>
                    ) : q.type === 'case' && q.caseStudy ? (
                      <div>
                        <p className="cbse-case-passage">
                          <MathText text={q.caseStudy.passage} />
                        </p>
                        {q.caseStudy.figureSpec && (
                          <FigureEngine figureSpec={q.caseStudy.figureSpec} />
                        )}
                        <p style={{ margin: '4px 0 0' }}>
                          <em>Based on the above information, answer the following questions:</em>
                        </p>
                        <ul className="cbse-case-subparts">
                          {(q.caseStudy.subParts || []).map((part) => (
                            <li className="cbse-case-subpart" key={part.label}>
                              <span className="cbse-case-subpart-label">({part.label})</span>
                              <div>
                                {part.alternative?.text ? (
                                  <div>
                                    <div className="cbse-choice-branch">
                                      <span className="cbse-choice-label">(a)</span>
                                      <div>
                                        <MathText text={part.text} />
                                      </div>
                                    </div>
                                    <div className="cbse-or-divider">OR</div>
                                    <div className="cbse-choice-branch">
                                      <span className="cbse-choice-label">(b)</span>
                                      <div>
                                        <MathText text={part.alternative.text} />
                                      </div>
                                    </div>
                                  </div>
                                ) : (
                                  <MathText text={part.text} />
                                )}
                              </div>
                              <div className="cbse-q-marks">[{part.marks}]</div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : q.alternative?.stem ? (
                      <div>
                        <div className="cbse-choice-branch">
                          <span className="cbse-choice-label">(a)</span>
                          <div>
                            <MathText text={q.stem || q.text} />
                            {q.figureSpec && <FigureEngine figureSpec={q.figureSpec} />}
                          </div>
                        </div>
                        <div className="cbse-or-divider">OR</div>
                        <div className="cbse-choice-branch">
                          <span className="cbse-choice-label">(b)</span>
                          <div>
                            <MathText text={q.alternative.stem} />
                            {q.alternative.figureSpec && (
                              <FigureEngine figureSpec={q.alternative.figureSpec} />
                            )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <MathText text={q.stem || q.text} />
                        {q.figureSpec && <FigureEngine figureSpec={q.figureSpec} />}
                        {q.type === 'mcq' && q.options?.length > 0 && (
                          <ul className="cbse-mcq-grid">
                            {q.options.map((opt) => (
                              <li key={opt.key}>
                                <strong>({opt.key})</strong> <MathText text={opt.text} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="cbse-q-marks">
                    {q.type === 'case' ? `[${q.marks}]` : `[${q.marks}]`}
                  </div>
                </div>
              </div>
            ))}
          </section>
        )
      })}
    </article>
  )
}

function AnswerKeySheet({ paper }) {
  return (
    <article className="cbse-paper-sheet">
      <header className="cbse-paper-header">
        <p className="cbse-paper-school">
          {paper.schoolName || 'CBSE Pre-Board Examination'}
        </p>
        <h1 className="cbse-paper-title">Answer Key &amp; Marking Scheme</h1>
        <p className="cbse-paper-subject">
          {paper.class || 'Class X'} &nbsp;—&nbsp; {paper.subject || 'Mathematics (Standard)'}
          {paper.subjectCode ? ` (Code ${paper.subjectCode})` : ' (Code 041)'}
        </p>
        <div className="cbse-paper-meta-bar">
          <span>Total Questions: {paper.totalQuestions || 0}</span>
          <span>Maximum Marks: {paper.totalMarks || paper.targetMarks || 80}</span>
        </div>
      </header>

      {(paper.sections || []).map((section) => (
        <section className="cbse-section-block" key={section.name}>
          <div className="cbse-section-heading">
            <h2>
              {section.name} — Marking Scheme ({section.marksFormula})
            </h2>
          </div>

          {(section.questions || []).map((q) => (
            <div className="marking-key-item" key={q._id || q.questionNumber}>
              <div className="marking-key-head">
                <span>
                  Q{q.questionNumber}.{' '}
                  {q.chapterNo ? `Ch. ${q.chapterNo} (${q.chapter})` : q.chapter}
                </span>
                <span>[{q.marks} {q.marks === 1 ? 'Mark' : 'Marks'}]</span>
              </div>

              <p className="marking-key-answer">
                <strong>Answer Key:</strong>{' '}
                <MathText text={q.answerKey || q.answer || '—'} />
              </p>

              {q.type === 'case' && q.caseStudy?.subParts?.length > 0 ? (
                <div>
                  {q.caseStudy.subParts.map((part) => (
                    <div key={part.label} style={{ marginTop: 6 }}>
                      <strong>
                        ({part.label}) [{part.marks}m]:
                      </strong>{' '}
                      <MathText text={part.answerKey} />
                      {part.solutionSteps?.length > 0 && (
                        <ol className="marking-steps-list">
                          {part.solutionSteps.map((step, sIdx) => (
                            <li key={sIdx}>
                              <MathText text={step} />
                            </li>
                          ))}
                        </ol>
                      )}
                      {part.alternative?.answerKey && (
                        <div className="marking-alt-box">
                          <strong>OR ({part.label})(b) Answer:</strong>{' '}
                          <MathText text={part.alternative.answerKey} />
                          {part.alternative.solutionSteps?.length > 0 && (
                            <ol className="marking-steps-list">
                              {part.alternative.solutionSteps.map((step, sIdx) => (
                                <li key={sIdx}>
                                  <MathText text={step} />
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  {q.solutionSteps?.length > 0 && (
                    <div>
                      <strong style={{ fontSize: '0.86rem' }}>Solution Steps:</strong>
                      <ol className="marking-steps-list">
                        {q.solutionSteps.map((step, sIdx) => (
                          <li key={sIdx}>
                            <MathText text={step} />
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {q.alternative?.answerKey && (
                    <div className="marking-alt-box">
                      <strong>OR (b) Answer Key:</strong>{' '}
                      <MathText text={q.alternative.answerKey} />
                      {q.alternative.solutionSteps?.length > 0 && (
                        <ol className="marking-steps-list">
                          {q.alternative.solutionSteps.map((step, sIdx) => (
                            <li key={sIdx}>
                              <MathText text={step} />
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  )}
                </>
              )}

              {q.markingScheme?.length > 0 && (
                <table className="marking-rubric-table">
                  <thead>
                    <tr>
                      <th>Marking Step</th>
                      <th>Marks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {q.markingScheme.map((row, rIdx) => (
                      <tr key={rIdx}>
                        <td>
                          <MathText text={row.step} />
                        </td>
                        <td>{row.marks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </section>
      ))}
    </article>
  )
}

function PaperViewPage() {
  const { id } = useParams()
  const location = useLocation()
  const [paper, setPaper] = useState(location.state?.paper || null)
  const [viewMode, setViewMode] = useState('paper')
  const [loadedId, setLoadedId] = useState(location.state?.paper ? id : null)
  const [error, setError] = useState('')
  const loading = Boolean(id) && loadedId !== id && !paper

  useEffect(() => {
    if (!id) return
    let active = true

    fetchPreboardAssessment(id)
      .then((data) => {
        if (!active) return
        setPaper(data.paper)
        setError('')
      })
      .catch((err) => {
        if (!active) return
        if (!location.state?.paper) {
          const normalized = normalizeApiError(err, 'Unable to load assessment paper.')
          setError(normalized.message)
        }
      })
      .finally(() => {
        if (active) setLoadedId(id)
      })

    return () => {
      active = false
    }
  }, [id, location.state])

  const flaggedQuestions = []
  if (paper?.sections) {
    for (const sec of paper.sections) {
      for (const q of sec.questions || []) {
        const specs = [q.figureSpec, q.alternative?.figureSpec, q.caseStudy?.figureSpec].filter(Boolean)
        if (specs.some((spec) => !validateFigureSpec(spec).valid)) {
          flaggedQuestions.push(q.questionNumber)
        }
      }
    }
  }

  return (
    <div className="paper-view-shell">
      <div className="paper-view-toolbar no-print">
        <div className="paper-view-toolbar-group">
          <Link to="/preboard-paper" className="ui-button ui-button-ghost ui-button-sm">
            <ArrowLeft size={15} /> Back to Preboard Studio
          </Link>
        </div>

        <div className="paper-view-toolbar-group">
          <div className="paper-mode-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'paper'}
              className={`paper-mode-tab ${viewMode === 'paper' ? 'active' : ''}`}
              onClick={() => setViewMode('paper')}
            >
              Question Paper
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'key'}
              className={`paper-mode-tab ${viewMode === 'key' ? 'active' : ''}`}
              onClick={() => setViewMode('key')}
            >
              Answer Key &amp; Marking Scheme
            </button>
          </div>

          <Button
            onClick={() => window.print()}
            disabled={!paper}
            icon={<Printer size={15} />}
          >
            Print A4
          </Button>
        </div>
      </div>

      {error && <AlertBanner tone="danger" title="Paper unavailable" message={error} />}

      {flaggedQuestions.length > 0 && (
        <div className="no-print">
          <AlertBanner
            tone="warning"
            title="Flagged: Unavailable figure(s) detected"
            message={`Question(s) ${flaggedQuestions.map((n) => `Q${n}`).join(', ')} have invalid or unsupported figureSpec definitions and are rendered with a fallback box.`}
          />
        </div>
      )}

      {loading && !paper ? (
        <div className="cbse-paper-sheet">Loading CBSE examination paper...</div>
      ) : paper ? (
        viewMode === 'paper' ? (
          <QuestionPaperSheet paper={paper} />
        ) : (
          <AnswerKeySheet paper={paper} />
        )
      ) : null}
    </div>
  )
}

export default PaperViewPage
