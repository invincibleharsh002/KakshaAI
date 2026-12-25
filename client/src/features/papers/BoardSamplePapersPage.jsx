import { useEffect, useMemo, useState } from 'react'
import {
  BookOpenCheck,
  CheckCircle2,
  Download,
  FileCheck2,
  FileText,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
} from '../../components/common'
import { jsPDF } from 'jspdf'
import {
  fetchPyqPapers,
  generateSamplePaper,
  patchSamplePaper,
  uploadPyqPaper,
} from './papersApi.js'
import './BoardSamplePapers.css'

const NCERT_MATHS_CHAPTERS = [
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

const PRESETS = [
  {
    id: 'cbse-std-80',
    label: 'CBSE Pre-Board Standard (80 Marks)',
    patternPreset: 'CBSE 2026 Pre-Board Standard',
    paperStream: 'Standard',
    totalMarks: 80,
    durationMinutes: 180,
    sections: [
      { name: 'Section A (MCQ)', type: 'MCQ', count: 18, marksPerQuestion: 1 },
      { name: 'Section A (Assertion-Reason)', type: 'Assertion-Reason', count: 2, marksPerQuestion: 1 },
      { name: 'Section B (Very Short)', type: 'Short Answer', count: 5, marksPerQuestion: 2 },
      { name: 'Section C (Short Answer)', type: 'Short Answer', count: 6, marksPerQuestion: 3 },
      { name: 'Section D (Long Answer)', type: 'Long Answer', count: 4, marksPerQuestion: 5 },
      { name: 'Section E (Case-Based)', type: 'Case-Based', count: 3, marksPerQuestion: 4 },
    ],
  },
  {
    id: 'cbse-basic-80',
    label: 'CBSE Pre-Board Basic (80 Marks)',
    patternPreset: 'CBSE 2026 Pre-Board Basic',
    paperStream: 'Basic',
    totalMarks: 80,
    durationMinutes: 180,
    sections: [
      { name: 'Section A (MCQ)', type: 'MCQ', count: 18, marksPerQuestion: 1 },
      { name: 'Section A (Assertion-Reason)', type: 'Assertion-Reason', count: 2, marksPerQuestion: 1 },
      { name: 'Section B (Very Short)', type: 'Short Answer', count: 5, marksPerQuestion: 2 },
      { name: 'Section C (Short Answer)', type: 'Short Answer', count: 6, marksPerQuestion: 3 },
      { name: 'Section D (Long Answer)', type: 'Long Answer', count: 4, marksPerQuestion: 5 },
      { name: 'Section E (Case-Based)', type: 'Case-Based', count: 3, marksPerQuestion: 4 },
    ],
  },
  {
    id: 'preboard-half-40',
    label: 'Pre-Board Practice Set (40 Marks)',
    patternPreset: 'Pre-Board Practice (40 Marks)',
    paperStream: 'Standard',
    totalMarks: 40,
    durationMinutes: 90,
    sections: [
      { name: 'Section A (MCQ)', type: 'MCQ', count: 10, marksPerQuestion: 1 },
      { name: 'Section B (Very Short)', type: 'Short Answer', count: 4, marksPerQuestion: 2 },
      { name: 'Section C (Short Answer)', type: 'Short Answer', count: 3, marksPerQuestion: 3 },
      { name: 'Section D (Long Answer)', type: 'Long Answer', count: 1, marksPerQuestion: 5 },
      { name: 'Section E (Case-Based)', type: 'Case-Based', count: 2, marksPerQuestion: 4 },
    ],
  },
]

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function downloadText(filename, text, type = 'text/plain') {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

function formatBytes(bytes) {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function BoardSamplePapersPage() {
  const initialPreset = PRESETS[0]
  const [activePresetId, setActivePresetId] = useState(initialPreset.id)
  const [form, setForm] = useState({
    board: 'CBSE',
    subject: 'Mathematics',
    examYear: 2027,
    patternPreset: initialPreset.patternPreset,
    paperStream: initialPreset.paperStream,
    totalMarks: initialPreset.totalMarks,
    durationMinutes: initialPreset.durationMinutes,
    sections: initialPreset.sections,
  })
  const [chapterRows, setChapterRows] = useState([])
  const [serverLibrary, setServerLibrary] = useState([])
  const [availableYears, setAvailableYears] = useState([])
  const [availableStreams, setAvailableStreams] = useState([])
  const [yearFilter, setYearFilter] = useState('All')
  const [streamFilter, setStreamFilter] = useState('All')
  const [libraryQuery, setLibraryQuery] = useState('')
  const [selectedServerPaths, setSelectedServerPaths] = useState([])

  const [pyqs, setPyqs] = useState([])
  const [selectedPyqs, setSelectedPyqs] = useState([])
  const [dbConnected, setDbConnected] = useState(true)

  const [paper, setPaper] = useState(null)
  const [paperSaved, setPaperSaved] = useState(false)
  const [referencedServerPapers, setReferencedServerPapers] = useState([])
  const [activeTab, setActiveTab] = useState('paper')
  const [message, setMessage] = useState(null)
  const [loading, setLoading] = useState(false)
  const [loadedSubject, setLoadedSubject] = useState(null)
  const loadingLibrary = loadedSubject !== form.subject

  useEffect(() => {
    let active = true
    fetchPyqPapers({ subject: form.subject })
      .then((data) => {
        if (!active) return
        setPyqs(data.papers || [])
        setServerLibrary(data.serverLibrary || [])
        setAvailableYears(data.availableYears || [])
        setAvailableStreams(data.availableStreams || [])
        setDbConnected(Boolean(data.dbConnected))
      })
      .catch((error) => {
        if (!active) return
        setMessage({
          tone: 'warning',
          text: error.response?.data?.message || 'Unable to load previous-year board papers from server.',
        })
      })
      .finally(() => {
        if (active) setLoadedSubject(form.subject)
      })
    return () => {
      active = false
    }
  }, [form.subject])

  const configuredMarks = useMemo(
    () =>
      form.sections.reduce(
        (sum, section) => sum + (Number(section.count) || 0) * (Number(section.marksPerQuestion) || 0),
        0,
      ),
    [form.sections],
  )

  const totalQuestionCount = useMemo(
    () => form.sections.reduce((sum, section) => sum + (Number(section.count) || 0), 0),
    [form.sections],
  )

  const marksBalanced = configuredMarks === Number(form.totalMarks)

  const filteredServerPapers = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase()
    return serverLibrary.filter((item) => {
      if (yearFilter !== 'All' && String(item.year) !== String(yearFilter)) return false
      if (streamFilter !== 'All' && item.stream !== streamFilter) return false
      if (q) {
        const hay = `${item.originalName} ${item.paperCode} ${item.stream} ${item.year || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [serverLibrary, yearFilter, streamFilter, libraryQuery])

  const groupedSections = useMemo(() => {
    if (!paper?.sections) return []
    const map = new Map()
    for (const q of paper.sections) {
      if (!map.has(q.section)) map.set(q.section, [])
      map.get(q.section).push(q)
    }
    return [...map.entries()]
  }, [paper])

  const applyPreset = (preset) => {
    setActivePresetId(preset.id)
    setForm((current) => ({
      ...current,
      patternPreset: preset.patternPreset,
      paperStream: preset.paperStream,
      totalMarks: preset.totalMarks,
      durationMinutes: preset.durationMinutes,
      sections: preset.sections.map((s) => ({ ...s })),
    }))
    if (preset.paperStream === 'Basic' || preset.paperStream === 'Standard') {
      setStreamFilter(preset.paperStream)
    }
  }

  const updateSection = (index, key, value) => {
    setForm((current) => ({
      ...current,
      sections: current.sections.map((section, sectionIndex) =>
        sectionIndex === index
          ? {
              ...section,
              [key]: key === 'count' || key === 'marksPerQuestion' ? Number(value) : value,
            }
          : section,
      ),
    }))
  }

  const addSection = () => {
    setForm((current) => ({
      ...current,
      sections: [
        ...current.sections,
        {
          name: `Section ${String.fromCharCode(65 + current.sections.length)}`,
          type: 'Short Answer',
          count: 2,
          marksPerQuestion: 2,
        },
      ],
    }))
  }

  const removeSection = (index) => {
    setForm((current) => ({
      ...current,
      sections: current.sections.filter((_, idx) => idx !== index),
    }))
  }

  const toggleServerPaper = (relativePath) => {
    setSelectedServerPaths((current) =>
      current.includes(relativePath)
        ? current.filter((p) => p !== relativePath)
        : [...current, relativePath],
    )
  }

  const selectTopFourFiltered = () => {
    const picks = filteredServerPapers
      .filter((item) => item.stream !== 'Answer Key')
      .slice(0, 4)
      .map((item) => item.relativePath)
    setSelectedServerPaths(picks)
  }

  const handleGenerate = async () => {
    if (!marksBalanced) {
      setMessage({
        tone: 'danger',
        text: `Blueprint marks sum to ${configuredMarks}, but Total Marks is ${form.totalMarks}. Adjust section counts or marks before generating.`,
      })
      return
    }

    setLoading(true)
    setMessage(null)
    try {
      const response = await generateSamplePaper({
        ...form,
        classLevel: 'Class 10',
        chapterWeightages: chapterRows,
        referencedPyqIds: selectedPyqs,
        serverPaperPaths: selectedServerPaths,
      })
      setPaper(response.paper)
      setPaperSaved(Boolean(response.saved))
      setReferencedServerPapers(response.referencedServerPapers || [])
      setActiveTab('paper')
      setMessage({
        tone: 'success',
        text: response.saved
          ? `Pre-board sample paper (${response.paper.sections.length} questions, ${response.paper.totalMarks} marks) generated and saved.`
          : `Pre-board sample paper generated from ${response.referencedServerPapers?.length || 0} server board paper(s) in local preview mode (connect MongoDB to persist).`,
      })
    } catch (error) {
      setMessage({
        tone: 'danger',
        text: error.response?.data?.message || 'Generation failed. Check blueprint settings and server status.',
      })
    } finally {
      setLoading(false)
    }
  }

  const handleUpload = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setLoading(true)
    setMessage(null)
    try {
      await uploadPyqPaper(file, {
        board: form.board,
        classLevel: 'Class 10',
        subject: form.subject,
        year: form.examYear,
        paperCode: file.name.replace(/\.[^.]+$/, ''),
      })
      const data = await fetchPyqPapers({ subject: form.subject })
      setPyqs(data.papers || [])
      setMessage({ tone: 'success', text: 'PYQ uploaded and parsed into the server registry.' })
    } catch (error) {
      setMessage({ tone: 'danger', text: error.response?.data?.message || 'Upload failed.' })
    } finally {
      setLoading(false)
      event.target.value = ''
    }
  }

  const handleQuestionFieldEdit = (questionId, field, value) => {
    setPaper((current) => ({
      ...current,
      sections: current.sections.map((question) =>
        String(question._id) === String(questionId) ? { ...question, [field]: value } : question,
      ),
    }))
  }

  const handleSave = async (approve = false) => {
    if (!paper?._id) return
    if (!paperSaved) {
      if (approve) {
        setPaper((current) => ({ ...current, status: 'approved' }))
        setMessage({
          tone: 'success',
          text: 'Marked as teacher-approved in local session. Print or export now, or connect MongoDB to persist.',
        })
      } else {
        setMessage({
          tone: 'info',
          text: 'Draft edits updated locally. Connect MongoDB to save permanently.',
        })
      }
      return
    }

    setLoading(true)
    try {
      const response = await patchSamplePaper(paper._id, {
        sections: paper.sections,
        status: approve ? 'approved' : paper.status,
      })
      setPaper(response.paper)
      setMessage({
        tone: 'success',
        text: approve ? 'Pre-board sample paper approved for students.' : 'Draft changes saved.',
      })
    } catch (error) {
      setMessage({ tone: 'danger', text: error.response?.data?.message || 'Save failed.' })
    } finally {
      setLoading(false)
    }
  }

  const markdown = useMemo(() => {
    if (!paper) return ''
    const header = [
      `# ${paper.board} Class 10 ${paper.subject} — Pre-Board Sample Paper (${paper.paperStream || form.paperStream})`,
      ``,
      `Exam Year: ${paper.examYear} | Maximum Marks: ${paper.totalMarks} | Duration: ${paper.durationMinutes} minutes`,
      ``,
    ].join('\n')

    const body = paper.sections
      .map(
        (q) =>
          `## ${q.section} — Q${q.questionNumber} (${q.marks} ${q.marks === 1 ? 'mark' : 'marks'})\n*Chapter: ${q.chapterTitle || 'CBSE Syllabus'}*\n\n${q.prompt}\n\n**Answer:** ${q.answer}\n\n**Marking Scheme:** ${q.markingScheme}\n\n**Sources:** ${(q.citations || []).map((c) => `${c.sourceFile}${c.year ? ` (${c.year})` : ''}`).join(', ')}`,
      )
      .join('\n\n')

    return `${header}\n${body}`
  }, [paper, form.paperStream])

  const printPaper = (includeAnswers = false) => {
    if (!paper) return
    const win = window.open('', '_blank', 'noopener,noreferrer')
    if (!win) return

    const safeBoard = escapeHtml(paper.board)
    const safeSubject = escapeHtml(paper.subject)
    const safeStream = escapeHtml(paper.paperStream || form.paperStream)
    const safeYear = escapeHtml(paper.examYear)
    const safeMarks = escapeHtml(paper.totalMarks)
    const safeDuration = escapeHtml(paper.durationMinutes)

    const sectionsHtml = groupedSections
      .map(([sectionName, items]) => {
        const itemsHtml = items
          .map(
            (q) => `
              <div class="question">
                <div class="q-head">
                  <strong>Q${escapeHtml(q.questionNumber)}.</strong>
                  <span class="q-marks">[${escapeHtml(q.marks)} ${q.marks === 1 ? 'Mark' : 'Marks'}]</span>
                </div>
                <p class="q-body">${escapeHtml(q.prompt)}</p>
                ${
                  includeAnswers
                    ? `<div class="ans"><strong>Answer:</strong> ${escapeHtml(q.answer)}<br/><strong>Marking Scheme:</strong> ${escapeHtml(q.markingScheme)}<br/><span class="sources">Sources: ${escapeHtml((q.citations || []).map((c) => c.sourceFile).join(', '))}</span></div>`
                    : ''
                }
              </div>
            `,
          )
          .join('')
        return `<h2>${escapeHtml(sectionName)}</h2>${itemsHtml}`
      })
      .join('')

    win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${safeBoard} Class 10 ${safeSubject} Pre-Board Paper</title>
  <style>
    body { font-family: Georgia, "Times New Roman", serif; margin: 36px; color: #111; line-height: 1.5; }
    header { text-align: center; border-bottom: 2px solid #111; padding-bottom: 12px; margin-bottom: 18px; }
    h1 { margin: 0 0 6px; font-size: 20px; }
    .meta { display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; margin-top: 8px; }
    .instructions { font-size: 12px; background: #f7f7f7; padding: 10px 14px; border: 1px solid #ddd; margin-bottom: 18px; }
    h2 { font-size: 15px; border-bottom: 1px solid #444; padding-bottom: 4px; margin-top: 22px; }
    .question { padding: 10px 0; border-bottom: 1px solid #e5e5e5; page-break-inside: avoid; }
    .q-head { display: flex; justify-content: space-between; font-size: 13px; }
    .q-body { margin: 6px 0 0; font-size: 13.5px; white-space: pre-wrap; }
    .ans { margin-top: 8px; padding: 8px 10px; background: #f4f8f4; border-left: 3px solid #1d4c40; font-size: 12px; }
    .sources { color: #555; font-size: 11px; }
  </style>
</head>
<body>
  <header>
    <h1>${safeBoard} CLASS X PRE-BOARD EXAMINATION (${safeYear})</h1>
    <div>${safeSubject} (${safeStream}) — ${includeAnswers ? 'Teacher Copy & Marking Scheme' : 'Student Question Paper'}</div>
    <div class="meta">
      <span>Time Allowed: ${safeDuration} Minutes</span>
      <span>Maximum Marks: ${safeMarks}</span>
    </div>
  </header>
  <div class="instructions">
    <strong>General Instructions:</strong>
    1. All questions are compulsory. 2. Read each section carefully before answering. 3. Show clear steps and units wherever applicable.
  </div>
  ${sectionsHtml}
  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`)
    win.document.close()
  }

  const downloadPdf = (includeAnswers = false) => {
    if (!paper) return

    const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
    const margin = 16
    const pageWidth = pdf.internal.pageSize.getWidth()
    const pageHeight = pdf.internal.pageSize.getHeight()
    const contentWidth = pageWidth - margin * 2
    let y = 18

    const ensureSpace = (height) => {
      if (y + height > pageHeight - 16) {
        pdf.addPage()
        y = 18
      }
    }

    const writeText = (text, fontSize = 10, style = 'normal', indent = 0) => {
      pdf.setFont('times', style)
      pdf.setFontSize(fontSize)
      const lines = pdf.splitTextToSize(String(text || ''), contentWidth - indent)
      ensureSpace(lines.length * fontSize * 0.42)
      pdf.text(lines, margin + indent, y)
      y += lines.length * fontSize * 0.42 + 2
    }

    pdf.setFont('times', 'bold')
    pdf.setFontSize(16)
    pdf.text(
      `${paper.board} CLASS X PRE-BOARD EXAMINATION (${paper.examYear})`,
      pageWidth / 2,
      y,
      { align: 'center' },
    )
    y += 8
    pdf.setFontSize(12)
    pdf.text(
      `${paper.subject} (${paper.paperStream || form.paperStream})`,
      pageWidth / 2,
      y,
      { align: 'center' },
    )
    y += 9

    writeText(
      `Time Allowed: ${paper.durationMinutes} minutes        Maximum Marks: ${paper.totalMarks}`,
      10,
      'bold',
    )
    y += 2

    groupedSections.forEach(([sectionName, items]) => {
      ensureSpace(18)
      writeText(sectionName, 12, 'bold')

      items.forEach((question) => {
        ensureSpace(24)
        writeText(
          `Q${question.questionNumber}. [${question.marks} ${question.marks === 1 ? 'Mark' : 'Marks'}]`,
          10,
          'bold',
        )
        writeText(question.prompt, 10)

        if (includeAnswers) {
          writeText(`Answer: ${question.answer}`, 9)
          writeText(`Marking Scheme: ${question.markingScheme}`, 9)
          const sources = (question.citations || [])
            .map((citation) =>
              `${citation.sourceFile || ''}${citation.year ? ` (${citation.year})` : ''}${citation.pageNumber ? `, page ${citation.pageNumber}` : ''}`,
            )
            .filter(Boolean)
            .join('; ')
          writeText(`Sources: ${sources || 'No citation recorded'}`, 8, 'italic')
        }
        y += 3
      })
    })

    const suffix = includeAnswers ? 'Teacher-Copy' : 'Student-Paper'
    pdf.save(
      `CBSE-Class-10-${paper.subject}-${suffix}-${paper.examYear}.pdf`,
    )
  }

  return (
    <div className="board-papers-page">
      <section className="board-papers-hero">
        <div>
          <p className="board-papers-hero-kicker">PRE-BOARD EXAM STUDIO</p>
          <h1>Pre-Board Sample Paper Generator</h1>
          <p>
            Build student-ready Class 10 pre-board question papers grounded in the previous-year CBSE board papers stored on your server and aligned with NCERT chapters.
          </p>
        </div>
        <div className="board-papers-hero-stats">
          <div className="hero-stat-chip">
            <span>Server PYQ Archive</span>
            <strong>{loadingLibrary ? '...' : `${serverLibrary.length} PDFs`}</strong>
          </div>
          <div className="hero-stat-chip">
            <span>Blueprint Total</span>
            <strong>{configuredMarks} / {form.totalMarks} m</strong>
          </div>
          <div className="hero-stat-chip">
            <span>Questions</span>
            <strong>{totalQuestionCount} items</strong>
          </div>
        </div>
      </section>

      {message && (
        <AlertBanner
          tone={message.tone}
          title={message.tone === 'danger' ? 'Action needed' : 'Status'}
          message={message.text}
        />
      )}

      <div className="paper-layout-grid">
        <div className="paper-builder-stack">
          <Card>
            <CardHeader>
              <div>
                <h2 className="section-card-title">1. Pre-Board Blueprint</h2>
                <p className="section-card-subtitle">Choose a CBSE preset or customize sections and marks</p>
              </div>
              <Badge tone={marksBalanced ? 'success' : 'warning'}>
                {marksBalanced ? 'Balanced' : `${form.totalMarks - configuredMarks}m diff`}
              </Badge>
            </CardHeader>
            <CardBody>
              <div className="preset-row">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`preset-pill ${activePresetId === preset.id ? 'active' : ''}`}
                    onClick={() => applyPreset(preset)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="paper-form-grid">
                <div className="paper-field">
                  <label>Subject</label>
                  <select
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  >
                    <option value="Mathematics">Mathematics</option>
                    <option value="Science">Science</option>
                  </select>
                </div>
                <div className="paper-field">
                  <label>Paper Stream</label>
                  <select
                    value={form.paperStream}
                    onChange={(e) => setForm({ ...form, paperStream: e.target.value })}
                  >
                    <option value="Standard">Standard (041)</option>
                    <option value="Basic">Basic (241)</option>
                    <option value="General">General</option>
                  </select>
                </div>
                <div className="paper-field">
                  <label>Target Exam Year</label>
                  <input
                    type="number"
                    min="2025"
                    max="2100"
                    value={form.examYear}
                    onChange={(e) => setForm({ ...form, examYear: Number(e.target.value) })}
                  />
                </div>
                <div className="paper-field">
                  <label>Duration (minutes)</label>
                  <input
                    type="number"
                    min="30"
                    max="300"
                    value={form.durationMinutes}
                    onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })}
                  />
                </div>
                <div className="paper-field">
                  <label>Maximum Marks</label>
                  <input
                    type="number"
                    min="1"
                    max="200"
                    value={form.totalMarks}
                    onChange={(e) => setForm({ ...form, totalMarks: Number(e.target.value) })}
                  />
                </div>
                <div className="paper-field">
                  <label>Board</label>
                  <select
                    value={form.board}
                    onChange={(e) => setForm({ ...form, board: e.target.value })}
                  >
                    <option value="CBSE">CBSE</option>
                  </select>
                </div>
              </div>

              <div className="marks-meter">
                <span>
                  Configured: <strong>{configuredMarks} / {form.totalMarks} marks</strong> ({totalQuestionCount} questions)
                </span>
                <Button variant="ghost" size="sm" onClick={addSection} icon={<Plus size={14} />}>
                  Add section
                </Button>
              </div>

              <div className="paper-section-list">
                {form.sections.map((section, index) => (
                  <div className="paper-section-row" key={`${section.name}-${index}`}>
                    <div className="paper-field">
                      <label>{section.name}</label>
                      <select
                        value={section.type}
                        onChange={(e) => updateSection(index, 'type', e.target.value)}
                      >
                        <option value="MCQ">MCQ</option>
                        <option value="Assertion-Reason">Assertion-Reason</option>
                        <option value="Short Answer">Short Answer</option>
                        <option value="Case-Based">Case-Based</option>
                        <option value="Long Answer">Long Answer</option>
                      </select>
                    </div>
                    <div className="paper-field">
                      <label>Qs</label>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={section.count}
                        onChange={(e) => updateSection(index, 'count', e.target.value)}
                      />
                    </div>
                    <div className="paper-field">
                      <label>Marks</label>
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={section.marksPerQuestion}
                        onChange={(e) => updateSection(index, 'marksPerQuestion', e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className="icon-remove-btn"
                      title="Remove section"
                      disabled={form.sections.length <= 1}
                      onClick={() => removeSection(index)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="marks-meter" style={{ marginTop: 14 }}>
                <span>
                  Chapter Focus:{' '}
                  <strong>
                    {chapterRows.length === 0 ? 'Full Syllabus (All Chapters)' : `${chapterRows.length} selected`}
                  </strong>
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setChapterRows((current) => [
                      ...current,
                      {
                        chapterNumber:
                          NCERT_MATHS_CHAPTERS[current.length % NCERT_MATHS_CHAPTERS.length].number,
                        weightage: 20,
                      },
                    ])
                  }
                  icon={<Plus size={14} />}
                >
                  Filter chapter
                </Button>
              </div>

              {chapterRows.length > 0 && (
                <div className="paper-section-list">
                  {chapterRows.map((row, index) => (
                    <div className="paper-chapter-row" key={index}>
                      <div className="paper-field">
                        <label>NCERT Chapter</label>
                        <select
                          value={row.chapterNumber}
                          onChange={(e) =>
                            setChapterRows((current) =>
                              current.map((item, idx) =>
                                idx === index ? { ...item, chapterNumber: Number(e.target.value) } : item,
                              ),
                            )
                          }
                        >
                          {NCERT_MATHS_CHAPTERS.map((ch) => (
                            <option key={ch.number} value={ch.number}>
                              Ch. {ch.number} — {ch.title}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="paper-field">
                        <label>Weight %</label>
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={row.weightage}
                          onChange={(e) =>
                            setChapterRows((current) =>
                              current.map((item, idx) =>
                                idx === index ? { ...item, weightage: Number(e.target.value) } : item,
                              ),
                            )
                          }
                        />
                      </div>
                      <button
                        type="button"
                        className="icon-remove-btn"
                        title="Remove chapter filter"
                        onClick={() =>
                          setChapterRows((current) => current.filter((_, idx) => idx !== index))
                        }
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <h2 className="section-card-title">2. Previous-Year Board Papers (Server)</h2>
                <p className="section-card-subtitle">
                  {selectedServerPaths.length > 0
                    ? `${selectedServerPaths.length} server paper(s) selected as pattern reference`
                    : 'Auto-uses top 4 matching server board papers if none selected'}
                </p>
              </div>
              <Badge tone="sage">{filteredServerPapers.length} shown</Badge>
            </CardHeader>
            <CardBody>
              <div className="library-filters">
                <div className="library-search-row">
                  <div className="paper-field">
                    <input
                      type="search"
                      placeholder="Search board papers (e.g. 2025, 30-1-1, Basic)..."
                      value={libraryQuery}
                      onChange={(e) => setLibraryQuery(e.target.value)}
                    />
                  </div>
                  <Button variant="ghost" size="sm" onClick={selectTopFourFiltered}>
                    Pick 4
                  </Button>
                </div>

                <div className="library-filter-pills">
                  <button
                    type="button"
                    className={`filter-chip ${yearFilter === 'All' ? 'active' : ''}`}
                    onClick={() => setYearFilter('All')}
                  >
                    All years
                  </button>
                  {availableYears.map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      className={`filter-chip ${String(yearFilter) === String(yr) ? 'active' : ''}`}
                      onClick={() => setYearFilter(String(yr))}
                    >
                      {yr}
                    </button>
                  ))}
                </div>

                <div className="library-filter-pills">
                  <button
                    type="button"
                    className={`filter-chip ${streamFilter === 'All' ? 'active' : ''}`}
                    onClick={() => setStreamFilter('All')}
                  >
                    All streams
                  </button>
                  {availableStreams.map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`filter-chip ${streamFilter === st ? 'active' : ''}`}
                      onClick={() => setStreamFilter(st)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pyq-list">
                {loadingLibrary && <span>Scanning server board paper library...</span>}
                {!loadingLibrary && filteredServerPapers.length === 0 && (
                  <span>No matching board papers found for the current filters.</span>
                )}
                {filteredServerPapers.slice(0, 60).map((item) => {
                  const isChecked = selectedServerPaths.includes(item.relativePath)
                  return (
                    <label
                      className={`pyq-option ${isChecked ? 'selected' : ''}`}
                      key={item.relativePath}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleServerPaper(item.relativePath)}
                      />
                      <div>
                        <div className="pyq-option-name">{item.originalName}</div>
                        <div className="pyq-option-meta">
                          {item.year && <Badge tone="info">{item.year}</Badge>}
                          <Badge tone={item.stream === 'Answer Key' ? 'warning' : 'sage'}>
                            {item.stream}
                          </Badge>
                          <span>{formatBytes(item.sizeBytes)}</span>
                        </div>
                      </div>
                    </label>
                  )
                })}
              </div>

              {selectedServerPaths.length > 0 && (
                <div className="paper-actions">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedServerPaths([])}
                  >
                    Clear selection ({selectedServerPaths.length})
                  </Button>
                </div>
              )}

              {pyqs.length > 0 && (
                <>
                  <p className="paper-section-title" style={{ marginTop: 14 }}>
                    Additional Uploaded PYQs ({pyqs.length})
                  </p>
                  <div className="pyq-list" style={{ maxHeight: 150 }}>
                    {pyqs.map((pyq) => (
                      <label className="pyq-option" key={pyq._id}>
                        <input
                          type="checkbox"
                          checked={selectedPyqs.includes(pyq._id)}
                          onChange={(e) =>
                            setSelectedPyqs((current) =>
                              e.target.checked
                                ? [...current, pyq._id]
                                : current.filter((id) => id !== pyq._id),
                            )
                          }
                        />
                        <div>
                          <div className="pyq-option-name">
                            {pyq.year} · {pyq.originalName}
                          </div>
                          <div className="pyq-option-meta">
                            <Badge tone={pyq.parsingStatus === 'parsed' ? 'success' : 'warning'}>
                              {pyq.parsingStatus}
                            </Badge>
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </>
              )}

              <div className="paper-actions">
                <Button
                  onClick={handleGenerate}
                  loading={loading}
                  disabled={!marksBalanced}
                  icon={<Sparkles size={15} />}
                >
                  Generate Pre-Board Paper
                </Button>
                {dbConnected && (
                  <label className="ui-button ui-button-secondary ui-button-md" style={{ cursor: 'pointer' }}>
                    <Upload size={15} /> Upload Extra PYQ
                    <input type="file" accept=".pdf,.json,.csv" onChange={handleUpload} hidden />
                  </label>
                )}
              </div>
            </CardBody>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div>
              <h2 className="section-card-title">3. Pre-Board Paper Preview &amp; Teacher Approval</h2>
              <p className="section-card-subtitle">
                Inspect exam formatting, edit questions or marking rubrics, then print student &amp; teacher copies
              </p>
            </div>
            {paper && (
              <Badge tone={paper.status === 'approved' ? 'success' : 'warning'}>
                {paper.status === 'approved' ? 'Approved' : 'Draft'}
              </Badge>
            )}
          </CardHeader>
          <CardBody>
            {!paper ? (
              <div className="empty-preview-box">
                <BookOpenCheck size={32} style={{ margin: '0 auto', color: 'var(--accent-primary)' }} />
                <h3>Ready to build a Pre-Board Sample Paper</h3>
                <p>
                  Select previous-year board papers from your server archive on the left (or keep auto-match) and click <strong>Generate Pre-Board Paper</strong> to create a full CBSE exam sheet with marking scheme.
                </p>
              </div>
            ) : (
              <div>
                <div className="exam-sheet-banner">
                  <h3>
                    {paper.board} Class 10 {paper.subject} ({paper.paperStream || form.paperStream}) — Pre-Board Sample Paper
                  </h3>
                  <div className="exam-sheet-meta">
                    <span><strong>Exam Year:</strong> {paper.examYear}</span>
                    <span><strong>Max Marks:</strong> {paper.totalMarks}</span>
                    <span><strong>Duration:</strong> {paper.durationMinutes} mins</span>
                    <span><strong>Questions:</strong> {paper.sections.length}</span>
                  </div>
                  <ol className="exam-instructions">
                    <li>All questions are compulsory; internal choices may be added by the teacher during review.</li>
                    <li>Questions are aligned to NCERT chapters and grounded in previous-year CBSE board exam patterns.</li>
                  </ol>
                  {referencedServerPapers.length > 0 && (
                    <div className="grounded-sources-bar">
                      {referencedServerPapers.map((ref) => (
                        <Badge key={ref.relativePath} tone="sage">
                          <FileText size={11} style={{ marginRight: 4 }} />
                          {ref.year ? `${ref.year} · ` : ''}{ref.sourceFile}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="paper-actions" style={{ marginBottom: 14, marginTop: 0 }}>
                  <Button
                    onClick={() => printPaper(false)}
                    icon={<Printer size={15} />}
                  >
                    Print Student Paper (PDF)
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => printPaper(true)}
                    icon={<Printer size={15} />}
                  >
                    Print Teacher Copy
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => downloadPdf(false)}
                    icon={<Download size={15} />}
                  >
                    Download PDF
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => downloadPdf(true)}
                    icon={<Download size={15} />}
                  >
                    Download Teacher PDF
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => handleSave(false)}
                    loading={loading}
                    icon={<FileCheck2 size={15} />}
                  >
                    Save Draft
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => handleSave(true)}
                    loading={loading}
                    icon={<CheckCircle2 size={15} />}
                  >
                    Approve
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      downloadText(
                        `pre-board-${paper.subject.toLowerCase()}-${paper.examYear}.md`,
                        markdown,
                        'text/markdown',
                      )
                    }
                    icon={<Download size={15} />}
                  >
                    Markdown
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      downloadText(
                        `pre-board-${paper.subject.toLowerCase()}-${paper.examYear}.json`,
                        JSON.stringify(paper, null, 2),
                        'application/json',
                      )
                    }
                    icon={<Download size={15} />}
                  >
                    JSON
                  </Button>
                </div>

                <div className="preview-tabs" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'paper'}
                    className={`preview-tab ${activeTab === 'paper' ? 'active' : ''}`}
                    onClick={() => setActiveTab('paper')}
                  >
                    Question Paper View
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'edit'}
                    className={`preview-tab ${activeTab === 'edit' ? 'active' : ''}`}
                    onClick={() => setActiveTab('edit')}
                  >
                    Edit Questions &amp; Rubrics
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'answers'}
                    className={`preview-tab ${activeTab === 'answers' ? 'active' : ''}`}
                    onClick={() => setActiveTab('answers')}
                  >
                    Answer Key &amp; Marking Scheme
                  </button>
                </div>

                {activeTab === 'paper' && (
                  <div className="paper-preview">
                    {groupedSections.map(([sectionName, items]) => (
                      <div key={sectionName}>
                        <div className="paper-section-heading">
                          <span>{sectionName}</span>
                          <span>
                            {items.length} Qs · {items.reduce((sum, q) => sum + q.marks, 0)} marks
                          </span>
                        </div>
                        <div className="paper-preview">
                          {items.map((question) => (
                            <article className="paper-question" key={question._id}>
                              <div className="paper-question-head">
                                <strong>
                                  Q{question.questionNumber} · {question.chapterTitle || 'CBSE Syllabus'}
                                </strong>
                                <div style={{ display: 'flex', gap: 6 }}>
                                  {question.duplicateWarning && (
                                    <Badge tone="warning">Duplicate check</Badge>
                                  )}
                                  <Badge tone="info">
                                    {question.marks} {question.marks === 1 ? 'mark' : 'marks'}
                                  </Badge>
                                </div>
                              </div>
                              <p className="paper-question-prompt">{question.prompt}</p>
                              <div className="citation-list">
                                {(question.citations || []).map((citation, index) => (
                                  <span key={`${citation.sourceFile}-${index}`}>
                                    [{index + 1}] {String(citation.kind || 'ref').toUpperCase()} ·{' '}
                                    {citation.sourceFile}
                                    {citation.year ? ` (${citation.year})` : ''}
                                    {citation.pageNumber ? ` · p.${citation.pageNumber}` : ''}
                                  </span>
                                ))}
                              </div>
                            </article>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'edit' && (
                  <div className="paper-preview">
                    {paper.sections.map((question) => (
                      <article className="paper-question" key={question._id}>
                        <div className="paper-question-head">
                          <strong>
                            {question.section} · Q{question.questionNumber} · {question.marks} marks
                          </strong>
                          <Badge tone="neutral">{question.chapterTitle || 'Syllabus'}</Badge>
                        </div>

                        <div className="editor-field-group">
                          <label>Question Prompt</label>
                          <textarea
                            value={question.prompt}
                            onChange={(e) =>
                              handleQuestionFieldEdit(question._id, 'prompt', e.target.value)
                            }
                          />
                        </div>

                        <div className="editor-field-group">
                          <label>Answer Key</label>
                          <textarea
                            value={question.answer || ''}
                            onChange={(e) =>
                              handleQuestionFieldEdit(question._id, 'answer', e.target.value)
                            }
                          />
                        </div>

                        <div className="editor-field-group">
                          <label>Step-wise Marking Scheme</label>
                          <textarea
                            value={question.markingScheme || ''}
                            onChange={(e) =>
                              handleQuestionFieldEdit(question._id, 'markingScheme', e.target.value)
                            }
                          />
                        </div>
                      </article>
                    ))}
                  </div>
                )}

                {activeTab === 'answers' && (
                  <div className="paper-preview">
                    {paper.sections.map((question) => (
                      <article className="paper-question" key={question._id}>
                        <div className="paper-question-head">
                          <strong>
                            Q{question.questionNumber} ({question.section}) · {question.chapterTitle}
                          </strong>
                          <Badge tone="info">{question.marks} marks</Badge>
                        </div>
                        <div className="marking-note">
                          <strong>Answer:</strong> {question.answer}
                        </div>
                        <div className="marking-note">
                          <strong>Marking Scheme:</strong> {question.markingScheme}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  )
}

export default BoardSamplePapersPage
