import { buildFigureAltText } from './schema.js'

const W = 220
const H = 170
const PAD = 24

function clipLineToBox(a, b, c, minX, maxX, minY, maxY) {
  const pts = []
  const eps = 1e-9
  if (Math.abs(b) > eps) {
    const yAtMinX = (c - a * minX) / b
    if (yAtMinX >= minY - eps && yAtMinX <= maxY + eps) pts.push({ x: minX, y: yAtMinX })
    const yAtMaxX = (c - a * maxX) / b
    if (yAtMaxX >= minY - eps && yAtMaxX <= maxY + eps) pts.push({ x: maxX, y: yAtMaxX })
  }
  if (Math.abs(a) > eps) {
    const xAtMinY = (c - b * minY) / a
    if (xAtMinY >= minX - eps && xAtMinY <= maxX + eps) pts.push({ x: xAtMinY, y: minY })
    const xAtMaxY = (c - b * maxY) / a
    if (xAtMaxY >= minX - eps && xAtMaxY <= maxX + eps) pts.push({ x: xAtMaxY, y: maxY })
  }
  // Deduplicate close corner intersections
  const unique = []
  for (const p of pts) {
    if (!unique.some((u) => Math.hypot(u.x - p.x, u.y - p.y) < 1e-4)) {
      unique.push(p)
    }
  }
  return unique.length >= 2 ? [unique[0], unique[1]] : null
}

export default function LinearPairGraph({ params }) {
  const { eq1, eq2, intersectionLabel = 'P' } = params
  const alt = buildFigureAltText('linearPairGraph', params)

  const det = eq1.a * eq2.b - eq2.a * eq1.b
  const hasIntersection = Math.abs(det) > 1e-9
  const ix = hasIntersection ? (eq1.c * eq2.b - eq2.c * eq1.b) / det : 0
  const iy = hasIntersection ? (eq1.a * eq2.c - eq2.a * eq1.c) / det : 0

  const span = Math.max(5, Math.ceil(Math.max(Math.abs(ix), Math.abs(iy)) + 2.5))
  const minX = -span
  const maxX = span
  const minY = -span
  const maxY = span

  const toSvgX = (x) => PAD + ((x - minX) / (maxX - minX)) * (W - 2 * PAD)
  const toSvgY = (y) => H - PAD - ((y - minY) / (maxY - minY)) * (H - 2 * PAD)

  const seg1 = clipLineToBox(eq1.a, eq1.b, eq1.c, minX, maxX, minY, maxY)
  const seg2 = clipLineToBox(eq2.a, eq2.b, eq2.c, minX, maxX, minY, maxY)

  const ox = toSvgX(0)
  const oy = toSvgY(0)

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="exam-figure-svg"
      role="img"
      aria-label={alt}
    >
      <title>{alt}</title>
      <defs>
        <marker id="lin-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 7 4 L 0 7 z" fill="#111" />
        </marker>
      </defs>

      {/* Axes */}
      <line x1={PAD - 6} y1={oy} x2={W - PAD + 8} y2={oy} stroke="#111" strokeWidth="1.2" markerStart="url(#lin-arrow)" markerEnd="url(#lin-arrow)" />
      <line x1={ox} y1={H - PAD + 6} x2={ox} y2={PAD - 8} stroke="#111" strokeWidth="1.2" markerStart="url(#lin-arrow)" markerEnd="url(#lin-arrow)" />

      <text x={W - PAD + 10} y={oy + 4} fontSize="10" fontStyle="italic">X</text>
      <text x={PAD - 16} y={oy + 4} fontSize="10" fontStyle="italic">X&apos;</text>
      <text x={ox + 4} y={PAD - 9} fontSize="10" fontStyle="italic">Y</text>
      <text x={ox + 4} y={H - PAD + 13} fontSize="10" fontStyle="italic">Y&apos;</text>
      <text x={ox - 10} y={oy + 11} fontSize="9.5">O</text>

      {/* Line 1 */}
      {seg1 && (
        <>
          <line
            x1={toSvgX(seg1[0].x)}
            y1={toSvgY(seg1[0].y)}
            x2={toSvgX(seg1[1].x)}
            y2={toSvgY(seg1[1].y)}
            stroke="#111"
            strokeWidth="1.7"
          />
          <text x={toSvgX(seg1[1].x) - 10} y={toSvgY(seg1[1].y) - 4} fontSize="9.5" fontStyle="italic">l₁</text>
        </>
      )}

      {/* Line 2 */}
      {seg2 && (
        <>
          <line
            x1={toSvgX(seg2[0].x)}
            y1={toSvgY(seg2[0].y)}
            x2={toSvgX(seg2[1].x)}
            y2={toSvgY(seg2[1].y)}
            stroke="#111"
            strokeWidth="1.5"
            strokeDasharray="5 3"
          />
          <text x={toSvgX(seg2[1].x) - 10} y={toSvgY(seg2[1].y) + 11} fontSize="9.5" fontStyle="italic">l₂</text>
        </>
      )}

      {/* Intersection point */}
      {hasIntersection && (
        <>
          <line x1={toSvgX(ix)} y1={toSvgY(iy)} x2={toSvgX(ix)} y2={oy} stroke="#555" strokeWidth="0.9" strokeDasharray="2 2" />
          <line x1={toSvgX(ix)} y1={toSvgY(iy)} x2={ox} y2={toSvgY(iy)} stroke="#555" strokeWidth="0.9" strokeDasharray="2 2" />
          <circle cx={toSvgX(ix)} cy={toSvgY(iy)} r="3" fill="#111" />
          <text x={toSvgX(ix) + 6} y={toSvgY(iy) - 5} fontSize="10.5" fontWeight="700">{intersectionLabel}</text>
        </>
      )}
    </svg>
  )
}
