import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, FileSpreadsheet, Sparkles } from 'lucide-react'
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
} from '../../components/common'
import { normalizeApiError } from '../../services/api.js'
import { generateQuestionsApi } from '../questions/questionsApi.js'
import {
  fetchChapterTestPresets,
  fetchPreboardTopics,
  generateChapterAssessmentApi,
} from './preboardApi.js'
import './CreateTest.css'

const CHAPTERS = [
  { number: 1, title: 'Real Numbers' },
  { number: 2, title: 'Polynomials' },
  { number: 3, title: 'Pair of Linear Equations' },
  { number: 4, title: 'Quadratic Equations' },
  { number: 5, title: 'Arithmetic Progressions' },
  { number: 6, title: 'Triangles' },
  { number: 7, title: 'Coordinate Geometry' },
  { number: 8, title: 'Intro to Trigonometry' },
  { number: 9, title: 'Applications of Trig' },
  { number: 10, title: 'Circles' },
  { number: 11, title: 'Areas Related to Circles' },
  { number: 12, title: 'Surface Areas & Volumes' },
  { number: 13, title: 'Statistics' },
  { number: 14, title: 'Probability' },
]

const FALLBACK_PRESETS = [
  { key: 'quick-quiz', label: 'Quick Quiz (10 Marks)', description: '10 × 1-mark MCQs', totalMarks: 10 },
  { key: 'unit-test', label: 'Unit Test (25 Marks)', description: '8 MCQ + 2 A-R, 2 VSA, 2 SA, 1 LA (with OR)', totalMarks: 25 },
  { key: 'multi-chapter', label: 'Multi-Chapter Test (40 Marks)', description: 'Mixed Sections A–E with internal choices', totalMarks: 40 },
  { key: 'full-syllabus', label: 'Full Syllabus Pre-Board (80 Marks)', description: 'Complete 38-question CBSE Standard paper', totalMarks: 80 },
]

