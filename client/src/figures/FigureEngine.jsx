import { FIGURE_REGISTRY, validateFigureSpec } from './registry.js'
import { buildFigureAltText } from './schema.js'
import './figures.css'

/**
 * Deterministic figure engine entry point.
 * Validates figureSpec with the shared Zod schema and renders the mapped React/SVG
 * (or HTML table) component. Falls back to a flagged "figure unavailable" box on error.
 */
export function FigureEngine({ figureSpec, flagged = true }) {
  if (!figureSpec) return null

  const validation = validateFigureSpec(figureSpec)
  const Component = validation.valid ? FIGURE_REGISTRY[validation.data.type] : null

  if (!validation.valid || !Component) {
    return (
      <figure
        className="exam-figure-container"
        data-figure-unavailable="true"
        role="img"
        aria-label="Figure unavailable"
      >
        <div className="exam-figure-unavailable">
          {flagged && <div className="exam-figure-unavailable-flag">Flagged: Figure Unavailable</div>}
          <div>
            <strong>Figure unavailable</strong>
            {figureSpec?.type ? ` (${String(figureSpec.type)})` : ''}
          </div>
        </div>
      </figure>
    )
  }

  const { type, params } = validation.data
  const alt = buildFigureAltText(type, params)

  return (
    <figure className="exam-figure-container" data-figure-type={type}>
      <Component params={params} alt={alt} />
    </figure>
  )
}

export default FigureEngine
