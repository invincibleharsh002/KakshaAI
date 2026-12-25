import { useEffect, useState } from 'react'
import { Download, FileCheck2, Printer, Sparkles, Upload } from 'lucide-react'
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
} from '../../components/common'
import {
  fetchPyqPapers,
  generateSamplePaper,
  patchSamplePaper,
  uploadPyqPaper,
} from './papersApi.js'
import './BoardSamplePapers.css'

const DEFAULT_SECTIONS = [
  { name: 'Section A', type: 'MCQ', count: 20, marksPerQuestion: 1 },
  { name: 'Section B', type: 'Short Answer', count: 5, marksPerQuestion: 2 },
  { name: 'Section C', type: 'Case-Based', count: 2, marksPerQuestion: 4 },
  { name: 'Section D', type: 'Long Answer', count: 3, marksPerQuestion: 6 },
]

function downloadText(filename, text, type = 'text/plain') {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

function BoardSamplePapersPage() {
  const [form, setForm] = useState({
    board: 'CBSE',
    subject: 'Mathematics',
    examYear: 2027,
    patternPreset: 'CBSE 2026',
    totalMarks: 80,
    durationMinutes: 180,
    sections: DEFAULT_SECTIONS,
  })
  const [chapterRows, setChapterRows] = useState([
    { chapterNumber: 1, weightage: 20 },
  ])
  const [pyqs, setPyqs] = useState([])
  const [selectedPyqs, setSelectedPyqs] = useState([])
  const [paper, setPaper] = useState(null)
  const [message, setMessage] = useState(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    fetchPyqPapers({ subject: form.subject })
      .then((data) => setPyqs(data.papers || []))
      .catch((error) => setMessage({ tone: 'warning', text: error.response?.data?.message || 'PYQ registry unavailable.' }))
  }, [form.subject])

  const updateSection = (index, key, value) => {
    setForm((current) => ({
      ...current,
      sections: current.sections.map((section, sectionIndex) =>
        sectionIndex === index
          ? { ...section, [key]: key === 'count' || key === 'marksPerQuestion' ? Number(value) : value }
          : section,
      ),
    }))
  }

  const handleGenerate = async () => {
    setLoading(true)
    setMessage(null)
    try {
      const response = await generateSamplePaper({
        ...form,
        classLevel: 'Class 10',
        chapterWeightages: chapterRows,
        referencedPyqIds: selectedPyqs,
      })
      setPaper(response.paper)
      setMessage({ tone: 'success', text: 'Draft sample paper generated and saved.' })
    } catch (error) {
      setMessage({ tone: 'danger', text: error.response?.data?.message || 'Generation failed.' })
    } finally {
      setLoading(false)
    }
  }

  const handleUpload = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setLoading(true)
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
      setMessage({ tone: 'success', text: 'PYQ uploaded to the private server registry.' })
    } catch (error) {
      setMessage({ tone: 'danger', text: error.response?.data?.message || 'Upload failed.' })
    } finally {
      setLoading(false)
      event.target.value = ''
    }
  }

  const handleQuestionEdit = (questionId, prompt) => {
    setPaper((current) => ({
      ...current,
      sections: current.sections.map((question) =>
        String(question._id) === String(questionId) ? { ...question, prompt } : question,
      ),
    }))
  }

  const handleSave = async (approve = false) => {
    if (!paper?._id) return
    setLoading(true)
    try {
      const response = await patchSamplePaper(paper._id, {
        sections: paper.sections,
        status: approve ? 'approved' : paper.status,
      })
      setPaper(response.paper)
      setMessage({ tone: 'success', text: approve ? 'Sample paper approved.' : 'Draft changes saved.' })
    } catch (error) {
      setMessage({ tone: 'danger', text: error.response?.data?.message || 'Save failed.' })
    } finally {
      setLoading(false)
    }
  }

  const markdown = paper
    ? `# ${paper.board} Class 10 ${paper.subject} Sample Paper\n\nYear: ${paper.examYear} | Marks: ${paper.totalMarks} | Duration: ${paper.durationMinutes} minutes\n\n${paper.sections.map((q) => `## ${q.section} - Q${q.questionNumber} (${q.marks} marks)\n\n${q.prompt}\n\n**Answer:** ${q.answer}\n\n**Marking:** ${q.markingScheme}\n\n**Sources:** ${q.citations.map((citation) => citation.sourceFile).join(', ')}`).join('\n\n')}`
    : ''

  const printPaper = () => {
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(`<html><head><title>Board Sample Paper</title><style>body{font-family:serif;margin:40px}h1{text-align:center}.question{border-bottom:1px solid #ddd;padding:12px 0}.sources{font-size:11px;color:#555}</style></head><body><h1>${paper.board} Class 10 ${paper.subject}</h1><p>Marks: ${paper.totalMarks} | Duration: ${paper.durationMinutes} minutes</p>${paper.sections.map((q) => `<div class="question"><strong>${q.section} - Q${q.questionNumber} (${q.marks} marks)</strong><p>${q.prompt}</p><div class="sources">Sources: ${q.citations.map((c) => c.sourceFile).join(', ')}</div></div>`).join('')}<h2>Answer Key</h2>${paper.sections.map((q) => `<p><strong>Q${q.questionNumber}:</strong> ${q.answer}<br/>Marking: ${q.markingScheme}</p>`).join('')}</body></html>`)
    win.document.close()
  }

  return (
    <div className="board-papers-page">
      <header className="board-papers-header">
        <div>
          <h1>Board Sample Papers</h1>
          <p>Generate a teacher-approved, blueprint-controlled Class 10 board paper grounded in NCERT and uploaded PYQs.</p>
        </div>
        <Badge tone="info">{`Class 10 · ${form.subject}`}</Badge>
      </header>

      {message && <AlertBanner tone={message.tone} title={message.tone === 'danger' ? 'Action needed' : 'Update'} message={message.text} />}

      <div className="paper-layout-grid">
        <Card>
          <CardHeader>
            <div>
              <h2 className="section-card-title">Paper Blueprint</h2>
              <p className="section-card-subtitle">Deterministic marks and section accounting</p>
            </div>
          </CardHeader>
          <CardBody>
            <div className="paper-form-grid">
              <div className="paper-field"><label>Board</label><select value={form.board} onChange={(e) => setForm({ ...form, board: e.target.value })}><option>CBSE</option></select></div>
              <div className="paper-field"><label>Subject</label><select value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })}><option>Mathematics</option><option>Science</option></select></div>
              <div className="paper-field"><label>Exam year</label><input type="number" value={form.examYear} onChange={(e) => setForm({ ...form, examYear: Number(e.target.value) })} /></div>
              <div className="paper-field"><label>Pattern preset</label><select value={form.patternPreset} onChange={(e) => setForm({ ...form, patternPreset: e.target.value })}><option>CBSE 2026</option><option>CBSE 2025</option><option>Custom Blueprint</option></select></div>
              <div className="paper-field"><label>Total marks</label><input type="number" value={form.totalMarks} onChange={(e) => setForm({ ...form, totalMarks: Number(e.target.value) })} /></div>
              <div className="paper-field"><label>Duration (minutes)</label><input type="number" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })} /></div>
            </div>

            <div className="paper-section-grid">
              {form.sections.map((section, index) => (
                <div className="paper-section-row" key={section.name}>
                  <div className="paper-field">
                    <label>{section.name}</label>
                    <select value={section.type} onChange={(e) => updateSection(index, 'type', e.target.value)}>
                      <option>MCQ</option><option>Assertion-Reason</option><option>Short Answer</option><option>Case-Based</option><option>Long Answer</option>
                    </select>
                  </div>
                  <div className="paper-field"><label>Count</label><input type="number" value={section.count} onChange={(e) => updateSection(index, 'count', e.target.value)} /></div>
                  <div className="paper-field"><label>Marks</label><input type="number" value={section.marksPerQuestion} onChange={(e) => updateSection(index, 'marksPerQuestion', e.target.value)} /></div>
                </div>
              ))}
            </div>

            <p className="paper-section-title" style={{ marginTop: 14 }}>Chapter weightage filter</p>
            <div className="paper-section-grid">
              {chapterRows.map((row, index) => (
                <div className="paper-section-row" key={index}>
                  <div className="paper-field"><label>Chapter</label><input type="number" min="1" max="40" value={row.chapterNumber} onChange={(e) => setChapterRows((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, chapterNumber: Number(e.target.value) } : item))} /></div>
                  <div className="paper-field"><label>Weightage %</label><input type="number" min="1" max="100" value={row.weightage} onChange={(e) => setChapterRows((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, weightage: Number(e.target.value) } : item))} /></div>
                  <div />
                </div>
              ))}
            </div>
            <div className="paper-actions">
              <Button variant="ghost" size="sm" onClick={() => setChapterRows((current) => [...current, { chapterNumber: current.length + 1, weightage: 10 }])}>Add chapter</Button>
            </div>

            <div className="paper-actions">
              <label className="ui-button ui-button-secondary ui-button-md" style={{ cursor: 'pointer' }}>
                <Upload size={15} /> Upload PYQ
                <input type="file" accept=".pdf,.json,.csv" onChange={handleUpload} hidden />
              </label>
              <Button onClick={handleGenerate} loading={loading} icon={<Sparkles size={15} />}>Generate draft</Button>
            </div>

            <p className="paper-section-title" style={{ marginTop: 14 }}>Uploaded PYQ selection</p>
            <div className="pyq-list">
              {pyqs.length === 0 && <span>No PYQ registry entries found.</span>}
              {pyqs.map((pyq) => (
                <label className="pyq-option" key={pyq._id}>
                  <input type="checkbox" checked={selectedPyqs.includes(pyq._id)} onChange={(e) => setSelectedPyqs((current) => e.target.checked ? [...current, pyq._id] : current.filter((id) => id !== pyq._id))} />
                  <span>{pyq.year} · {pyq.originalName}<br /><Badge tone={pyq.parsingStatus === 'parsed' ? 'success' : pyq.parsingStatus === 'unsupported' ? 'warning' : 'neutral'}>{pyq.parsingStatus}</Badge></span>
                </label>
              ))}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <h2 className="section-card-title">Preview & Teacher Approval</h2>
              <p className="section-card-subtitle">Edit drafts, inspect citations, then approve or export</p>
            </div>
            {paper && <Badge tone={paper.status === 'approved' ? 'success' : 'warning'}>{paper.status}</Badge>}
          </CardHeader>
          <CardBody>
            {!paper ? (
              <AlertBanner tone="info" title="No draft yet" message="Configure the blueprint and generate a board-style draft." />
            ) : (
              <div className="paper-preview">
                {paper.sections.map((question) => (
                  <article className="paper-question" key={question._id}>
                    <div className="paper-question-head">
                      <strong>{question.section} · Q{question.questionNumber} · {question.marks} marks</strong>
                      {question.duplicateWarning && <Badge tone="warning">Near-duplicate review</Badge>}
                    </div>
                    <textarea value={question.prompt} onChange={(e) => handleQuestionEdit(question._id, e.target.value)} />
                    <div className="marking-note"><strong>Answer key:</strong> {question.answer}</div>
                    <div className="marking-note"><strong>Marking scheme:</strong> {question.markingScheme}</div>
                    <div className="citation-list">
                      {question.citations.map((citation, index) => (
                        <span key={`${citation.sourceFile}-${index}`}>[{index + 1}] {citation.kind.toUpperCase()} · {citation.sourceFile}{citation.year ? ` · ${citation.year}` : ''}{citation.pageNumber ? ` · page ${citation.pageNumber}` : ''}</span>
                      ))}
                    </div>
                  </article>
                ))}
                <div className="paper-actions">
                  <Button variant="secondary" onClick={() => handleSave(false)} icon={<FileCheck2 size={15} />}>Save draft</Button>
                  <Button onClick={() => handleSave(true)} icon={<FileCheck2 size={15} />}>Approve</Button>
                  <Button variant="secondary" onClick={() => downloadText('sample-paper.json', JSON.stringify(paper, null, 2), 'application/json')} icon={<Download size={15} />}>JSON</Button>
                  <Button variant="secondary" onClick={() => downloadText('sample-paper.md', markdown, 'text/markdown')} icon={<Download size={15} />}>Markdown</Button>
                  <Button variant="ghost" onClick={printPaper} icon={<Printer size={15} />}>PDF-ready print</Button>
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  )
}

export default BoardSamplePapersPage
