import './common.css'

/**
 * Reusable empty or upcoming-module state block with clear call to action.
 */
function EmptyState({
  icon = null,
  title,
  description,
  actions = null,
  className = '',
}) {
  return (
    <div className={['ui-empty', className].filter(Boolean).join(' ')}>
      {icon && (
        <div className="ui-empty-icon" aria-hidden="true">
          {icon}
        </div>
      )}
      <h2 className="ui-empty-title">{title}</h2>
      {description && <p className="ui-empty-description">{description}</p>}
      {actions && <div className="ui-empty-actions">{actions}</div>}
    </div>
  )
}

export default EmptyState
