import { useState } from 'react'
import { Activity, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react'
import {
  AlertBanner,
  Button,
  Card,
  CardBody,
  CardFooter,
  Skeleton,
  StatusPill,
} from '../components/common'
import { useWorkspace } from '../hooks/useWorkspace.js'
import { formatUptime } from '../services/healthService.js'
import '../styles/SystemStatus.css'

const HEADLINE_BY_STATE = {
  loading: 'Checking platform services',
  ok: 'API and MongoDB are healthy',
  degraded: 'API is online, but MongoDB is disconnected',
  error: 'We could not reach the backend server',
}

const DESCRIPTION_BY_STATE = {
  loading: 'Verifying Express API availability and Mongoose connection state.',
  ok: 'Express API and MongoDB Atlas / local database are connected and ready.',
  degraded:
    'The Express server responded, but Mongoose readyState is disconnected. Verify MONGO_URI in Server/.env.',
  error:
    'Check that the backend server is running on port 5000 and the Vite /api proxy is reachable.',
}

function SystemStatusPage() {
  const { health, refreshHealth } = useWorkspace()
  const [showDetails, setShowDetails] = useState(false)

  const checkedAt = health.checkedAt
    ? health.checkedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })
    : 'Waiting for initial check'

  const iconToneClass =
    health.state === 'degraded'
      ? 'tone-warning'
      : health.state === 'error'
        ? 'tone-danger'
        : ''

  return (
    <div className="status-page">
      <div className="status-page-header">
        <div>
          <p className="section-kicker">LIVE DIAGNOSTICS</p>
          <h1>System status</h1>
          <p>Real-time health check for the Express API, MongoDB connection, and upcoming AI services.</p>
        </div>
        <StatusPill status={health.state} live />
      </div>

      {health.state === 'degraded' && (
        <AlertBanner
          tone="warning"
          title="Database connection degraded"
          message={health.message}
        />
      )}

      {health.state === 'error' && (
        <AlertBanner
          tone="danger"
          title="Backend connection failed"
          message={`${health.message}. Start the backend with "npm run dev" from the KakshaAI root.`}
        />
      )}

      <Card>
        <CardBody>
          <div className="status-card-main">
            <div className={`status-icon-box ${iconToneClass}`} aria-hidden="true">
              <Activity size={22} />
            </div>
            <div className="status-copy">
              <h2>{HEADLINE_BY_STATE[health.state] || HEADLINE_BY_STATE.loading}</h2>
              <p>{DESCRIPTION_BY_STATE[health.state] || DESCRIPTION_BY_STATE.loading}</p>
            </div>
          </div>

          <div className="status-metrics-grid">
            <div className="status-metric">
              <span className="status-metric-label">DATABASE</span>
              <span className="status-metric-value">
                {health.state === 'loading' ? <Skeleton width="100px" height="18px" /> : health.db || 'Unavailable'}
              </span>
            </div>
            <div className="status-metric">
              <span className="status-metric-label">SERVER UPTIME</span>
              <span className="status-metric-value">
                {health.state === 'loading' ? <Skeleton width="76px" height="18px" /> : formatUptime(health.uptime)}
              </span>
            </div>
            <div className="status-metric">
              <span className="status-metric-label">LAST CHECKED</span>
              <span className="status-metric-value">{checkedAt}</span>
            </div>
          </div>

          {showDetails && (
            <div className="status-details-panel">
              <div className="status-details-row">
                <strong>Endpoint:</strong>
                <code>GET /api/health</code>
              </div>
              <div className="status-details-row">
                <strong>Service checks:</strong>
                <code>api: {health.checks?.api || (health.state === 'error' ? 'unreachable' : 'up')}</code>
                <code>database: {health.checks?.database || health.db || 'unknown'}</code>
              </div>
              {health.message && (
                <div className="status-details-row">
                  <strong>Diagnostic note:</strong>
                  <span>{health.message}</span>
                </div>
              )}
            </div>
          )}
        </CardBody>

        <CardFooter>
          <Button
            variant="primary"
            size="sm"
            loading={health.refreshing}
            onClick={() => void refreshHealth()}
            icon={<RefreshCw size={14} aria-hidden="true" />}
          >
            {health.refreshing ? 'Checking...' : 'Refresh status'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowDetails((prev) => !prev)}
            aria-expanded={showDetails}
            icon={showDetails ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          >
            {showDetails ? 'Hide connection details' : 'Connection details'}
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}

export default SystemStatusPage
