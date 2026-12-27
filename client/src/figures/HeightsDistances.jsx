import { buildFigureAltText } from './schema.js'

const W = 225
const H = 160

export default function HeightsDistances({ params }) {
  const {
    angle = 30,
    secondAngle,
    kind = 'elevation',
    structure = 'tower',
    labels = ['A', 'B', 'C', 'D'],
    knownSides = {},
  } = params
  const alt = buildFigureAltText('heightsDistances', params)

  const groundY = 132
  const topY = 26
  const structX = 186
  const pos1X = 34
  const pos2X = 114
  const hasTwoPositions = secondAngle != null

  const L0 = labels[0] || 'A' // Top of structure
  const L1 = labels[1] || 'B' // Foot of structure
  const L2 = labels[2] || 'C' // Far observer / object
  const L3 = labels[3] || 'D' // Near observer / object

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="exam-figure-svg"
      role="img"
      aria-label={alt}
    >
      <title>{alt}</title>

      {/* Ground line */}
      <line x1="20" y1={groundY} x2="206" y2={groundY} stroke="#111" strokeWidth="1.5" />

      {/* Vertical structure (tower / building / lampPost) */}
      {structure === 'building' ? (
        <rect x={structX} y={topY} width="16" height={groundY - topY} fill="none" stroke="#111" strokeWidth="1.6" />
      ) : structure === 'lampPost' ? (
        <>
          <line x1={structX} y1={topY} x2={structX} y2={groundY} stroke="#111" strokeWidth="2" />
          <line x1={structX - 8} y1={topY} x2={structX} y2={topY} stroke="#111" strokeWidth="1.6" />
          <circle cx={structX - 8} cy={topY + 2} r="2.2" fill="#111" />
        </>
      ) : (
        <line x1={structX} y1={topY} x2={structX} y2={groundY} stroke="#111" strokeWidth="2.1" />
      )}

      {/* Right angle mark at foot */}
      <rect x={structX - 10} y={groundY - 10} width="10" height="10" fill="none" stroke="#111" strokeWidth="1.1" />

      {/* Line(s) of sight */}
      <line x1={pos1X} y1={groundY} x2={structX} y2={topY} stroke="#111" strokeWidth="1.4" />
      {hasTwoPositions && (
        <line x1={pos2X} y1={groundY} x2={structX} y2={topY} stroke="#111" strokeWidth="1.4" strokeDasharray="4 2" />
      )}

      {/* Horizontal reference at top for depression */}
      {kind === 'depression' && (
        <>
          <line x1="40" y1={topY} x2={structX} y2={topY} stroke="#111" strokeWidth="1.1" strokeDasharray="4 3" />
          <path d={`M ${structX - 24} ${topY} A 24 24 0 0 0 ${structX - 20} ${topY + 14}`} fill="none" stroke="#111" strokeWidth="1.1" />
          <text x={structX - 42} y={topY + 11} fontSize="9.5">{angle}°</text>
        </>
      )}

      {/* Angle arc(s) at ground */}
      <path d={`M ${pos1X + 24} ${groundY} A 24 24 0 0 0 ${pos1X + 20} ${groundY - 13}`} fill="none" stroke="#111" strokeWidth="1.1" />
      <text x={pos1X + 28} y={groundY - 6} fontSize="9.5">{angle}°</text>

      {hasTwoPositions && (
        <>
          <path d={`M ${pos2X + 18} ${groundY} A 18 18 0 0 0 ${pos2X + 12} ${groundY - 14}`} fill="none" stroke="#111" strokeWidth="1.1" />
          <text x={pos2X + 21} y={groundY - 7} fontSize="9.5">{secondAngle}°</text>
        </>
      )}

      {/* Letter labels */}
      <text x={structX} y={topY - 7} textAnchor="middle" fontSize="11" fontWeight="700">{L0}</text>
      <text x={structX} y={groundY + 14} textAnchor="middle" fontSize="11" fontWeight="700">{L1}</text>
      <text x={pos1X} y={groundY + 14} textAnchor="middle" fontSize="11" fontWeight="700">{L2}</text>
      {hasTwoPositions && (
        <text x={pos2X} y={groundY + 14} textAnchor="middle" fontSize="11" fontWeight="700">{L3}</text>
      )}

      {/* Side labels */}
      {knownSides.height && (
        <text x={structX + (structure === 'building' ? 20 : 6)} y={(topY + groundY) / 2 + 3} fontSize="9.5">
          {knownSides.height}
        </text>
      )}
      {knownSides.step && hasTwoPositions && (
        <text x={(pos1X + pos2X) / 2} y={groundY + 22} textAnchor="middle" fontSize="9.5">
          {knownSides.step}
        </text>
      )}
      {knownSides.base && (
        <text x={hasTwoPositions ? (pos2X + structX) / 2 : (pos1X + structX) / 2} y={groundY + 22} textAnchor="middle" fontSize="9.5">
          {knownSides.base}
        </text>
      )}
      {knownSides.hypotenuse && (
        <text x={(pos1X + structX) / 2 - 8} y={(topY + groundY) / 2 - 6} textAnchor="end" fontSize="9.5">
          {knownSides.hypotenuse}
        </text>
      )}
    </svg>
  )
}
