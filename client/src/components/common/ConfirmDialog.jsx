import { useEffect } from 'react'
import Button from './Button.jsx'
import './common.css'

/**
 * Accessible confirmation modal dialog for irreversible or approval actions.
 */
function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmVariant = 'primary',
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onCancel()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onCancel])

  if (!open) return null

  return (
    <div
      className="ui-backdrop ui-backdrop-center"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <div className="ui-dialog" role="alertdialog" aria-modal="true" aria-label={title}>
        <div className="ui-dialog-header">
          <h2 className="ui-dialog-title">{title}</h2>
        </div>
        <div className="ui-dialog-body">{description}</div>
        <div className="ui-dialog-footer">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={confirmVariant} size="sm" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

export default ConfirmDialog
