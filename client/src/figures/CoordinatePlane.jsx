import { buildFigureAltText } from './schema.js'

const W = 220
const H = 175
const PAD = 24

export default function CoordinatePlane({ params }) {
  const { points = [], segments = [] } = params
  const alt = buildFigureAltText('coordinatePlane', params)

  const maxCoord = Math.max(
    4,
    ...points.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y))),
  )
  const bound = Math.min(10, Math.ceil(maxCoord + 1))

  const toSvgX = (x) => PAD + ((x + bound) / (2 * bound)) * (W - 2 * PAD)
  const toSvgY = (y) => H - PAD - ((y + bound) / (2 * bound)) * (H - 2 * PAD)

  const ox = toSvgX(0)
  const oy = toSvgY(0)

  const pointByLabel = new Map(points.map((p) => [p.label, p]))
  const ticks = []
  const step = bound > 6 ? 2 : 1
  for (let v = -bound; v <= bound; v += step) {
    if (v !== 0) ticks.push(v)
  }

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="exam-figure-svg"
      role="img"
      aria-label={alt}
    >
      <title>{alt}</title>
      <defs>
        <marker id="coord-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 7 4 L 0 7 z" fill="#111" />
        </marker>
      </defs>

      {/* Light monochrome grid */}
      {ticks.map((v) => (
        <g key={`grid-${v}`}>
          <line x1={toSvgX(v)} y1={PAD} x2={toSvgX(v)} y2={H - PAD} stroke="#dcdcdc" strokeWidth="0.7" />
          <line x1={PAD} y1={toSvgY(v)} x2={W - PAD} y2={toSvgY(v)} stroke="#dcdcdc" strokeWidth="0.7" />
        </g>
      ))}

      {/* Axes */}
      <line x1={PAD - 6} y1={oy} x2={W - PAD + 8} y2={oy} stroke="#111" strokeWidth="1.2" markerStart="url(#coord-arrow)" markerEnd="url(#coord-arrow)" />
      <line x1={ox} y1={H - PAD + 6} x2={ox} y2={PAD - 8} stroke="#111" strokeWidth="1.2" markerStart="url(#coord-arrow)" markerEnd="url(#coord-arrow)" />

      {/* Tick marks */}
      {ticks.map((v) => (
        <g key={`tick-${v}`}>
          <line x1={toSvgX(v)} y1={oy - 2.5} x2={toSvgX(v)} y2={oy + 2.5} stroke="#111" strokeWidth="1" />
          <line x1={ox - 2.5} y1={toSvgY(v)} x2={ox + 2.5} y2={toSvgY(v)} stroke="#111" strokeWidth="1" />
        </g>
      ))}

      {/* Axis letter labels */}
      <text x={W - PAD + 10} y={oy + 4} fontSize="10" fontStyle="italic">X</text>
      <text x={PAD - 16} y={oy + 4} fontSize="10" fontStyle="italic">X&apos;</text>
      <text x={ox + 4} y={PAD - 9} fontSize="10" fontStyle="italic">Y</text>
      <text x={ox + 4} y={H - PAD + 13} fontSize="10" fontStyle="italic">Y&apos;</text>
      <text x={ox - 9} y={oy + 11} fontSize="9">O</text>

      {/* Segments */}
      {segments.map(([fromLabel, toLabel], idx) => {
        const p1 = pointByLabel.get(fromLabel)
        const p2 = pointByLabel.get(toLabel)
        if (!p1 || !p2) return null
        return (
          <line
            key={idx}
            x1={toSvgX(p1.x)}
            y1={toSvgY(p1.y)}
            x2={toSvgX(p2.x)}
            y2={toSvgY(p2.y)}
            stroke="#111"
            strokeWidth="1.6"
          />
        )
      })}

      {/* Plotted points */}
      {points.map((pt) => {
        const sx = toSvgX(pt.x)
        const sy = toSvgY(pt.y)
        return (
          <g key={pt.label}>
            <circle cx={sx} cy={sy} r="2.8" fill="#111" />
            <text x={sx + 5} y={sy - 5} fontSize="10.5" fontWeight="700">
              {pt.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
