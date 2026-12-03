import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import '../styles/Home.css'

function formatUptime(seconds) {
  const totalMinutes = Math.floor(seconds / 60)
  const days = Math.floor(totalMinutes / 1440)
  const hours = Math.floor((totalMinutes % 1440) / 60)
  const minutes = totalMinutes % 60

  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

async function fetchBackendHealth(signal) {
  const { data } = await axios.get('/api/health', { signal, timeout: 5000 })

  return {
    state: data.status === 'ok' ? 'ok' : 'error',
    db: data.db,
    uptime: data.uptime,
    checkedAt: new Date(),
    message: data.status === 'ok' ? null : 'The API returned an unhealthy status.',
  }
}

function getErrorState(error) {
  return {
    state: 'error',
    db: null,
    uptime: null,
    checkedAt: new Date(),
    message: error.response?.data?.message || 'Backend is unavailable',
  }
}

function Home() {
  const requestController = useRef(null)
  const [backend, setBackend] = useState({
    state: 'loading',
    db: null,
    uptime: null,
    checkedAt: null,
    message: null,
    refreshing: true,
  })
  const [showDetails, setShowDetails] = useState(false)

  const refreshHealth = useCallback(async () => {
    requestController.current?.abort()
    const controller = new AbortController()
    requestController.current = controller
    setBackend((current) => ({ ...current, refreshing: true }))

    try {
      const health = await fetchBackendHealth(controller.signal)
      setBackend({ ...health, refreshing: false })
    } catch (error) {
      if (!controller.signal.aborted) {
        setBackend({ ...getErrorState(error), refreshing: false })
      }
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    requestController.current = controller

    fetchBackendHealth(controller.signal)
      .then((health) => setBackend({ ...health, refreshing: false }))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setBackend({ ...getErrorState(error), refreshing: false })
        }
      })

    return () => requestController.current?.abort()
  }, [])

  const isConnected = backend.state === 'ok'
  const statusLabel =
    backend.state === 'loading'
      ? 'Checking'
      : isConnected
        ? 'All systems operational'
        : 'Connection issue'

  const checkedAt = backend.checkedAt
    ? backend.checkedAt.toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      })
    : 'Waiting for first check'

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#overview" aria-label="KakshaAI overview">
          <span className="brand-mark" aria-hidden="true">K</span>
          <span className="brand-copy">
            <strong>KakshaAI</strong>
            <span>TEACHER STUDIO</span>
          </span>
        </a>

        <p className="sidebar-label">WORKSPACE</p>
        <a className="sidebar-link active" href="#overview" aria-current="page">
          <span className="nav-indicator" aria-hidden="true" />
          Overview
        </a>
        <a className="sidebar-link" href="#system-status">
          <span className="nav-indicator nav-indicator-muted" aria-hidden="true" />
          System status
        </a>

        <div className="sidebar-note">
          <span className="note-icon" aria-hidden="true">K</span>
          <p className="sidebar-note-title">A thoughtful space to teach</p>
          <p className="sidebar-note-copy">
            Your assessment workspace is taking shape.
          </p>
        </div>

        <div className="sidebar-footer">
          <span className="footer-dot" />
          <span>Prototype workspace</span>
        </div>
      </aside>

      <main className="main-content" id="overview">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>Overview</strong>
          </div>
          <div className="topbar-badge">
            <span className="topbar-badge-dot" />
            Foundations are live
          </div>
        </header>

        <div className="page-content">
          <section className="welcome-panel" aria-labelledby="welcome-title">
            <div className="welcome-text">
              <p className="eyebrow">
                <span className="eyebrow-line" />
                YOUR TEACHER WORKSPACE
              </p>
              <h1 id="welcome-title">
                Make room for
                <br />
                <span>better learning.</span>
              </h1>
              <p className="welcome-copy">
                KakshaAI helps bring assessment and classroom insight together,
                so you can focus on what each learner needs next.
              </p>
              <a className="primary-link" href="#system-status">
                Explore your workspace
                <span aria-hidden="true">&rarr;</span>
              </a>
            </div>

            <div className="welcome-art" aria-hidden="true">
              <div className="art-orbit orbit-outer" />
              <div className="art-orbit orbit-inner" />
              <div className="art-sun" />
              <div className="art-card art-card-back">
                <span className="art-card-label">GROW</span>
                <span className="art-card-line" />
                <span className="art-card-line short" />
              </div>
              <div className="art-card art-card-front">
                <span className="art-card-label">LEARN</span>
                <span className="art-card-block">
                  <span />
                  <span />
                  <span />
                </span>
                <span className="art-card-line" />
                <span className="art-card-line short" />
              </div>
              <span className="art-spark spark-one" />
              <span className="art-spark spark-two" />
              <span className="art-spark spark-three" />
            </div>
          </section>

          <section
            className="system-section"
            id="system-status"
            aria-labelledby="system-title"
          >
            <div className="section-heading">
              <div>
                <p className="section-kicker">LIVE CHECK</p>
                <h2 id="system-title">Your workspace at a glance</h2>
                <p className="section-copy">
                  A quick look at the services powering KakshaAI.
                </p>
              </div>
              <span className={`health-pill health-${backend.state}`} aria-live="polite">
                <span className="health-pulse" />
                {statusLabel}
              </span>
            </div>

            <div className="health-card">
              <div className="health-card-main">
                <div className="health-icon" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <div className="health-copy">
                  <p className="health-label">Platform connection</p>
                  <h3>
                    {backend.state === 'loading'
                      ? 'Checking your connection'
                      : isConnected
                        ? 'Everything is connected'
                        : 'We could not reach the backend'}
                  </h3>
                  <p className="health-message">
                    {backend.state === 'loading' &&
                      'This usually takes just a moment.'}
                    {isConnected &&
                      `API is online and the database is ${backend.db}.`}
                    {backend.state === 'error' &&
                      `${backend.message}. Check that the server is running and configured.`}
                  </p>
                </div>
              </div>

              <div className="health-divider" />

              <div className="health-metrics">
                <div className="health-metric">
                  <span className="metric-label">DATABASE</span>
                  <span className={`metric-value ${isConnected ? 'value-online' : ''}`}>
                    {backend.state === 'loading'
                      ? 'Checking'
                      : backend.db || 'Unavailable'}
                  </span>
                </div>
                <div className="health-metric">
                  <span className="metric-label">SERVER UPTIME</span>
                  <span className="metric-value">
                    {backend.uptime === null ? '--' : formatUptime(backend.uptime)}
                  </span>
                </div>
                <div className="health-metric">
                  <span className="metric-label">LAST CHECKED</span>
                  <span className="metric-value">{checkedAt}</span>
                </div>
              </div>

              <div className="health-actions">
                <button
                  className="refresh-button"
                  type="button"
                  onClick={() => void refreshHealth()}
                  disabled={backend.refreshing}
                >
                  <span className={backend.refreshing ? 'refresh-icon spinning' : 'refresh-icon'}>
                    &#8635;
                  </span>
                  {backend.refreshing ? 'Checking...' : 'Refresh status'}
                </button>
                <button
                  className="details-button"
                  type="button"
                  onClick={() => setShowDetails((visible) => !visible)}
                  aria-expanded={showDetails}
                >
                  {showDetails ? 'Hide details' : 'Connection details'}
                  <span className={showDetails ? 'chevron chevron-open' : 'chevron'} />
                </button>
              </div>

              {showDetails && (
                <div className="connection-details">
                  <span>HEALTH ENDPOINT</span>
                  <code>GET /api/health</code>
                  {backend.state === 'error' && (
                    <p>{backend.message}. Check your local server configuration.</p>
                  )}
                </div>
              )}
            </div>
          </section>

          <footer className="page-footer">
            <span className="footer-spark" aria-hidden="true">K</span>
            <p>
              KakshaAI is at its foundation stage. Curriculum and assessment
              tools will grow into this space next.
            </p>
          </footer>
        </div>
      </main>
    </div>
  )
}

export default Home
