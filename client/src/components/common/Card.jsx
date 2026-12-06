import './common.css'

/**
 * Surface card container with optional interactive hover lift.
 */
export function Card({ interactive = false, className = '', children, ...props }) {
  const classes = [
    'ui-card',
    interactive ? 'ui-card-interactive' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={classes} {...props}>
      {children}
    </div>
  )
}

export function CardHeader({ className = '', children, ...props }) {
  return (
    <div className={['ui-card-header', className].filter(Boolean).join(' ')} {...props}>
      {children}
    </div>
  )
}

export function CardBody({ className = '', children, ...props }) {
  return (
    <div className={['ui-card-body', className].filter(Boolean).join(' ')} {...props}>
      {children}
    </div>
  )
}

export function CardFooter({ className = '', children, ...props }) {
  return (
    <div className={['ui-card-footer', className].filter(Boolean).join(' ')} {...props}>
      {children}
    </div>
  )
}
