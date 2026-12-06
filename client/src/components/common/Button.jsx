import { Loader2 } from 'lucide-react'
import './common.css'

/**
 * Reusable button supporting variants, sizes, loading state, and link/custom component rendering.
 */
function Button({
  as: Component = 'button',
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon = null,
  className = '',
  children,
  type = 'button',
  ...props
}) {
  const classes = [
    'ui-button',
    `ui-button-${variant}`,
    `ui-button-${size}`,
    className,
  ]
    .filter(Boolean)
    .join(' ')

  const componentProps =
    Component === 'button'
      ? { type, disabled: disabled || loading, ...props }
      : props

  return (
    <Component className={classes} {...componentProps}>
      {loading ? <Loader2 size={15} className="ui-spin" aria-hidden="true" /> : icon}
      <span>{children}</span>
    </Component>
  )
}

export default Button
