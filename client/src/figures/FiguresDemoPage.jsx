import { Badge, Card, CardBody, CardHeader } from '../components/common'
import { buildFigureAltText, FigureEngine, validateFigureSpec } from './index.js'
import './FiguresDemo.css'

const DEMO_STORIES = [
  {
    id: 'polynomial-graph',
    title: '1. polynomialGraph',
    subtitle: 'Crossing roots (-2, 2) & touching root (0)',
    spec: {
      type: 'polynomialGraph',
      params: { roots: [-2, 2], leadingSign: 1, touchRoots: [0] },
    },
  },
  {
    id: 'linear-pair',
    title: '2. linearPairGraph',
    subtitle: 'Two lines intersecting at P(3, 1)',
    spec: {
      type: 'linearPairGraph',
      params: {
        eq1: { a: 1, b: 1, c: 4 },
        eq2: { a: 1, b: -1, c: 2 },
        intersectionLabel: 'P',
      },
    },
  },
  {
    id: 'similar-parallel',
    title: '3a. similarTriangles (parallelLine)',
    subtitle: 'Basic Proportionality Theorem layout',
    spec: {
      type: 'similarTriangles',
      params: {
        variant: 'parallelLine',
        labels: ['A', 'B', 'C', 'D', 'E'],
        sideLabels: { leftTop: 'x', leftBottom: 'y', rightTop: 'p', rightBottom: 'q' },
      },
    },
  },
  {
    id: 'similar-bowtie',
    title: '3b. similarTriangles (bowtie)',
    subtitle: 'Vertically opposite similar triangles',
    spec: {
      type: 'similarTriangles',
      params: {
        variant: 'bowtie',
        labels: ['A', 'B', 'O', 'C', 'D'],
        sideLabels: { top: 'a', bottom: 'b' },
      },
    },
  },
  {
    id: 'similar-nested',
    title: '3c. similarTriangles (nested)',
    subtitle: 'Nested right triangles sharing an acute angle',
    spec: {
      type: 'similarTriangles',
      params: {
        variant: 'nested',
        labels: ['A', 'B', 'C', 'D', 'E'],
        sideLabels: { left: 'h', inner: 'd', base: 'x' },
      },
    },
  },
  {
    id: 'circle-tangents',
    title: '4. circleTangents',
    subtitle: 'External tangents with centre O, angle AOB & chord',
    spec: {
      type: 'circleTangents',
      params: {
        angleAOB: 110,
        labels: { center: 'O', external: 'P', tangent1: 'A', tangent2: 'B' },
        showCentre: true,
        showChord: true,
      },
    },
  },
  {
    id: 'sector-minor',
    title: '5a. circleSectorSegment (sector)',
    subtitle: '60° minor sector with monochrome hatch shading',
    spec: {
      type: 'circleSectorSegment',
      params: {
        radius: 14,
        angle: 60,
        shade: 'sector',
        labels: { center: 'O', p1: 'A', p2: 'B' },
      },
    },
  },
  {
    id: 'sector-segment',
    title: '5b. circleSectorSegment (segment)',
    subtitle: '90° minor segment with chord shading',
    spec: {
      type: 'circleSectorSegment',
      params: {
        radius: 10,
        angle: 90,
        shade: 'segment',
        labels: { center: 'O', p1: 'A', p2: 'B' },
      },
    },
  },
  {
    id: 'sector-major',
    title: '5c. circleSectorSegment (major)',
    subtitle: 'Major sector shading',
    spec: {
      type: 'circleSectorSegment',
      params: {
        radius: 7,
        angle: 75,
        shade: 'major',
        labels: { center: 'O', p1: 'A', p2: 'B' },
      },
    },
  },
  {
    id: 'heights-elevation',
    title: '6a. heightsDistances (two-position elevation)',
    subtitle: 'Tower observed from C (30°) and D (60°)',
    spec: {
      type: 'heightsDistances',
      params: {
        angle: 30,
        secondAngle: 60,
        kind: 'elevation',
        structure: 'tower',
        labels: ['A', 'B', 'C', 'D'],
        knownSides: { height: 'h', step: 'd' },
      },
    },
  },
  {
    id: 'heights-depression',
    title: '6b. heightsDistances (depression)',
    subtitle: 'Building with angle of depression 45°',
    spec: {
      type: 'heightsDistances',
      params: {
        angle: 45,
        kind: 'depression',
        structure: 'building',
        labels: ['P', 'Q', 'R'],
        knownSides: { height: 'h', base: 'x' },
      },
    },
  },
  {
    id: 'solid-cone-hemisphere',
    title: '7a. combinedSolid (coneHemisphere)',
    subtitle: 'Cone mounted on hemisphere',
    spec: {
      type: 'combinedSolid',
      params: {
        kind: 'coneHemisphere',
        dimensions: { radius: 'r', coneHeight: 'h' },
      },
    },
  },
  {
    id: 'solid-cylinder-hemisphere',
    title: '7b. combinedSolid (cylinderHemisphere)',
    subtitle: 'Cylinder surmounted by hemisphere',
    spec: {
      type: 'combinedSolid',
      params: {
        kind: 'cylinderHemisphere',
        dimensions: { radius: 'r', height: 'h' },
      },
    },
  },
  {
    id: 'solid-cube-cuboid',
    title: '7c. combinedSolid (cubeCuboid)',
    subtitle: 'Cube mounted on cuboid',
    spec: {
      type: 'combinedSolid',
      params: {
        kind: 'cubeCuboid',
        dimensions: { length: 'l', breadth: 'b', height: 'h', side: 'a' },
      },
    },
  },
  {
    id: 'frequency-table',
    title: '8. frequencyTable (HTML table)',
    subtitle: 'Grouped frequency distribution (monochrome HTML)',
    spec: {
      type: 'frequencyTable',
      params: {
        headers: ['Class', '0-10', '10-20', '20-30', '30-40'],
        rows: [['Frequency', 6, 11, 18, 10]],
      },
    },
  },
  {
    id: 'coordinate-plane',
    title: '9. coordinatePlane',
    subtitle: 'Plotted triangle vertices A, B, C with segments',
    spec: {
      type: 'coordinatePlane',
      params: {
        points: [
          { label: 'A', x: -3, y: 2 },
          { label: 'B', x: 4, y: 2 },
          { label: 'C', x: 1, y: -3 },
        ],
        segments: [
          ['A', 'B'],
          ['B', 'C'],
          ['C', 'A'],
        ],
      },
    },
  },
  {
    id: 'fallback-invalid',
    title: 'Fallback: Invalid / Unknown Figure',
    subtitle: 'Shows flagged "Figure unavailable" box when validation fails',
    spec: {
      type: 'unknownDiagram',
      params: { rawSvg: '<svg></svg>' },
    },
  },
]

