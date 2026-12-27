import { buildFigureAltText } from './schema.js'

const W = 225
const H = 155

export default function CircleTangents({ params }) {
  const {
    angleAOB,
    labels = { center: 'O', external: 'P', tangent1: 'A', tangent2: 'B' },
    showCentre = true,
    showChord = false,
  } = params
  const alt = buildFigureAltText('circleTangents', params)

  const cx = 74
  const cy = 78
  const r = 46
  const halfAngleRad = (((angleAOB ?? 116) / 2) * Math.PI) / 180
  const clampedHalf = Math.min(Math.max(halfAngleRad, 0.35), 1.32)

  // Distance from centre to external point P = r / cos(halfAngle)
  const distOP = Math.min(r / Math.cos(clampedHalf), 132)
  const px = cx + distOP
  const py = cy

  const ax = cx + r * Math.cos(clampedHalf)
  const ay = cy - r * Math.sin(clampedHalf)
  const bx = cx + r * Math.cos(clampedHalf)
  const by = cy + r * Math.sin(clampedHalf)

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="exam-figure-svg"
      role="img"
      aria-label={alt}
    >
      <title>{alt}</title>

      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#111" strokeWidth="1.7" />

      {/* External tangents PA and PB */}
      <line x1={px} y1={py} x2={ax} y2={ay} stroke="#111" strokeWidth="1.6" />
      <line x1={px} y1={py} x2={bx} y2={by} stroke="#111" strokeWidth="1.6" />

      {/* Centre & radii */}
      {showCentre && (
        <>
          <circle cx={cx} cy={cy} r="2.2" fill="#111" />
          <line x1={cx} y1={cy} x2={ax} y2={ay} stroke="#111" strokeWidth="1.2" />
          <line x1={cx} y1={cy} x2={bx} y2={by} stroke="#111" strokeWidth="1.2" />
          <line x1={cx} y1={cy} x2={px} y2={py} stroke="#111" strokeWidth="1" strokeDasharray="4 3" />
          <text x={cx - 10} y={cy + 4} textAnchor="end" fontSize="11" fontWeight="700">
            {labels.center}
          </text>
        </>
      )}

      {/* Optional chord AB */}
      {showChord && (
        <line x1={ax} y1={ay} x2={bx} y2={by} stroke="#111" strokeWidth="1.3" strokeDasharray="3 2" />
      )}

      {/* Angle arc at O if angleAOB provided */}
      {showCentre && angleAOB != null && (
        <>
          <path
            d={`M ${cx + 14 * Math.cos(clampedHalf)} ${cy - 14 * Math.sin(clampedHalf)} A 14 14 0 0 1 ${cx + 14 * Math.cos(clampedHalf)} ${cy + 14 * Math.sin(clampedHalf)}`}
            fill="none"
            stroke="#111"
            strokeWidth="1.1"
          />
          <text x={cx + 21} y={cy + 3} fontSize="9.5">
            {angleAOB}°
          </text>
        </>
      )}

      <text x={ax + 2} y={ay - 7} textAnchor="middle" fontSize="11" fontWeight="700">
        {labels.tangent1}
      </text>
      <text x={bx + 2} y={by + 14} textAnchor="middle" fontSize="11" fontWeight="700">
        {labels.tangent2}
      </text>
      <text x={px + 7} y={py + 4} textAnchor="start" fontSize="11" fontWeight="700">
        {labels.external}
      </text>
    </svg>
  )
}
