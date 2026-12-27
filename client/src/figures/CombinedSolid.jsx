import { buildFigureAltText } from './schema.js'

const W = 210
const H = 175

export default function CombinedSolid({ params }) {
  const { kind, dimensions = {} } = params
  const alt = buildFigureAltText('combinedSolid', params)

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="exam-figure-svg"
      role="img"
      aria-label={alt}
    >
      <title>{alt}</title>

      {kind === 'coneHemisphere' && (
        <>
          {/* Cone */}
          <polygon points="105,18 62,92 148,92" fill="none" stroke="#111" strokeWidth="1.6" />
          {/* Hemisphere */}
          <path d="M 62 92 A 43 43 0 0 0 148 92" fill="none" stroke="#111" strokeWidth="1.6" />
          {/* Common circular interface */}
          <ellipse cx="105" cy="92" rx="43" ry="10" fill="none" stroke="#111" strokeWidth="1.1" strokeDasharray="4 3" />
          {/* Axis & radius */}
          <line x1="105" y1="18" x2="105" y2="92" stroke="#111" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="105" y1="92" x2="148" y2="92" stroke="#111" strokeWidth="1.1" />

          {dimensions.coneHeight && <text x="110" y="60" fontSize="9.5">{dimensions.coneHeight}</text>}
          {dimensions.height && !dimensions.coneHeight && <text x="160" y="76" fontSize="9.5">{dimensions.height}</text>}
          {dimensions.radius && <text x="126" y="88" textAnchor="middle" fontSize="9.5">{dimensions.radius}</text>}
        </>
      )}

      {kind === 'cylinderHemisphere' && (
        <>
          {/* Hemisphere top */}
          <path d="M 64 68 A 41 41 0 0 1 146 68" fill="none" stroke="#111" strokeWidth="1.6" />
          <ellipse cx="105" cy="68" rx="41" ry="9" fill="none" stroke="#111" strokeWidth="1.1" strokeDasharray="4 3" />
          {/* Cylinder body */}
          <line x1="64" y1="68" x2="64" y2="142" stroke="#111" strokeWidth="1.6" />
          <line x1="146" y1="68" x2="146" y2="142" stroke="#111" strokeWidth="1.6" />
          <ellipse cx="105" cy="142" rx="41" ry="9" fill="none" stroke="#111" strokeWidth="1.6" />
          <line x1="105" y1="142" x2="146" y2="142" stroke="#111" strokeWidth="1.1" />

          {dimensions.height && <text x="155" y="109" fontSize="9.5">{dimensions.height}</text>}
          {dimensions.radius && <text x="125" y="162" textAnchor="middle" fontSize="9.5">{dimensions.radius}</text>}
        </>
      )}

      {kind === 'cubeCuboid' && (
        <>
          {/* Lower cuboid */}
          <rect x="34" y="96" width="110" height="50" fill="none" stroke="#111" strokeWidth="1.6" />
          <polygon points="34,96 58,78 168,78 144,96" fill="none" stroke="#111" strokeWidth="1.4" />
          <polygon points="144,96 168,78 168,128 144,146" fill="none" stroke="#111" strokeWidth="1.6" />
          {/* Upper cube */}
          <rect x="68" y="42" width="44" height="44" fill="#fff" stroke="#111" strokeWidth="1.5" />
          <polygon points="68,42 84,30 128,30 112,42" fill="#fff" stroke="#111" strokeWidth="1.4" />
          <polygon points="112,42 128,30 128,74 112,86" fill="#fff" stroke="#111" strokeWidth="1.5" />

          {dimensions.length && <text x="89" y="160" textAnchor="middle" fontSize="9.5">{dimensions.length}</text>}
          {dimensions.breadth && <text x="174" y="140" fontSize="9.5">{dimensions.breadth}</text>}
          {dimensions.height && <text x="26" y="124" textAnchor="end" fontSize="9.5">{dimensions.height}</text>}
          {dimensions.side && <text x="61" y="66" textAnchor="end" fontSize="9.5">{dimensions.side}</text>}
        </>
      )}
    </svg>
  )
}
