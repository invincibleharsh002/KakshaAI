import { Fragment, useMemo } from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'

/**
 * Safely renders mixed plain text and LaTeX ($...$ inline and $$...$$ display) using KaTeX.
 */
function MathText({ text, className = '' }) {
  const segments = useMemo(() => {
    const raw = String(text ?? '')
    if (!raw) return []

    const tokenRegex = /(\$\$[\s\S]+?\$\$|\$(?:\\.|[^$\\])+\$)/g
    const parts = []
    let lastIndex = 0
    let match

    while ((match = tokenRegex.exec(raw)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ kind: 'text', value: raw.slice(lastIndex, match.index) })
      }
      const token = match[0]
      const isDisplay = token.startsWith('$$') && token.endsWith('$$')
      const expr = isDisplay ? token.slice(2, -2).trim() : token.slice(1, -1).trim()
      parts.push({
        kind: 'math',
        displayMode: isDisplay,
        html: katex.renderToString(expr, {
          throwOnError: false,
          displayMode: isDisplay,
          strict: 'ignore',
        }),
      })
      lastIndex = match.index + token.length
    }

    if (lastIndex < raw.length) {
      parts.push({ kind: 'text', value: raw.slice(lastIndex) })
    }
    return parts
  }, [text])

  return (
    <span className={className}>
      {segments.map((segment, index) => {
        if (segment.kind === 'math') {
          if (segment.displayMode) {
            return (
              <span
                key={index}
                className="katex-display-block"
                dangerouslySetInnerHTML={{ __html: segment.html }}
              />
            )
          }
          return (
            <span
              key={index}
              dangerouslySetInnerHTML={{ __html: segment.html }}
            />
          )
        }
        return <Fragment key={index}>{segment.value}</Fragment>
      })}
    </span>
  )
}

export default MathText
