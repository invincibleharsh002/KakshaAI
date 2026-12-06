import Badge from './Badge.jsx'

const STATUS_PRESETS = {
  ok: { tone: 'success', label: 'All systems operational' },
  healthy: { tone: 'success', label: 'Healthy' },
  degraded: { tone: 'warning', label: 'Degraded' },
  loading: { tone: 'info', label: 'Checking' },
  error: { tone: 'danger', label: 'Connection issue' },
  offline: { tone: 'danger', label: 'Offline' },
  draft: { tone: 'warning', label: 'Draft — Review required' },
  approved: { tone: 'success', label: 'Approved' },
  pending: { tone: 'neutral', label: 'Not started' },
}

/**
 * Standardized status indicator pill mapping platform and review workflow states.
 */
function StatusPill({ status = 'pending', label, live = false, className = '' }) {
  const preset = STATUS_PRESETS[status] || STATUS_PRESETS.pending

  return (
    <Badge
      tone={preset.tone}
      dot
      className={className}
      aria-live={live ? 'polite' : undefined}
    >
      {label || preset.label}
    </Badge>
  )
}

export default StatusPill
