import { useEffect } from 'react'
import { X } from 'lucide-react'
import Button from './Button.jsx'
import './common.css'

/**
 * Accessible slide-over drawer supporting Escape key and backdrop dismissal.
 */
function SlideOverDrawer({
  open,
  onClose,
  title,
  side = 'right',
  children,
  className = '',
}) {
  useEffect(() => {
    if (!open) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className={`ui-backdrop ui-backdrop-${side}`}
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className={['ui-drawer', className].filter(Boolean).join(' ')}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="ui-drawer-header">
          <h2 className="ui-drawer-title">{title}</h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label={`Close ${title}`}
            icon={<X size={16} aria-hidden="true" />}
          >
            Close
          </Button>
        </div>
        <div className="ui-drawer-body">{children}</div>
      </div>
    </div>
  )
}

export default SlideOverDrawer
