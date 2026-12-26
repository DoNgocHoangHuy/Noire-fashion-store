import type { CSSProperties } from 'react'
import { ImageOff } from 'lucide-react'

interface MediaPlaceholderProps {
  label?: string
  compact?: boolean
  dark?: boolean
  style?: CSSProperties
  className?: string
}

export function MediaPlaceholder({
  label = 'Đang cập nhật ảnh',
  compact = false,
  dark = false,
  style,
  className = '',
}: MediaPlaceholderProps) {
  return (
    <div
      className={`img-placeholder${dark ? ' dark' : ''}${compact ? ' compact' : ''}${className ? ` ${className}` : ''}`}
      style={style}
      role="img"
      aria-label={label}
    >
      <ImageOff size={compact ? 16 : 24} strokeWidth={1.4} />
      {!compact && <span>{label}</span>}
    </div>
  )
}
