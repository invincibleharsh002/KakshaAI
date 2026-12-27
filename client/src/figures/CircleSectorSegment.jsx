import { buildFigureAltText } from './schema.js'

const W = 210
const H = 160

export default function CircleSectorSegment({ params }) {
  const {
    angle = 60,
    shade = 'sector',
    labels = { center: 'O', p1: 'A', p2: 'B' },
  } = params
  const alt = buildFigureAltText('circleSectorSegment', params)

  const cx = 105
  const cy = 82
  const r = 56
  const rad = (angle * Math.PI) / 180

  // Place A on positive x-axis and B counter-clockwise by `angle`
  const ax = cx + r
  const ay = cy
  const bx = cx + r * Math.cos(rad)
  const by = cy - r * Math.sin(rad)

  const largeArcMinor = angle > 180 ? 1 : 0
  const largeArcMajor = angle > 180 ? 0 : 1

  const minorSectorD = `M ${cx} ${cy} L ${ax} ${ay} A ${r} ${r} 0 ${largeArcMinor} 0 ${bx} ${by} Z`
  const majorSectorD = `M ${cx} ${cy} L ${ax} ${ay} A ${r} ${r} 0 ${largeArcMajor} 1 ${bx} ${by} Z`
  const minorSegmentD = `M ${ax} ${ay} A ${r} ${r} 0 ${largeArcMinor} 0 ${bx} ${by} Z`

  const arcR = 16
  const arcBx = cx + arcR * Math.cos(rad)
  const arcBy = cy - arcR * Math.sin(rad)
  const midRad = rad / 2

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="exam-figure-svg"
      role="img"
      aria-label={alt}
    >
      <title>{alt}</title>
      <defs>
        <pattern id="exam-hatch" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#444" strokeWidth="1" />
        </pattern>
      </defs>

      {/* Base circle */}
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#111" strokeWidth="1.6" />

      {/* Monochrome exam-style shading */}
      {shade === 'sector' && <path d={minorSectorD} fill="url(#exam-hatch)" stroke="#111" strokeWidth="1.4" />}
      {shade === 'major' && <path d={majorSectorD} fill="url(#exam-hatch)" stroke="#111" strokeWidth="1.4" />}
      {shade === 'segment' && (
        <>
          <path d={minorSegmentD} fill="url(#exam-hatch)" stroke="#111" strokeWidth="1.4" />
          <line x1={cx} y1={cy} x2={ax} y2={ay} stroke="#111" strokeWidth="1.3" />
          <line x1={cx} y1={cy} x2={bx} y2={by} stroke="#111" strokeWidth="1.3" />
        </>
      )}

      {/* Central angle arc */}
      <path
        d={`M ${cx + arcR} ${cy} A ${arcR} ${arcR} 0 ${largeArcMinor} 0 ${arcBx} ${arcBy}`}
        fill="none"
        stroke="#111"
        strokeWidth="1.1"
      />
      <text
        x={cx + 26 * Math.cos(midRad)}
        y={cy - 26 * Math.sin(midRad) + 3}
        textAnchor="middle"
        fontSize="9.5"
      >
        {angle}°
      </text>

      <circle cx={cx} cy={cy} r="2.2" fill="#111" />
      <text x={cx - 8} y={cy + 12} textAnchor="end" fontSize="11" fontWeight="700">{labels.center}</text>
      <text x={ax + 8} y={ay + 4} textAnchor="start" fontSize="11" fontWeight="700">{labels.p1}</text>
      <text x={bx + 8 * Math.cos(rad)} y={by - 8 * Math.sin(rad)} textAnchor="middle" fontSize="11" fontWeight="700">{labels.p2}</text>
    </svg>
  )
}
