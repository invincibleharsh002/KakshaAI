import { useEffect, useState } from 'react'
import axios from 'axios'
import '../styles/Home.css'

function Home() {
  const [backend, setBackend] = useState({ state: 'loading', db: null })

  useEffect(() => {
    const controller = new AbortController()

    axios
      .get('/api/health', { signal: controller.signal })
      .then(({ data }) => setBackend({ state: data.status, db: data.db }))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setBackend({
            state: 'error',
            message: error.response?.data?.message || 'Backend is unavailable',
          })
        }
      })

    return () => controller.abort()
  }, [])

  const statusLabel =
    backend.state === 'loading'
      ? 'Loading'
      : backend.state === 'ok'
        ? 'Connected'
        : 'Unavailable'

  return (
    <main className="home">
      <header className="site-header">
        <a className="brand" href="/" aria-label="KakshaAI home">
          KakshaAI
        </a>
        <span className="project-label">Teacher workspace</span>
      </header>

      <section className="welcome" aria-labelledby="welcome-title">
        <p className="eyebrow">Assessment intelligence for educators</p>
        <h1 id="welcome-title">Welcome to KakshaAI</h1>
        <p className="welcome-copy">
          A calm starting point for competency-based assessment and classroom
          insights.
        </p>
      </section>

      <section className="status-card" aria-live="polite">
        <div className="status-heading">
          <div>
            <p className="card-eyebrow">System check</p>
            <h2>Backend status</h2>
          </div>
          <span className={`status-pill status-${backend.state}`}>
            <span className="status-dot" />
            {statusLabel}
          </span>
        </div>

        <p className="status-description">
          {backend.state === 'loading' && 'Checking the API connection…'}
          {backend.state === 'ok' &&
            `API is responding. Database: ${backend.db}.`}
          {backend.state === 'error' &&
            `${backend.message}. Start the server and check its configuration.`}
        </p>
      </section>
    </main>
  )
}

export default Home
