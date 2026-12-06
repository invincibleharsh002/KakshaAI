import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import './common.css'

const TONE_ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: AlertCircle,
}

/**
 * Inline contextual alert banner for errors, degraded states, and guidance notices.
 */
function AlertBanner({
  tone = 'info',
  title,
  message,
  action = null,
  className = '',
  children,
}) {
  const Icon = TONE_ICONS[tone] || Info
  const role = tone === 'danger' || tone === 'warning' ? 'alert' : 'status'

  return (
    <div className={['ui-alert', `ui-alert-${tone}`, className].filter(Boolean).join(' ')} role={role}>
      <Icon size={18} className="ui-alert-icon" aria-hidden="true" />
      <div className="ui-alert-content">
        {title && <p className="ui-alert-title">{title}</p>}
        {message && <p className="ui-alert-message">{message}</p>}
        {children}
      </div>
      {action && <div className="ui-alert-action">{action}</div>}
    </div>
  )
}

export default AlertBanner
