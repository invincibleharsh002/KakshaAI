import { useState } from 'react'
import { AlertBanner, Button, SlideOverDrawer } from '../../components/common'
import { COMPETENCY_OPTIONS } from '../../store/workspaceCatalog.js'

/**
 * Slide-over form drawer for creating or editing a syllabus topic and learning outcome.
 */
function TopicFormModal({
  open,
  initialTopic = null,
  activeSubject,
  activeChapter,
  onClose,
  onSubmit,
}) {
  const isEditing = Boolean(initialTopic?._id)
  const [topic, setTopic] = useState(initialTopic?.topic || '')
  const [learningOutcome, setLearningOutcome] = useState(
    initialTopic?.learningOutcome || '',
  )
  const [competencyTag, setCompetencyTag] = useState(
    initialTopic?.competencyTag || COMPETENCY_OPTIONS[0],
  )
  const [weightage, setWeightage] = useState(
    initialTopic?.weightage !== undefined ? String(initialTopic.weightage) : '25',
  )
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    setErrorMessage(null)

    const trimmedTopic = topic.trim()
    const trimmedOutcome = learningOutcome.trim()
    const numericWeightage = Number(weightage)

    if (trimmedTopic.length < 2) {
      setErrorMessage('Topic title must be at least 2 characters.')
      return
    }
    if (trimmedOutcome.length < 5) {
      setErrorMessage('Learning outcome must be at least 5 characters.')
      return
    }
    if (
      Number.isNaN(numericWeightage) ||
      numericWeightage < 1 ||
      numericWeightage > 100
    ) {
      setErrorMessage('Weightage must be between 1% and 100%.')
      return
    }

    setSubmitting(true)
    try {
      await onSubmit({
        board: activeSubject.board,
        classLevel: activeSubject.classLevel,
        subject: activeSubject.subject,
        chapterNumber: activeChapter.number,
        chapter: activeChapter.title,
        ncertSourceFile: activeChapter.sourceFile || '',
        topic: trimmedTopic,
        learningOutcome: trimmedOutcome,
        competencyTag,
        weightage: numericWeightage,
      })
      onClose()
    } catch (error) {
      setErrorMessage(error.message || 'Could not save topic.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Syllabus Topic' : 'Add Syllabus Topic'}
    >
      <form className="topic-modal-form" onSubmit={handleSubmit}>
        <p className="scope-meta-box">
          <strong>Chapter Scope</strong>
          {activeSubject.board} · {activeSubject.classLevel} · {activeSubject.subject} — Ch.{' '}
          {activeChapter.number}: {activeChapter.title}
        </p>

        {errorMessage && (
          <AlertBanner tone="danger" title="Validation error" message={errorMessage} />
        )}

        <div className="field-group">
          <label htmlFor="topic-name-input">Topic Name</label>
          <input
            id="topic-name-input"
            className="field-control"
            type="text"
            placeholder="e.g., Discriminant & Nature of Roots"
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            required
          />
        </div>

        <div className="field-group">
          <label htmlFor="topic-outcome-input">NEP Learning Outcome</label>
          <textarea
            id="topic-outcome-input"
            className="field-control field-textarea"
            placeholder="Describe what learners should demonstrate conceptually or procedurally."
            value={learningOutcome}
            onChange={(event) => setLearningOutcome(event.target.value)}
            required
          />
        </div>

        <div className="topic-modal-row">
          <div className="field-group">
            <label htmlFor="topic-competency-select">Competency Tag</label>
            <select
              id="topic-competency-select"
              className="field-control"
              value={competencyTag}
              onChange={(event) => setCompetencyTag(event.target.value)}
            >
              {COMPETENCY_OPTIONS.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="topic-weightage-input">Weightage (%)</label>
            <input
              id="topic-weightage-input"
              className="field-control"
              type="number"
              min="1"
              max="100"
              value={weightage}
              onChange={(event) => setWeightage(event.target.value)}
              required
            />
          </div>
        </div>

        <div className="topic-modal-actions">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            {isEditing ? 'Save Changes' : 'Create Topic'}
          </Button>
        </div>
      </form>
    </SlideOverDrawer>
  )
}

export default TopicFormModal
