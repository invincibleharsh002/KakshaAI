import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Database,
  FilePenLine,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  StatusPill,
} from '../components/common'
import { useWorkspace } from '../hooks/useWorkspace.js'
import { formatUptime } from '../services/healthService.js'
import '../styles/Home.css'

const PIPELINE_STAGES = [
  {
    step: 1,
    title: 'Curriculum Scope',
    description:
      'Review chapter topics, learning outcomes, weightage, and grounded NCERT chunks.',
    to: '/curriculum',
    cta: 'Open curriculum',
    getBadge: (activeChapter) =>
      activeChapter.sourceFile
        ? { tone: 'sage', label: 'NCERT PDF available' }
        : { tone: 'neutral', label: 'Awaiting corpus' },
  },
  {
    step: 2,
    title: 'Period Planner',
    description:
      'Turn chapter weightage and weekly period counts into an editable teaching timeline.',
    to: '/planner',
    cta: 'Open planner',
    getBadge: () => ({ tone: 'info', label: 'Module 3' }),
  },
  {
    step: 3,
    title: 'Assessment Studio',
    description:
      'Draft competency-tagged MCQs, short-answer, and case items with automated validation.',
    to: '/assessments',
    cta: 'Open assessments',
    getBadge: () => ({ tone: 'info', label: 'Module 4' }),
  },
  {
    step: 4,
    title: 'Pre-Board Sample Papers',
    description:
      'Generate full 80-mark CBSE pre-board sample papers grounded in previous-year board papers on the server.',
    to: '/board-sample-papers',
    cta: 'Create pre-board paper',
    getBadge: () => ({ tone: 'sage', label: 'PYQ Archive Ready' }),
  },
  {
    step: 5,
    title: 'Response Diagnostics',
    description:
      'Upload test response CSVs to inspect item difficulty, discrimination, and distractors.',
    to: '/diagnostics',
    cta: 'Open diagnostics',
    getBadge: () => ({ tone: 'info', label: 'Module 5' }),
  },
  {
    step: 6,
    title: 'Remedial Plan',
    description:
      'Generate ranked follow-up lecture plans targeting high-error, high-weightage concepts.',
    to: '/remediation',
    cta: 'Open remediation',
    getBadge: () => ({ tone: 'info', label: 'Module 6' }),
  },
]

function Home() {
  const { activeSubject, activeChapter, health, refreshHealth } = useWorkspace()

  const isDegraded = health.state === 'degraded'
  const isOffline = health.state === 'error'

  return (
    <div className="overview-stack">
      <section className="welcome-panel" aria-labelledby="welcome-title">
        <div className="welcome-text">
          <p className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            NEP 2020 &amp; NCF-SE 2023 WORKSPACE
          </p>
          <h1 id="welcome-title">
            Make room for
            <br />
            <span>better learning.</span>
          </h1>
          <p className="welcome-copy">
            KakshaAI connects NCERT chapter planning, competency-based assessments,
            post-test item diagnostics, and targeted remediation in one teacher-reviewed workflow.
          </p>

          <div className="welcome-actions">
            <Button
              as={Link}
              to="/board-sample-papers"
              icon={<FilePenLine size={16} aria-hidden="true" />}
            >
              Create Pre-Board Paper
            </Button>
            <Button
              as={Link}
              to="/curriculum"
              variant="secondary"
              icon={<BookOpen size={16} aria-hidden="true" />}
            >
              Open Curriculum
            </Button>
            <Button
              as={Link}
              to="/system"
              variant="ghost"
              icon={<Database size={16} aria-hidden="true" />}
            >
              System Status
            </Button>
          </div>

          <div className="welcome-scope-note">
            <Sparkles size={14} aria-hidden="true" />
            <span>
              Active focus: <strong>{activeSubject.classLevel} {activeSubject.subject}</strong> · Ch.{' '}
              {activeChapter.number} ({activeChapter.title})
            </span>
          </div>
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
        </div>
      </section>

      {(isDegraded || isOffline) && (
        <AlertBanner
          tone={isDegraded ? 'warning' : 'danger'}
          title={
            isDegraded
              ? 'Database disconnected (Degraded mode)'
              : 'Backend server unreachable'
          }
          message={health.message}
          action={
            <Button
              variant="secondary"
              size="sm"
              loading={health.refreshing}
              onClick={() => void refreshHealth()}
            >
              Retry check
            </Button>
          }
        />
      )}

      <section aria-labelledby="pipeline-title">
        <div className="section-heading">
          <div>
            <p className="section-kicker">INSTRUCTIONAL LOOP</p>
            <h2 id="pipeline-title">Chapter workflow pipeline</h2>
            <p className="section-copy">
              Move smoothly from syllabus scope to post-test remediation without losing alignment.
            </p>
          </div>
          <Badge tone="sage">{activeSubject.board} · {activeSubject.classLevel}</Badge>
        </div>

        <div className="pipeline-grid">
          {PIPELINE_STAGES.map((stage) => {
            const badge = stage.getBadge(activeChapter)
            return (
              <Card key={stage.step} interactive className="pipeline-card">
                <div className="pipeline-card-top">
                  <span className="pipeline-step-num" aria-hidden="true">
                    0{stage.step}
                  </span>
                  <Badge tone={badge.tone}>{badge.label}</Badge>
                </div>
                <h3>{stage.title}</h3>
                <p>{stage.description}</p>
                <Link className="pipeline-card-link" to={stage.to}>
                  <span>{stage.cta}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </Card>
            )
          })}
        </div>
      </section>

      <section className="overview-bottom-grid" aria-label="Workspace readiness and safeguards">
        <Card>
          <CardHeader>
            <div>
              <p className="section-kicker">PLATFORM TELEMETRY</p>
              <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.25rem', color: 'var(--ink-primary)' }}>
                Backend &amp; database readiness
              </h2>
            </div>
            <StatusPill status={health.state} live />
          </CardHeader>

          <CardBody className="readiness-summary">
            <div className="readiness-metrics-row">
              <div className="metric-item">
                <span className="metric-label">API SERVER</span>
                <span className="metric-value">
                  {health.state === 'loading'
                    ? 'Checking...'
                    : health.state === 'error'
                      ? 'Offline'
                      : 'Online'}
                </span>
              </div>
              <div className="metric-item">
                <span className="metric-label">MONGODB</span>
                <span className="metric-value">{health.db || 'Checking...'}</span>
              </div>
              <div className="metric-item">
                <span className="metric-label">UPTIME</span>
                <span className="metric-value">{formatUptime(health.uptime)}</span>
              </div>
            </div>
          </CardBody>

          <CardFooter>
            <Button
              variant="ghost"
              size="sm"
              loading={health.refreshing}
              onClick={() => void refreshHealth()}
            >
              Refresh check
            </Button>
            <Link className="pipeline-card-link" to="/system">
              <span>Full diagnostics</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <p className="section-kicker">DESIGN SAFEGUARDS</p>
              <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.25rem', color: 'var(--ink-primary)' }}>
                Teacher-in-the-loop guarantees
              </h2>
            </div>
            <ShieldCheck size={20} style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
          </CardHeader>

          <CardBody>
            <ul className="principles-list">
              <li>
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>AI outputs remain reviewable drafts until explicitly approved by the teacher.</span>
              </li>
              <li>
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Assessments undergo answer, duplicate, and schema checks before approval.</span>
              </li>
              <li>
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Generated plans and questions trace back to grounded NCERT chapter chunks.</span>
              </li>
            </ul>
          </CardBody>
        </Card>
      </section>
    </div>
  )
}

export default Home
