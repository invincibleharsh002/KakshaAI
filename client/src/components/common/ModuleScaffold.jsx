import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useWorkspace } from '../../hooks/useWorkspace.js'
import Badge from './Badge.jsx'
import Button from './Button.jsx'
import { Card } from './Card.jsx'
import EmptyState from './EmptyState.jsx'
import './ModuleScaffold.css'

/**
 * Shared layout scaffold for upcoming workflow modules prior to full backend integration.
 */
function ModuleScaffold({
  kicker,
  title,
  description,
  moduleBadge,
  icon,
  emptyTitle,
  emptyDescription,
  capabilities = [],
  prevRoute = null,
  nextRoute = null,
}) {
  const { activeSubject, activeChapter } = useWorkspace()

  return (
    <div className="module-scaffold">
      <div className="module-header">
        <div>
          <p className="section-kicker">{kicker}</p>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <Badge tone="info">{moduleBadge}</Badge>
      </div>

      <div className="module-scope-bar">
        <div className="module-scope-text">
          <span>Active Chapter:</span>
          <strong>
            {activeSubject.board} {activeSubject.classLevel} {activeSubject.subject} — Ch.{' '}
            {activeChapter.number}: {activeChapter.title}
          </strong>
        </div>
        {activeChapter.sourceFile ? (
          <Badge tone="sage">PDF ready: {activeChapter.sourceFile}</Badge>
        ) : (
          <Badge tone="neutral">No local PDF indexed</Badge>
        )}
      </div>

      <EmptyState
        icon={icon}
        title={emptyTitle}
        description={emptyDescription}
        actions={
          <>
            <Button as={Link} to="/" variant="secondary">
              Back to Overview
            </Button>
            {nextRoute && (
              <Button as={Link} to={nextRoute.to}>
                {nextRoute.label}
              </Button>
            )}
          </>
        }
      />

      {capabilities.length > 0 && (
        <div className="module-capabilities">
          {capabilities.map((item) => (
            <Card key={item.title} className="capability-card">
              <h3>{item.title}</h3>
              <p>{item.detail}</p>
            </Card>
          ))}
        </div>
      )}

      <div className="module-step-nav">
        <div>
          {prevRoute && (
            <Button
              as={Link}
              to={prevRoute.to}
              variant="ghost"
              size="sm"
              icon={<ArrowLeft size={14} aria-hidden="true" />}
            >
              {prevRoute.label}
            </Button>
          )}
        </div>
        <div>
          {nextRoute && (
            <Button
              as={Link}
              to={nextRoute.to}
              variant="ghost"
              size="sm"
              icon={<ArrowRight size={14} aria-hidden="true" />}
            >
              {nextRoute.label}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

export default ModuleScaffold
