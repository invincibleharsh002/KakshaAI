import { useEffect, useState } from 'react'
import { CheckCircle2, Download, FileSpreadsheet, Printer, ScanLine, Upload } from 'lucide-react'
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
} from '../../components/common'
import { normalizeApiError } from '../../services/api.js'
import {
  downloadCustomOmrPdf,
  downloadOmrAnswerKeyPdf,
  downloadOmrPdf,
  downloadOmrResultsCsv,
  fetchCustomOmrLayout,
  fetchOmrAnalytics,
  fetchOmrConfig,
  listOmrAssessments,
  scoreOmrBatchApi,
} from './omrApi.js'
import { loadOpenCvScript, scanOmrFilesInBrowser } from './omrScanner.js'
import './OmrStudio.css'

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

const OBJECT_ID_REGEX = /^[a-f0-9]{24}$/i

const OPTION_TYPE_CHOICES = [
  { value: 'ABCD', label: '4 Options (A, B, C, D)' },
  { value: 'ABCDE', label: '5 Options (A, B, C, D, E)' },
  { value: 'ABC', label: '3 Options (A, B, C)' },
  { value: 'TF', label: 'True / False (T, F)' },
  { value: '1234', label: 'Numeric (1, 2, 3, 4)' },
]

export default function OmrStudioPage() {
  const [generatorMode, setGeneratorMode] = useState('custom')
  const [savedAssessments, setSavedAssessments] = useState([])
  const [assessmentId, setAssessmentId] = useState('')

  // Sheet header & custom layout configuration
  const [schoolName, setSchoolName] = useState('KakshaAI Model School')
  const [subjectName, setSubjectName] = useState('Mathematics (Standard)')
  const [classSection, setClassSection] = useState('Class X - A')
  const [assessmentNumber, setAssessmentNumber] = useState('UT-01')
  const [totalMarks, setTotalMarks] = useState('20')
  const [examDate, setExamDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [questionCount, setQuestionCount] = useState(20)
  const [optionType, setOptionType] = useState('ABCD')
  const [rollDigits, setRollDigits] = useState(6)
  const [setCode, setSetCode] = useState('A')

  const [omrConfig, setOmrConfig] = useState(null)
  const [openCvReady, setOpenCvReady] = useState(false)

  const [sheets, setSheets] = useState([])
  const [activeSheetIdx, setActiveSheetIdx] = useState(0)
  const [showFlaggedOnly, setShowFlaggedOnly] = useState(false)

  const [classSalt, setClassSalt] = useState('class10-secA-2026')
  const [negativeMarking, setNegativeMarking] = useState(0)
  const [blankCountsAsZero, setBlankCountsAsZero] = useState(true)
  const [retainImages, setRetainImages] = useState(false)

  const [scoreSummary, setScoreSummary] = useState(null)
  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(false)
  const [banner, setBanner] = useState(null)

  useEffect(() => {
    let active = true
    loadOpenCvScript().then((ok) => {
      if (active) setOpenCvReady(ok)
    })
    listOmrAssessments()
      .then((items) => {
        if (active) setSavedAssessments(items)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const buildSheetPayload = () => ({
    setCode,
    schoolName: schoolName.trim() || 'KakshaAI Model School',
    subjectName: subjectName.trim() || 'Mathematics (Standard)',
    classSection: classSection.trim(),
    assessmentNumber: assessmentNumber.trim(),
    totalMarks: totalMarks === '' ? '' : Number(totalMarks),
    examDate: examDate.trim(),
    questionCount: Math.min(60, Math.max(1, Number(questionCount) || 20)),
    optionType,
    rollDigits: Math.min(8, Math.max(4, Number(rollDigits) || 6)),
  })

  const handleLoadConfig = async () => {
    setLoading(true)
    setBanner(null)
    try {
      if (generatorMode === 'custom') {
        const cfg = await fetchCustomOmrLayout(buildSheetPayload())
        setOmrConfig(cfg)
        setBanner({
          tone: 'success',
          text: `Loaded custom OMR layout (${cfg.layout.config.questionCount} questions, options: ${cfg.layout.config.optionLabels.join('/')}). Ready to scan sheets.`,
        })
      } else {
        const trimmed = assessmentId.trim()
        if (!OBJECT_ID_REGEX.test(trimmed)) {
          setBanner({
            tone: 'danger',
            text: 'Select a saved assessment from the list or paste a valid 24-character Assessment ID.',
          })
          return
        }
        const cfg = await fetchOmrConfig(trimmed)
        setOmrConfig(cfg)
        setQuestionCount(cfg.layout.config.questionCount)
        setOptionType(cfg.layout.config.optionType || 'ABCD')
        setBanner({
          tone: 'success',
          text: `Loaded assessment OMR layout (${cfg.layout.config.questionCount} objective questions, Sets: ${Object.keys(cfg.sets || {}).join(', ')}).`,
        })
      }
    } catch (err) {
      const norm = normalizeApiError(err, 'Could not load OMR config.')
      setBanner({ tone: 'danger', text: norm.message })
    } finally {
      setLoading(false)
    }
  }

  const handleDownloadOmrPdf = async () => {
    setLoading(true)
    setBanner(null)
    try {
      const payload = buildSheetPayload()
      if (generatorMode === 'custom') {
        const blob = await downloadCustomOmrPdf(payload)
        triggerBlobDownload(blob, `OMR-Custom-${payload.questionCount}Q-${payload.optionType}-Set-${setCode}.pdf`)
        const cfg = await fetchCustomOmrLayout(payload)
        setOmrConfig(cfg)
        setBanner({
          tone: 'success',
          text: `Downloaded custom A4 OMR sheet (${payload.questionCount} questions, ${payload.optionType}, Set ${setCode}). Print at 100% scale (no Fit to Page).`,
        })
      } else {
        const trimmed = assessmentId.trim()
        if (!OBJECT_ID_REGEX.test(trimmed)) {
          setBanner({
            tone: 'danger',
            text: 'Select a saved assessment or switch to "Custom OMR Sheet" mode to generate without an Assessment ID.',
          })
          return
        }
        const blob = await downloadOmrPdf(trimmed, payload)
        triggerBlobDownload(blob, `OMR-${trimmed}-Set-${setCode}.pdf`)
        const cfg = await fetchOmrConfig(trimmed)
        setOmrConfig(cfg)
        setBanner({
          tone: 'success',
          text: `Downloaded A4 OMR sheet for Set ${setCode}. Print at 100% scale (no Fit to Page).`,
        })
      }
    } catch (err) {
      const norm = normalizeApiError(err, 'OMR PDF generation failed.')
      setBanner({ tone: 'danger', text: norm.message })
    } finally {
      setLoading(false)
    }
  }

  const handleDownloadKeyPdf = async () => {
    const trimmed = assessmentId.trim()
    if (!OBJECT_ID_REGEX.test(trimmed)) {
      setBanner({ tone: 'danger', text: 'Select a saved assessment to download its Answer Key PDF.' })
      return
    }
    setLoading(true)
    try {
      const blob = await downloadOmrAnswerKeyPdf(trimmed, setCode)
      triggerBlobDownload(blob, `OMR-AnswerKey-${trimmed}-Set-${setCode}.pdf`)
    } catch (err) {
      const norm = normalizeApiError(err, 'Answer Key PDF download failed.')
      setBanner({ tone: 'danger', text: norm.message })
    } finally {
      setLoading(false)
    }
  }

  const handleBatchUpload = async (event) => {
    const fileList = Array.from(event.target.files || [])
    if (fileList.length === 0) return
    if (!omrConfig?.layout) {
      setBanner({ tone: 'danger', text: 'Load an Assessment OMR config before scanning sheets.' })
      event.target.value = ''
      return
    }

    setLoading(true)
    setBanner(null)
    try {
      const scanned = await scanOmrFilesInBrowser(
        fileList,
        omrConfig.assessmentId,
        omrConfig.layout,
        fetchOmrConfig,
      )
      setSheets(scanned)
      setActiveSheetIdx(0)
      setScoreSummary(null)
      setBanner({
        tone: 'success',
        text: `Scanned ${scanned.length} sheet(s) locally in browser (images never left your device). Review flagged questions below.`,
      })
    } catch (err) {
      setBanner({ tone: 'danger', text: err.message || 'Scanning failed.' })
    } finally {
      setLoading(false)
      event.target.value = ''
    }
  }

  const fixAnswer = (sheetIdx, questionNumber, nextOption) => {
    setSheets((curr) =>
      curr.map((sheet, idx) => {
        if (idx !== sheetIdx) return sheet
        return {
          ...sheet,
          answers: sheet.answers.map((ans) =>
            ans.questionNumber === questionNumber
              ? {
                  ...ans,
                  marked: nextOption,
                  status: nextOption ? 'marked' : 'blank',
                  confidence: 1,
                  flagged: false,
                }
              : ans,
          ),
        }
      }),
    )
  }

  const updateSheetMeta = (sheetIdx, field, value) => {
    setSheets((curr) =>
      curr.map((sheet, idx) => (idx === sheetIdx ? { ...sheet, [field]: value } : sheet)),
    )
  }

  const handleScoreAndSave = async () => {
    const validSheets = sheets.filter((s) => s.ok)
    if (!omrConfig?.assessmentId || validSheets.length === 0) return

    setLoading(true)
    setBanner(null)
    try {
      const payload = {
        classSalt,
        negativeMarking: Number(negativeMarking) || 0,
        blankCountsAsZero,
        sheets: validSheets.map((s) => ({
          rollNumber: s.rollNumber || '000000',
          setCode: s.setCode || 'A',
          answers: s.answers.map((a) => ({
            questionNumber: a.questionNumber,
            marked: a.marked || '',
            status: a.status,
            confidence: a.confidence,
            flagged: Boolean(a.flagged),
          })),
          flags: s.flags || [],
        })),
      }
      const res = await scoreOmrBatchApi(omrConfig.assessmentId, payload)
      setScoreSummary(res)

      // Privacy default: clear student sheet images from memory immediately after scoring
      if (!retainImages) {
        setSheets((curr) => curr.map((s) => ({ ...s, previewDataUrl: null })))
      }

      const analyticsRes = await fetchOmrAnalytics(omrConfig.assessmentId).catch(() => null)
      if (analyticsRes) setAnalytics(analyticsRes)

      setBanner({
        tone: 'success',
        text: `Scored and saved ${res.scoredCount} pseudonymous Response record(s) (Average: ${res.averageScore}).${!retainImages ? ' Student sheet images cleared from memory.' : ''}`,
      })
    } catch (err) {
      const norm = normalizeApiError(err, 'Scoring failed.')
      setBanner({ tone: 'danger', text: norm.message })
    } finally {
      setLoading(false)
    }
  }

  const handleExportCsv = async () => {
    if (!omrConfig?.assessmentId) return
    try {
      const blob = await downloadOmrResultsCsv(omrConfig.assessmentId)
      triggerBlobDownload(blob, `OMR-Results-${omrConfig.assessmentId}.csv`)
    } catch (err) {
      const norm = normalizeApiError(err, 'CSV export failed.')
      setBanner({ tone: 'danger', text: norm.message })
    }
  }

  const activeSheet = sheets[activeSheetIdx] || null

  return (
    <div className="omr-studio-page">
      <section className="omr-hero">
        <p className="omr-kicker">CLIENT-SIDE OMR GENERATOR &amp; EVALUATOR</p>
        <h1>OMR Sheet Studio</h1>
        <p>
          Generate high-contrast A4 OMR sheets with corner fiducials, QR metadata, and shuffled
          multi-set answer keys. Scan phone photos or PDFs directly in your browser ({openCvReady ? 'OpenCV.js active' : 'deterministic homography active'}) so student images never leave your device.
        </p>
      </section>

      {banner && (
        <AlertBanner
          tone={banner.tone}
          title={banner.tone === 'danger' ? 'Error' : 'Status'}
          message={banner.text}
        />
      )}

      <div className="omr-grid">
        <Card>
          <CardHeader>
            <div>
              <h2 className="section-card-title">1. Generate Print-Ready OMR &amp; Answer Key</h2>
              <p className="section-card-subtitle">
                Print at 100% scale (no &ldquo;Fit to Page&rdquo;) for accurate bubble alignment
              </p>
            </div>
          </CardHeader>
          <CardBody>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <Button
                size="sm"
                variant={generatorMode === 'custom' ? 'primary' : 'secondary'}
                onClick={() => setGeneratorMode('custom')}
              >
                Custom OMR Sheet
              </Button>
              <Button
                size="sm"
                variant={generatorMode === 'assessment' ? 'primary' : 'secondary'}
                onClick={() => setGeneratorMode('assessment')}
              >
                From Saved Assessment ({savedAssessments.length})
              </Button>
            </div>

            {generatorMode === 'assessment' && (
              <div className="omr-form-row">
                <div className="omr-field">
                  <label htmlFor="omr-assessment-select">Saved Assessment</label>
                  <select
                    id="omr-assessment-select"
                    value={assessmentId}
                    onChange={(e) => {
                      const val = e.target.value
                      setAssessmentId(val)
                      const found = savedAssessments.find((item) => item.id === val)
                      if (found) {
                        if (found.subject) setSubjectName(found.subject)
                        if (found.totalMarks) setTotalMarks(String(found.totalMarks))
                        if (found.objectiveCount > 0) setQuestionCount(Math.min(60, found.objectiveCount))
                      }
                    }}
                  >
                    <option value="">-- Select a saved assessment --</option>
                    {savedAssessments.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title} ({item.objectiveCount} obj Qs)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="omr-field">
                  <label htmlFor="omr-assessment-id">Or Paste Assessment ID</label>
                  <input
                    id="omr-assessment-id"
                    type="text"
                    placeholder="24-char ObjectId"
                    value={assessmentId}
                    onChange={(e) => setAssessmentId(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="omr-form-row">
              <div className="omr-field">
                <label htmlFor="omr-school">School Name</label>
                <input
                  id="omr-school"
                  type="text"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                />
              </div>
              <div className="omr-field">
                <label htmlFor="omr-subject">Subject Name</label>
                <input
                  id="omr-subject"
                  type="text"
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                />
              </div>
            </div>

            <div className="omr-form-row">
              <div className="omr-field">
                <label htmlFor="omr-class-sec">Class &amp; Section</label>
                <input
                  id="omr-class-sec"
                  type="text"
                  placeholder="e.g. Class X - A"
                  value={classSection}
                  onChange={(e) => setClassSection(e.target.value)}
                />
              </div>
              <div className="omr-field">
                <label htmlFor="omr-assessment-no">Assessment Number</label>
                <input
                  id="omr-assessment-no"
                  type="text"
                  placeholder="e.g. UT-01 / PB-02"
                  value={assessmentNumber}
                  onChange={(e) => setAssessmentNumber(e.target.value)}
                />
              </div>
            </div>

            <div className="omr-form-row">
              <div className="omr-field">
                <label htmlFor="omr-total-marks">Total Marks</label>
                <input
                  id="omr-total-marks"
                  type="number"
                  min={0}
                  max={500}
                  placeholder="e.g. 20"
                  value={totalMarks}
                  onChange={(e) => setTotalMarks(e.target.value)}
                />
              </div>
              <div className="omr-field">
                <label htmlFor="omr-date">Date</label>
                <input
                  id="omr-date"
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                />
              </div>
            </div>

            <div className="omr-form-row">
              <div className="omr-field">
                <label htmlFor="omr-qcount">Number of Questions (1–60)</label>
                <input
                  id="omr-qcount"
                  type="number"
                  min={1}
                  max={60}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                />
              </div>
              <div className="omr-field">
                <label htmlFor="omr-option-type">Options Type</label>
                <select
                  id="omr-option-type"
                  value={optionType}
                  onChange={(e) => setOptionType(e.target.value)}
                >
                  {OPTION_TYPE_CHOICES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="omr-form-row">
              <div className="omr-field">
                <label htmlFor="omr-roll-digits">Roll Number Digits</label>
                <select
                  id="omr-roll-digits"
                  value={rollDigits}
                  onChange={(e) => setRollDigits(Number(e.target.value))}
                >
                  <option value={4}>4 Digits</option>
                  <option value={5}>5 Digits</option>
                  <option value={6}>6 Digits</option>
                  <option value={7}>7 Digits</option>
                  <option value={8}>8 Digits</option>
                </select>
              </div>
              <div className="omr-field">
                <label htmlFor="omr-set-code">Set Code</label>
                <select
                  id="omr-set-code"
                  value={setCode}
                  onChange={(e) => setSetCode(e.target.value)}
                >
                  <option value="A">Set A (Base)</option>
                  <option value="B">Set B (Shuffled)</option>
                  <option value="C">Set C (Shuffled)</option>
                  <option value="D">Set D (Shuffled)</option>
                </select>
              </div>
            </div>

            <div className="omr-actions">
              <Button variant="secondary" onClick={handleLoadConfig} loading={loading}>
                Load Layout
              </Button>
              <Button
                onClick={handleDownloadOmrPdf}
                loading={loading}
                disabled={generatorMode === 'assessment' && !assessmentId.trim()}
                icon={<Printer size={15} />}
              >
                Download OMR PDF
              </Button>
              {generatorMode === 'assessment' && (
                <Button
                  variant="secondary"
                  onClick={handleDownloadKeyPdf}
                  disabled={!assessmentId.trim()}
                  icon={<Download size={15} />}
                >
                  Answer Key PDF
                </Button>
              )}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <h2 className="section-card-title">2. Scan Sheets in Browser (Batch Upload)</h2>
              <p className="section-card-subtitle">
                JPG, PNG, or multi-page PDF — processed locally on your device
              </p>
            </div>
          </CardHeader>
          <CardBody>
            <div className="omr-form-row">
              <div className="omr-field">
                <label htmlFor="omr-salt">Class Salt (for pseudonymous ID)</label>
                <input
                  id="omr-salt"
                  type="text"
                  value={classSalt}
                  onChange={(e) => setClassSalt(e.target.value)}
                />
              </div>
              <div className="omr-field">
                <label htmlFor="omr-neg">Negative Marking</label>
                <input
                  id="omr-neg"
                  type="number"
                  min={0}
                  max={2}
                  step={0.25}
                  value={negativeMarking}
                  onChange={(e) => setNegativeMarking(Number(e.target.value))}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: '0.82rem', marginBottom: 12 }}>
              <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={blankCountsAsZero}
                  onChange={(e) => setBlankCountsAsZero(e.target.checked)}
                />
                Blank counts as zero
              </label>
              <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={retainImages}
                  onChange={(e) => setRetainImages(e.target.checked)}
                />
                Keep preview images in browser after scoring
              </label>
            </div>

            <div className="omr-actions">
              <label className="ui-button ui-button-primary ui-button-md" style={{ cursor: 'pointer' }}>
                <Upload size={15} /> Upload OMR Images / PDFs
                <input
                  type="file"
                  accept="image/jpeg,image/png,application/pdf"
                  multiple
                  hidden
                  onChange={handleBatchUpload}
                />
              </label>
              {omrConfig && (
                <Button
                  variant="secondary"
                  onClick={handleExportCsv}
                  icon={<FileSpreadsheet size={15} />}
                >
                  Export Class CSV
                </Button>
              )}
            </div>
          </CardBody>
        </Card>
      </div>

      {sheets.length > 0 && (
        <Card>
          <CardHeader>
            <div>
              <h2 className="section-card-title">3. Review Detected Bubbles &amp; Score</h2>
              <p className="section-card-subtitle">
                Fix flagged questions in one click; confident bubbles are auto-accepted
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowFlaggedOnly((prev) => !prev)}
              >
                {showFlaggedOnly ? 'Show All Questions' : 'Show Flagged Only'}
              </Button>
              <Button
                size="sm"
                loading={loading}
                onClick={handleScoreAndSave}
                icon={<CheckCircle2 size={15} />}
              >
                Score &amp; Save ({sheets.filter((s) => s.ok).length})
              </Button>
            </div>
          </CardHeader>
          <CardBody>
            <div className="omr-sheet-tabs">
              {sheets.map((s, idx) => (
                <button
                  key={`${s.label}-${idx}`}
                  type="button"
                  className={`omr-fix-pill ${idx === activeSheetIdx ? 'active' : ''}`}
                  onClick={() => setActiveSheetIdx(idx)}
                >
                  {s.label} {s.ok ? `(${s.flags.length} flags)` : '(Error)'}
                </button>
              ))}
            </div>

            {activeSheet && !activeSheet.ok && (
              <AlertBanner tone="danger" title="Scan failed" message={activeSheet.error} />
            )}

            {activeSheet && activeSheet.ok && (
              <div className="omr-review-layout">
                <div>
                  <div className="omr-form-row">
                    <div className="omr-field">
                      <label>Decoded Roll No.</label>
                      <input
                        type="text"
                        value={activeSheet.rollNumber}
                        onChange={(e) => updateSheetMeta(activeSheetIdx, 'rollNumber', e.target.value)}
                      />
                    </div>
                    <div className="omr-field">
                      <label>Set Code</label>
                      <select
                        value={activeSheet.setCode}
                        onChange={(e) => updateSheetMeta(activeSheetIdx, 'setCode', e.target.value)}
                      >
                        <option value="A">A</option>
                        <option value="B">B</option>
                        <option value="C">C</option>
                        <option value="D">D</option>
                      </select>
                    </div>
                  </div>

                  {activeSheet.previewDataUrl ? (
                    <div className="omr-overlay-stage">
                      <img src={activeSheet.previewDataUrl} alt="Perspective-corrected OMR sheet" />
                      <svg
                        className="omr-overlay-svg"
                        viewBox={`0 0 ${activeSheet.layout.page.widthMm} ${activeSheet.layout.page.heightMm}`}
                      >
                        {activeSheet.answers.map((ans) =>
                          (ans.bubbles || []).map((b) => {
                            const isPicked = ans.marked.includes(b.key)
                            if (!isPicked && !ans.flagged) return null
                            const stroke = ans.flagged
                              ? '#d97706'
                              : isPicked
                                ? '#16a34a'
                                : 'transparent'
                            return (
                              <circle
                                key={`${ans.questionNumber}-${b.key}`}
                                cx={b.cx}
                                cy={b.cy}
                                r={b.r + 0.6}
                                fill="none"
                                stroke={stroke}
                                strokeWidth="0.9"
                              />
                            )
                          }),
                        )}
                      </svg>
                    </div>
                  ) : (
                    <AlertBanner
                      tone="info"
                      title="Image cleared for privacy"
                      message="Student sheet preview was removed from memory after scoring."
                    />
                  )}
                </div>

                <div className="omr-review-list">
                  {activeSheet.answers
                    .filter((a) => (!showFlaggedOnly ? true : a.flagged))
                    .map((ans) => (
                      <div
                        key={ans.questionNumber}
                        className={`omr-q-row ${ans.flagged ? 'flagged' : ''}`}
                      >
                        <div>
                          <strong>Q{ans.questionNumber}</strong>{' '}
                          <Badge tone={ans.flagged ? 'warning' : 'success'}>
                            {ans.status === 'marked'
                              ? `${ans.marked} (${Math.round(ans.confidence * 100)}%)`
                              : ans.status}
                          </Badge>
                        </div>
                        <div className="omr-fix-pills">
                          {(omrConfig?.layout?.config?.optionLabels || ['A', 'B', 'C', 'D']).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              className={`omr-fix-pill ${ans.marked === opt ? 'active' : ''}`}
                              onClick={() => fixAnswer(activeSheetIdx, ans.questionNumber, opt)}
                            >
                              {opt}
                            </button>
                          ))}
                          <button
                            type="button"
                            className={`omr-fix-pill ${!ans.marked ? 'active' : ''}`}
                            onClick={() => fixAnswer(activeSheetIdx, ans.questionNumber, '')}
                          >
                            Blank
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {scoreSummary && (
        <Card>
          <CardHeader>
            <div>
              <h2 className="section-card-title">4. Class Results &amp; Analytics</h2>
              <p className="section-card-subtitle">
                Saved {scoreSummary.scoredCount} pseudonymous responses · Average score:{' '}
                {scoreSummary.averageScore}
              </p>
            </div>
            <Badge tone="success">
              <ScanLine size={12} style={{ marginRight: 4 }} /> Synced to Analytics
            </Badge>
          </CardHeader>
          <CardBody>
            {analytics?.chapterMastery?.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {analytics.chapterMastery.map((c) => (
                  <Badge key={c.chapterNo} tone={c.accuracyPercent >= 70 ? 'success' : 'warning'}>
                    Ch.{c.chapterNo}: {c.accuracyPercent}% ({c.correct}/{c.attempts})
                  </Badge>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  )
}
