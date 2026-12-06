import './common.css'

/**
 * Compact semantic pill badge with optional status dot.
 */
function Badge({
  tone = 'neutral',
  dot = false,
  className = '',
  children,
  ...props
}) {
  const classes = ['ui-badge', `ui-badge-${tone}`, className]
    .filter(Boolean)
    .join(' ')

  return (
    <span className={classes} {...props}>
      {dot && <span className="ui-badge-dot" aria-hidden="true" />}
      {children}
    </span>
  )
}

export default Badge
