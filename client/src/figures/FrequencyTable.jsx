import { buildFigureAltText } from './schema.js'

/**
 * Exam-style monochrome HTML frequency table (not SVG).
 */
export default function FrequencyTable({ params }) {
  const { headers = [], rows = [], caption } = params
  const alt = buildFigureAltText('frequencyTable', params)

  return (
    <div className="exam-frequency-table-wrap">
      <table className="exam-frequency-table" aria-label={alt}>
        {caption && <caption>{caption}</caption>}
        <thead>
          <tr>
            {headers.map((header, idx) => (
              <th key={idx} scope="col">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rIdx) => (
            <tr key={rIdx}>
              {row.map((cell, cIdx) => (
                <td key={cIdx}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
