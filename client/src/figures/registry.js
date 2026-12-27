import CircleSectorSegment from './CircleSectorSegment.jsx'
import CircleTangents from './CircleTangents.jsx'
import CombinedSolid from './CombinedSolid.jsx'
import CoordinatePlane from './CoordinatePlane.jsx'
import FrequencyTable from './FrequencyTable.jsx'
import HeightsDistances from './HeightsDistances.jsx'
import LinearPairGraph from './LinearPairGraph.jsx'
import PolynomialGraph from './PolynomialGraph.jsx'
import SimilarTriangles from './SimilarTriangles.jsx'
import { figureSpecSchema } from './schema.js'

export const FIGURE_REGISTRY = {
  polynomialGraph: PolynomialGraph,
  linearPairGraph: LinearPairGraph,
  similarTriangles: SimilarTriangles,
  circleTangents: CircleTangents,
  circleSectorSegment: CircleSectorSegment,
  heightsDistances: HeightsDistances,
  combinedSolid: CombinedSolid,
  frequencyTable: FrequencyTable,
  coordinatePlane: CoordinatePlane,
}

export function validateFigureSpec(figureSpec) {
  const parsed = figureSpecSchema.safeParse(figureSpec)
  if (!parsed.success) {
    const reason = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'figureSpec'}: ${issue.message}`)
      .join('; ')
    return { valid: false, data: null, error: reason }
  }
  return { valid: true, data: parsed.data, error: '' }
}