export default function FiguresDemoPage() {
  return (
    <div className="figures-demo-page">
      <section className="figures-demo-hero">
        <p className="figures-demo-kicker">DETERMINISTIC EXAM FIGURE ENGINE</p>
        <h1>Figures Demo (/figures-demo)</h1>
        <p>
          All 9 CBSE Class X Mathematics figure types rendered strictly from Zod-validated{' '}
          <code>figureSpec {'{ type, params }'}</code> objects in black-and-white exam style sized
          to fit a 6 cm print column. Raw SVG from LLMs is never accepted.
        </p>
      </section>

      <div className="figures-demo-grid">
        {DEMO_STORIES.map((story) => {
          const check = validateFigureSpec(story.spec)
          const alt = check.valid
            ? buildFigureAltText(check.data.type, check.data.params)
            : 'Figure unavailable'

          return (
            <Card key={story.id}>
              <CardHeader>
                <div>
                  <h2 className="section-card-title">{story.title}</h2>
                  <p className="section-card-subtitle">{story.subtitle}</p>
                </div>
                <Badge tone={check.valid ? 'success' : 'warning'}>
                  {check.valid ? 'Valid' : 'Fallback'}
                </Badge>
              </CardHeader>
              <CardBody>
                <div className="figures-demo-stage">
                  <FigureEngine figureSpec={story.spec} />
                </div>
                <p className="figures-demo-alt">
                  <strong>Alt text:</strong> {alt}
                </p>
                <pre className="figures-demo-json">
                  {JSON.stringify(story.spec, null, 2)}
                </pre>
              </CardBody>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