export default function CreateTestPage() {
  const [selectedChapters, setSelectedChapters] = useState([4])
  const [preset, setPreset] = useState('unit-test')
  const [presets, setPresets] = useState(FALLBACK_PRESETS)
  const [topics, setTopics] = useState([])
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [generatingMissing, setGeneratingMissing] = useState(false)
  const [statusMsg, setStatusMsg] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([
      fetchChapterTestPresets().catch(() => null),
      fetchPreboardTopics().catch(() => null),
    ]).then(([presetRes, topicRes]) => {
      if (!active) return
      if (presetRes?.presets?.length) setPresets(presetRes.presets)
      if (topicRes?.topics?.length) setTopics(topicRes.topics)
    })
    return () => {
      active = false
    }
  }, [])

  const topicsInSelectedChapters = useMemo(
    () => topics.filter((t) => selectedChapters.includes(Number(t.chapterNo))),
    [topics, selectedChapters],
  )

  const toggleChapter = (chNo) => {
    setSelectedChapters((curr) =>
      curr.includes(chNo)
        ? curr.filter((n) => n !== chNo)
        : [...curr, chNo].sort((a, b) => a - b),
    )
  }

  const handlePresetSelect = (nextPreset) => {
    setPreset(nextPreset)
    if (nextPreset === 'full-syllabus') {
      setSelectedChapters(CHAPTERS.map((c) => c.number))
    }
  }

  const handleAssemble = async () => {
    if (selectedChapters.length === 0) {
      setStatusMsg({ tone: 'danger', text: 'Select at least one chapter first.' })
      return
    }
    setLoading(true)
    setStatusMsg(null)
    try {
      const data = await generateChapterAssessmentApi({
        chapterNos: selectedChapters,
        preset,
      })
      setResult(data)
    } catch (err) {
      const normalized = normalizeApiError(err, 'Failed to assemble chapter test.')
      setStatusMsg({ tone: 'danger', text: normalized.message })
    } finally {
      setLoading(false)
    }
  }

  const handleGenerateMissing = async () => {
    const shortfalls = (result?.coverageReport?.shortfalls || []).filter(
      (s) => s.scope === 'section' || s.scope === 'section_type',
    )
    if (shortfalls.length === 0) return

    setGeneratingMissing(true)
    setStatusMsg(null)
    let totalGenerated = 0
    let totalDrafts = 0
    let errors = 0

    try {
      // Distribute missing generation requests across topics in selected chapters
      const candidateTopics =
        topicsInSelectedChapters.length > 0
          ? topicsInSelectedChapters
          : selectedChapters.map((chNo) => ({ _id: undefined, chapterNo: chNo }))

      let topicCursor = 0
      for (const sf of shortfalls.slice(0, 4)) {
        const targetTopic = candidateTopics[topicCursor % candidateTopics.length]
        topicCursor += 1
        try {
          const genRes = await generateQuestionsApi({
            chapterNo: Number(targetTopic.chapterNo),
            ...(targetTopic._id ? { topicId: targetTopic._id } : {}),
            type: sf.type,
            marks: Number(sf.marksEach || 1),
            bloomLevel: 'Apply',
            competencyBased: sf.type === 'case' || sf.type === 'assertion_reason',
            count: Math.min(5, Math.max(1, Number(sf.missing || 1))),
          })
          totalGenerated += genRes.generatedCount || 0
          totalDrafts += genRes.draftCount || 0
        } catch {
          errors += 1
        }
      }

      setStatusMsg({
        tone: errors > 0 && totalDrafts === 0 ? 'warning' : 'success',
        text: `Generated ${totalGenerated} item(s) across topics (${totalDrafts} saved as draft${errors > 0 ? `, ${errors} request(s) failed` : ''}). Open Generate & Review to approve them, then re-assemble.`,
      })
    } finally {
      setGeneratingMissing(false)
    }
  }

  const coverage = result?.coverageReport

  return (
    <div className="create-test-page">
      <section className="create-test-hero">
        <p className="create-test-kicker">CHAPTER-WISE &amp; UNIT ASSESSMENT BUILDER</p>
        <h1>Create Test</h1>
        <p>
          Pick one or more CBSE Class X Mathematics chapters and a test preset to assemble a
          non-repeating assessment spread evenly across subtopics, with live coverage and one-click
          missing-question generation.
        </p>
      </section>

      {statusMsg && (
        <AlertBanner
          tone={statusMsg.tone}
          title={statusMsg.tone === 'danger' ? 'Error' : 'Status'}
          message={statusMsg.text}
        />
      )}

      <div className="create-test-grid">
        <Card>
          <CardHeader>
            <div>
              <h2 className="section-card-title">1. Chapters &amp; Preset</h2>
              <p className="section-card-subtitle">
                {selectedChapters.length} chapter(s) · {topicsInSelectedChapters.length} subtopic(s) in scope
              </p>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSelectedChapters(CHAPTERS.map((c) => c.number))}
              >
                All 14
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelectedChapters([])}>
                Clear
              </Button>
            </div>
          </CardHeader>
          <CardBody>
            <div className="chapter-multiselect-grid">
              {CHAPTERS.map((ch) => {
                const active = selectedChapters.includes(ch.number)
                return (
                  <button
                    key={ch.number}
                    type="button"
                    className={`chapter-chip-btn ${active ? 'selected' : ''}`}
                    onClick={() => toggleChapter(ch.number)}
                  >
                    Ch.{ch.number} {ch.title}
                  </button>
                )
              })}
            </div>

            <div className="preset-card-grid" style={{ marginTop: 16 }}>
              {presets.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`preset-option-card ${preset === item.key ? 'active' : ''}`}
                  onClick={() => handlePresetSelect(item.key)}
                >
                  <strong>{item.label}</strong>
                  <span>{item.description}</span>
                </button>
              ))}
            </div>

            <div className="create-test-actions">
              <Button
                onClick={handleAssemble}
                loading={loading}
                disabled={selectedChapters.length === 0}
                icon={<FileSpreadsheet size={15} />}
              >
                Assemble Test
              </Button>
              {result?.assessment?._id && (
                <Link
                  to={`/paper/${result.assessment._id}`}
                  state={{ paper: result.paper }}
                  className="ui-button ui-button-secondary ui-button-md"
                >
                  <ExternalLink size={15} /> Open Paper (/paper/:id)
                </Link>
              )}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <h2 className="section-card-title">2. Live Coverage &amp; Shortfalls</h2>
              <p className="section-card-subtitle">
                {coverage
                  ? `Achieved ${coverage.achievedMarks} / ${coverage.targetMarks} marks (${coverage.selectedQuestions} / ${coverage.requestedQuestions} Qs)`
                  : 'Assemble a test to inspect per-chapter, per-topic, and Bloom coverage'}
              </p>
            </div>
            {coverage && (
              <Badge tone={coverage.isComplete ? 'success' : 'warning'}>
                {coverage.isComplete ? 'Complete' : `${coverage.shortfalls.length} Shortfall(s)`}
              </Badge>
            )}
          </CardHeader>
          <CardBody>
            {!coverage ? (
              <div>
                <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginTop: 0 }}>
                  Subtopics in your current chapter selection ({topicsInSelectedChapters.length}):
                </p>
                <div className="chapter-multiselect-grid">
                  {topicsInSelectedChapters.map((t) => (
                    <Badge key={t._id || t.topicKey} tone="sage">
                      Ch.{t.chapterNo} · {t.topic}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                {coverage.shortfalls.length > 0 && (
                  <div className="shortfall-panel">
                    <AlertBanner
                      tone="warning"
                      title={`Shortfall detected (missing ${coverage.missingMarks} marks)`}
                      message={
                        <ul style={{ margin: 0, paddingLeft: 18 }}>
                          {coverage.shortfalls.map((sf, idx) => (
                            <li key={idx}>{sf.message}</li>
                          ))}
                        </ul>
                      }
                    />
                    <div className="create-test-actions" style={{ marginTop: 0 }}>
                      <Button
                        size="sm"
                        loading={generatingMissing}
                        onClick={handleGenerateMissing}
                        icon={<Sparkles size={14} />}
                      >
                        Generate missing questions
                      </Button>
                      <Link
                        to="/generate-review"
                        className="ui-button ui-button-secondary ui-button-sm"
                      >
                        Review &amp; Approve Drafts
                      </Link>
                    </div>
                  </div>
                )}

                <h3 style={{ margin: '16px 0 4px', fontSize: '0.88rem' }}>Per-Topic Coverage</h3>
                <table className="coverage-table">
                  <thead>
                    <tr>
                      <th>Chapter</th>
                      <th>Subtopic</th>
                      <th>Qs</th>
                      <th>Marks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(coverage.perTopic || []).map((row) => (
                      <tr key={row.topicId || row.topicKey}>
                        <td>Ch.{row.chapterNo}</td>
                        <td>{row.topic}</td>
                        <td>{row.questionCount}</td>
                        <td>{row.marks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <h3 style={{ margin: '16px 0 4px', fontSize: '0.88rem' }}>Bloom Distribution</h3>
                <div className="chapter-multiselect-grid">
                  {(coverage.bloomDistribution || []).map((b) => (
                    <Badge key={b.bloomLevel} tone={b.count > 0 ? 'info' : 'neutral'}>
                      {b.bloomLevel}: {b.count} Qs ({b.marks}m)
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
