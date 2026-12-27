import { buildFigureAltText } from './schema.js'

const W = 220
const H = 160

export default function SimilarTriangles({ params }) {
  const { variant, labels = ['A', 'B', 'C', 'D', 'E'], sideLabels = {} } = params
  const alt = buildFigureAltText('similarTriangles', params)
  const [L0, L1, L2, L3, L4] = labels

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="exam-figure-svg"
      role="img"
      aria-label={alt}
    >
      <title>{alt}</title>

      {variant === 'parallelLine' && (
        <>
          <polygon points="110,18 28,140 192,140" fill="none" stroke="#111" strokeWidth="1.7" />
          <line x1="69" y1="79" x2="151" y2="79" stroke="#111" strokeWidth="1.5" />
          {/* Parallel arrows */}
          <polyline points="106,76 111,79 106,82" fill="none" stroke="#111" strokeWidth="1.1" />
          <polyline points="106,137 111,140 106,143" fill="none" stroke="#111" strokeWidth="1.1" />

          <text x="110" y="13" textAnchor="middle" fontSize="11" fontWeight="700">{L0}</text>
          <text x="19" y="145" textAnchor="middle" fontSize="11" fontWeight="700">{L1}</text>
          <text x="201" y="145" textAnchor="middle" fontSize="11" fontWeight="700">{L2}</text>
          <text x="58" y="82" textAnchor="end" fontSize="11" fontWeight="700">{L3}</text>
          <text x="162" y="82" textAnchor="start" fontSize="11" fontWeight="700">{L4}</text>

          {sideLabels.leftTop && <text x="79" y="48" textAnchor="end" fontSize="9.5">{sideLabels.leftTop}</text>}
          {sideLabels.leftBottom && <text x="41" y="114" textAnchor="end" fontSize="9.5">{sideLabels.leftBottom}</text>}
          {sideLabels.rightTop && <text x="141" y="48" textAnchor="start" fontSize="9.5">{sideLabels.rightTop}</text>}
          {sideLabels.rightBottom && <text x="179" y="114" textAnchor="start" fontSize="9.5">{sideLabels.rightBottom}</text>}
          {sideLabels.base && <text x="110" y="154" textAnchor="middle" fontSize="9.5">{sideLabels.base}</text>}
        </>
      )}

      {variant === 'bowtie' && (
        <>
          <polygon points="36,24 184,24 110,80" fill="none" stroke="#111" strokeWidth="1.7" />
          <polygon points="54,138 166,138 110,80" fill="none" stroke="#111" strokeWidth="1.7" />
          <polyline points="107,21 112,24 107,27" fill="none" stroke="#111" strokeWidth="1.1" />
          <polyline points="107,135 112,138 107,141" fill="none" stroke="#111" strokeWidth="1.1" />

          <text x="27" y="25" textAnchor="end" fontSize="11" fontWeight="700">{L0}</text>
          <text x="193" y="25" textAnchor="start" fontSize="11" fontWeight="700">{L1}</text>
          <text x="110" y="72" textAnchor="middle" fontSize="11" fontWeight="700">{L2}</text>
          <text x="45" y="146" textAnchor="end" fontSize="11" fontWeight="700">{L3}</text>
          <text x="175" y="146" textAnchor="start" fontSize="11" fontWeight="700">{L4}</text>

          {sideLabels.top && <text x="110" y="17" textAnchor="middle" fontSize="9.5">{sideLabels.top}</text>}
          {sideLabels.bottom && <text x="110" y="152" textAnchor="middle" fontSize="9.5">{sideLabels.bottom}</text>}
          {sideLabels.leftTop && <text x="64" y="59" textAnchor="end" fontSize="9.5">{sideLabels.leftTop}</text>}
          {sideLabels.rightBottom && <text x="150" y="114" textAnchor="start" fontSize="9.5">{sideLabels.rightBottom}</text>}
        </>
      )}

      {variant === 'nested' && (
        <>
          <polygon points="34,136 188,136 34,24" fill="none" stroke="#111" strokeWidth="1.7" />
          <line x1="108" y1="136" x2="108" y2="78" stroke="#111" strokeWidth="1.5" />
          <rect x="34" y="124" width="11" height="12" fill="none" stroke="#111" strokeWidth="1.1" />
          <rect x="108" y="124" width="11" height="12" fill="none" stroke="#111" strokeWidth="1.1" />

          <text x="24" y="24" textAnchor="end" fontSize="11" fontWeight="700">{L0}</text>
          <text x="24" y="142" textAnchor="end" fontSize="11" fontWeight="700">{L1}</text>
          <text x="196" y="142" textAnchor="start" fontSize="11" fontWeight="700">{L2}</text>
          <text x="108" y="151" textAnchor="middle" fontSize="11" fontWeight="700">{L3}</text>
          <text x="116" y="72" textAnchor="start" fontSize="11" fontWeight="700">{L4}</text>

          {sideLabels.left && <text x="26" y="84" textAnchor="end" fontSize="9.5">{sideLabels.left}</text>}
          {sideLabels.inner && <text x="100" y="110" textAnchor="end" fontSize="9.5">{sideLabels.inner}</text>}
          {sideLabels.base && <text x="148" y="151" textAnchor="middle" fontSize="9.5">{sideLabels.base}</text>}
        </>
      )}
    </svg>
  )
}
