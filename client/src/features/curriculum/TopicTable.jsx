import { Pencil, Trash2 } from 'lucide-react'
import { Badge, Button } from '../../components/common'

/**
 * Displays chapter topics, learning outcomes, competency tags, and syllabus weightage actions.
 */
function TopicTable({ topics, onEdit, onRequestDelete }) {
  return (
    <div className="topic-list" role="list" aria-label="Chapter topics">
      {topics.map((item) => (
        <article key={item._id} className="topic-row" role="listitem">
          <div className="topic-row-head">
            <div>
              <h3 className="topic-row-title">{item.topic}</h3>
              <p className="topic-row-outcome">{item.learningOutcome}</p>
            </div>
            <span className="topic-weight-pill" aria-label={`Weightage ${item.weightage} percent`}>
              {item.weightage}%
            </span>
          </div>

          <div className="topic-row-meta">
            <div className="topic-meta-left">
              <Badge tone="sage">{item.competencyTag}</Badge>
              {item.ncertSourceFile && (
                <Badge tone="neutral">{item.ncertSourceFile}</Badge>
              )}
            </div>

            <div className="topic-row-actions">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onEdit(item)}
                icon={<Pencil size={14} aria-hidden="true" />}
              >
                Edit
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onRequestDelete(item)}
                icon={<Trash2 size={14} aria-hidden="true" />}
              >
                Delete
              </Button>
            </div>
          </div>
        </article>
      ))}
    </div>
  )
}

export default TopicTable
