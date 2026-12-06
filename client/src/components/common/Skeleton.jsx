import './common.css'

/**
 * Shimmer loading placeholder for asynchronous content blocks.
 */
function Skeleton({ width = '100%', height = '16px', className = '', style = {} }) {
  return (
    <span
      className={['ui-skeleton', className].filter(Boolean).join(' ')}
      style={{ width, height, ...style }}
      aria-hidden="true"
    />
  )
}

export default Skeleton
