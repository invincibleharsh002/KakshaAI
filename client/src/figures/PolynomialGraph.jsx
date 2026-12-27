import { buildFigureAltText } from './schema.js'

const W = 220
const H = 160
const PAD = 22

export default function PolynomialGraph({ params }) {
  const { roots = [], leadingSign = 1, touchRoots = [] } = params
  const alt = buildFigureAltText('polynomialGraph', params)

  const allX = [...roots, ...touchRoots]
  const minR = allX.length ? Math.min(...allX) : -2
  const maxR = allX.length ? Math.max(...allX) : 2
  const xMin = Math.min(-3, Math.floor(minR - 1.5))
  const xMax = Math.max(3, Math.ceil(maxR + 1.5))

  const evalPoly = (x) => {
    let val = leadingSign
    for (const r of roots) val *= x - r
    for (const tr of touchRoots) val *= (x - tr) * (x - tr)
    return val
  }

  const samples = []
  const steps = 120
  let maxAbsY = 1
  for (let i = 0; i <= steps; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / steps
    const y = evalPoly(x)
    samples.push({ x, y })
    // Limit normalization window to central 80% so asymptote tails don't flatten roots
    if (i >= 12 && i <= steps - 12 && Number.isFinite(y)) {
      maxAbsY = Math.max(maxAbsY, Math.abs(y))
    }
  }
  const yScale = maxAbsY * 1.15

  const toSvgX = (x) => PAD + ((x - xMin) / (xMax - xMin)) * (W - 2 * PAD)
  const toSvgY = (y) => {
    const clamped = Math.max(-yScale, Math.min(yScale, y))
    return H / 2 - (clamped / yScale) * (H / 2 - PAD)
  }

  const originX = toSvgX(0)
  const originY = H / 2

  const pathD = samples
    .map((pt, idx) => {
      const sx = toSvgX(pt.x).toFixed(1)
      const sy = toSvgY(pt.y).toFixed(1)
      return `${idx === 0 ? 'M' : 'L'} ${sx} ${sy}`
    })
    .join(' ')

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="exam-figure-svg"
      role="img"
      aria-label={alt}
    >
      <title>{alt}</title>
      <defs>
        <marker id="poly-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 7 4 L 0 7 z" fill="#111" />
        </marker>
      </defs>

      {/* X and Y axes */}
      <line x1={PAD - 6} y1={originY} x2={W - PAD + 8} y2={originY} stroke="#111" strokeWidth="1.2" markerStart="url(#poly-arrow)" markerEnd="url(#poly-arrow)" />
      <line x1={originX} y1={H - PAD + 6} x2={originX} y2={PAD - 8} stroke="#111" strokeWidth="1.2" markerStart="url(#poly-arrow)" markerEnd="url(#poly-arrow)" />

      {/* Axis labels */}
      <text x={W - PAD + 11} y={originY + 4} fontSize="10" fontStyle="italic">X</text>
      <text x={PAD - 16} y={originY + 4} fontSize="10" fontStyle="italic">X&apos;</text>
      <text x={originX + 4} y={PAD - 9} fontSize="10" fontStyle="italic">Y</text>
      <text x={originX + 4} y={H - PAD + 13} fontSize="10" fontStyle="italic">Y&apos;</text>
      <text x={originX - 10} y={originY + 11} fontSize="9.5">O</text>

      {/* Polynomial curve */}
      <path d={pathD} fill="none" stroke="#111" strokeWidth="1.8" />

      {/* Mark x-intercepts */}
      {[...roots, ...touchRoots].map((r, idx) => (
        <circle key={idx} cx={toSvgX(r)} cy={originY} r="2.4" fill="#111" />
      ))}
    </svg>
  )
}
