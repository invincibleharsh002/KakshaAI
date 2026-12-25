/**
 * Renders structured figureSpec { type, params } as crisp, print-safe inline SVG diagrams
 * for CBSE Class X Mathematics questions and case studies.
 */
function FigureRenderer({ figureSpec }) {
  if (!figureSpec || !figureSpec.type) return null

  const { type, params = {} } = figureSpec
  const caption = params.caption || ''

  const renderSvg = () => {
    switch (type) {
      case 'triangle_bpt': {
        const top = params.top || 'A'
        const left = params.left || 'B'
        const right = params.right || 'C'
        const cutLeft = params.cutLeft || 'D'
        const cutRight = params.cutRight || 'E'
        return (
          <svg viewBox="0 0 240 165" className="cbse-figure-svg" role="img" aria-label={caption || 'Triangle diagram'}>
            <polygon points="120,18 32,142 208,142" fill="none" stroke="#111" strokeWidth="1.8" />
            <line x1="76" y1="80" x2="164" y2="80" stroke="#111" strokeWidth="1.6" />
            <text x="120" y="13" textAnchor="middle" fontSize="13" fontWeight="600">{top}</text>
            <text x="20" y="148" textAnchor="middle" fontSize="13" fontWeight="600">{left}</text>
            <text x="220" y="148" textAnchor="middle" fontSize="13" fontWeight="600">{right}</text>
            <text x="64" y="83" textAnchor="end" fontSize="13" fontWeight="600">{cutLeft}</text>
            <text x="176" y="83" textAnchor="start" fontSize="13" fontWeight="600">{cutRight}</text>
          </svg>
        )
      }

      case 'right_triangle': {
        const heightLabel = params.heightLabel || 'h'
        const baseLabel = params.baseLabel || 'b'
        const angleLabel = params.angleLabel || 'θ'
        return (
          <svg viewBox="0 0 240 165" className="cbse-figure-svg" role="img" aria-label={caption || 'Right triangle diagram'}>
            <polygon points="48,22 48,136 202,136" fill="none" stroke="#111" strokeWidth="1.8" />
            <rect x="48" y="122" width="14" height="14" fill="none" stroke="#111" strokeWidth="1.3" />
            <path d="M 174 136 A 28 28 0 0 1 180 120" fill="none" stroke="#111" strokeWidth="1.3" />
            <text x="38" y="82" textAnchor="end" fontSize="12">{heightLabel}</text>
            <text x="125" y="153" textAnchor="middle" fontSize="12">{baseLabel}</text>
            <text x="166" y="128" textAnchor="end" fontSize="12">{angleLabel}</text>
          </svg>
        )
      }

      case 'elevation_two_points': {
        const heightLabel = params.heightLabel || 'h'
        const stepLabel = params.stepLabel || '40 m'
        const angle1 = params.angle1 || '30°'
        const angle2 = params.angle2 || '60°'
        return (
          <svg viewBox="0 0 280 170" className="cbse-figure-svg" role="img" aria-label={caption || 'Angle of elevation diagram'}>
            <line x1="28" y1="140" x2="246" y2="140" stroke="#111" strokeWidth="1.8" />
            <line x1="230" y1="24" x2="230" y2="140" stroke="#111" strokeWidth="2.2" />
            <line x1="42" y1="140" x2="230" y2="24" stroke="#111" strokeWidth="1.4" strokeDasharray="4 3" />
            <line x1="146" y1="140" x2="230" y2="24" stroke="#111" strokeWidth="1.4" />
            <rect x="218" y="128" width="12" height="12" fill="none" stroke="#111" strokeWidth="1.2" />
            <text x="242" y="85" fontSize="12" fontWeight="600">{heightLabel}</text>
            <text x="42" y="156" textAnchor="middle" fontSize="12" fontWeight="600">A</text>
            <text x="146" y="156" textAnchor="middle" fontSize="12" fontWeight="600">B</text>
            <text x="94" y="156" textAnchor="middle" fontSize="11">{stepLabel}</text>
            <text x="72" y="133" fontSize="11">{angle1}</text>
            <text x="163" y="133" fontSize="11">{angle2}</text>
          </svg>
        )
      }

      case 'circle_tangents': {
        const center = params.center || 'O'
        const external = params.external || 'T'
        const p1 = params.p1 || 'A'
        const p2 = params.p2 || 'B'
        const radiusLabel = params.radiusLabel || 'r'
        const distLabel = params.distLabel || 'd'
        return (
          <svg viewBox="0 0 270 170" className="cbse-figure-svg" role="img" aria-label={caption || 'Circle with tangents'}>
            <circle cx="88" cy="85" r="52" fill="none" stroke="#111" strokeWidth="1.8" />
            <circle cx="88" cy="85" r="2.5" fill="#111" />
            <line x1="88" y1="85" x2="232" y2="85" stroke="#111" strokeWidth="1.3" strokeDasharray="4 3" />
            <line x1="232" y1="85" x2="107" y2="37" stroke="#111" strokeWidth="1.7" />
            <line x1="232" y1="85" x2="107" y2="133" stroke="#111" strokeWidth="1.7" />
            <line x1="88" y1="85" x2="107" y2="37" stroke="#111" strokeWidth="1.4" />
            <line x1="88" y1="85" x2="107" y2="133" stroke="#111" strokeWidth="1.4" />
            <text x="78" y="89" textAnchor="end" fontSize="12" fontWeight="600">{center}</text>
            <text x="242" y="89" fontSize="12" fontWeight="600">{external}</text>
            <text x="108" y="29" fontSize="12" fontWeight="600">{p1}</text>
            <text x="108" y="150" fontSize="12" fontWeight="600">{p2}</text>
            <text x="90" y="61" textAnchor="end" fontSize="10.5">{radiusLabel}</text>
            <text x="164" y="79" textAnchor="middle" fontSize="10.5">{distLabel}</text>
          </svg>
        )
      }

      case 'sector': {
        const radiusLabel = params.radiusLabel || 'r'
        const angleLabel = params.angleLabel || 'θ'
        return (
          <svg viewBox="0 0 220 165" className="cbse-figure-svg" role="img" aria-label={caption || 'Circular sector diagram'}>
            <circle cx="110" cy="88" r="60" fill="none" stroke="#bbb" strokeWidth="1.2" strokeDasharray="4 3" />
            <path d="M 110 88 L 170 88 A 60 60 0 0 0 152.4 45.6 Z" fill="#e8f0ed" stroke="#111" strokeWidth="1.8" />
            <text x="100" y="92" textAnchor="end" fontSize="12" fontWeight="600">O</text>
            <text x="142" y="102" textAnchor="middle" fontSize="11">{radiusLabel}</text>
            <text x="132" y="79" fontSize="11">{angleLabel}</text>
          </svg>
        )
      }

      case 'composite_solid': {
        const shape = params.shape || 'cylinder_hemisphere'
        const radiusLabel = params.radiusLabel || 'r'
        const heightLabel = params.heightLabel || 'h'
        const topHeightLabel = params.topHeightLabel || ''
        return (
          <svg viewBox="0 0 220 185" className="cbse-figure-svg" role="img" aria-label={caption || 'Composite solid diagram'}>
            {shape === 'cylinder_cone' ? (
              <>
                <polygon points="110,18 68,72 152,72" fill="none" stroke="#111" strokeWidth="1.8" />
                <line x1="110" y1="18" x2="110" y2="72" stroke="#111" strokeWidth="1.2" strokeDasharray="3 3" />
                {topHeightLabel && <text x="116" y="50" fontSize="10.5">{topHeightLabel}</text>}
              </>
            ) : (
              <path d="M 68 72 A 42 42 0 0 1 152 72" fill="none" stroke="#111" strokeWidth="1.8" />
            )}
            <ellipse cx="110" cy="72" rx="42" ry="10" fill="none" stroke="#111" strokeWidth="1.3" strokeDasharray="3 3" />
            <line x1="68" y1="72" x2="68" y2="150" stroke="#111" strokeWidth="1.8" />
            <line x1="152" y1="72" x2="152" y2="150" stroke="#111" strokeWidth="1.8" />
            <ellipse cx="110" cy="150" rx="42" ry="10" fill="none" stroke="#111" strokeWidth="1.8" />
            <line x1="110" y1="150" x2="152" y2="150" stroke="#111" strokeWidth="1.2" />
            <text x="160" y="114" fontSize="11">{heightLabel}</text>
            <text x="131" y="168" textAnchor="middle" fontSize="11">r = {radiusLabel}</text>
          </svg>
        )
      }

      default:
        return (
          <div className="cbse-figure-fallback">
            <span>Figure: {type}</span>
          </div>
        )
    }
  }

  return (
    <figure className="cbse-figure-box">
      {renderSvg()}
      {caption && <figcaption className="cbse-figure-caption">{caption}</figcaption>}
    </figure>
  )
}

export default FigureRenderer
