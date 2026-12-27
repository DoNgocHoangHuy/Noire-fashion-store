import { useState } from 'react'
import { Check, ChevronDown, Ruler } from 'lucide-react'
import type { Product } from '../types'
import { getProductVariantStock } from '../utils/inventory'
import {
  computeSmartSize,
  getRecommendedProductSize,
  loadBodyMeasurements,
  saveBodyMeasurements,
} from '../utils/sizing'
import type { FitPreference } from '../utils/sizing'

const FIT_LABELS: Record<FitPreference, string> = {
  slim: 'Ôm gọn',
  regular: 'Tiêu chuẩn',
  relaxed: 'Thoải mái',
}

export function ProductSizeAdvisor({
  product,
  activeColorName,
  selectedSize,
  onSelectSize,
}: {
  product: Product
  activeColorName: string
  selectedSize: string
  onSelectSize: (size: string) => void
}) {
  const [profile, setProfile] = useState(() => loadBodyMeasurements())
  const [expanded, setExpanded] = useState(false)

  const result = computeSmartSize(profile.height, profile.weight, profile.fitPref)
  const recommendedSize = getRecommendedProductSize(product, result)
  const recStock = getProductVariantStock(product, activeColorName, recommendedSize)
  const isApplied = selectedSize === recommendedSize

  function handleChange(patch: { height?: number; weight?: number; fitPref?: FitPreference }) {
    const next = saveBodyMeasurements({
      height: patch.height ?? profile.height,
      weight: patch.weight ?? profile.weight,
      fitPref: patch.fitPref ?? profile.fitPref,
    })
    setProfile(next)
  }

  return (
    <div
      style={{
        marginTop: 12,
        padding: '12px 14px',
        borderRadius: 10,
        background: 'var(--ivory-soft)',
        border: '1px solid var(--line)',
        display: 'grid',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <Ruler size={14} color="#785f36" style={{ flexShrink: 0 }} />
          {profile.saved ? (
            <span>
              Gợi ý cho bạn (<span className="num">{profile.height}cm · {profile.weight}kg</span> · {FIT_LABELS[profile.fitPref]}):{' '}
              <strong style={{ color: 'var(--champagne-dark)' }}>Cỡ {recommendedSize}</strong>
            </span>
          ) : (
            <span>Chưa rõ chọn cỡ nào? Dùng công cụ gợi ý theo số đo</span>
          )}
        </div>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          {profile.saved && (
            isApplied ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: '#166534', fontWeight: 500 }}>
                <Check size={13} /> Đang chọn
              </span>
            ) : (
              <button
                type="button"
                className="btn-lux outline sm"
                style={{ padding: '4px 10px', minHeight: 28, fontSize: 12 }}
                onClick={() => onSelectSize(recommendedSize)}
              >
                Chọn cỡ {recommendedSize}
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            style={{
              border: 0,
              background: 'transparent',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 12.5,
              color: 'var(--charcoal)',
              fontWeight: 500,
              padding: 0,
            }}
          >
            {profile.saved ? 'Đổi số đo' : 'Đo ngay'}
            <ChevronDown size={13} style={{ transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 160ms' }} />
          </button>
        </div>
      </div>

      {expanded && (
        <div style={{ display: 'grid', gap: 12, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <label style={{ display: 'grid', gap: 6, fontSize: 12.5 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="muted">Chiều cao</span>
                <strong className="num">{profile.height} cm</strong>
              </span>
              <input
                type="range"
                min={160}
                max={192}
                value={profile.height}
                onChange={(e) => handleChange({ height: Number(e.target.value) })}
                style={{ accentColor: '#111111', cursor: 'pointer' }}
              />
            </label>

            <label style={{ display: 'grid', gap: 6, fontSize: 12.5 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="muted">Cân nặng</span>
                <strong className="num">{profile.weight} kg</strong>
              </span>
              <input
                type="range"
                min={52}
                max={96}
                value={profile.weight}
                onChange={(e) => handleChange({ weight: Number(e.target.value) })}
                style={{ accentColor: '#111111', cursor: 'pointer' }}
              />
            </label>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
              {(['slim', 'regular', 'relaxed'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleChange({ fitPref: key })}
                  className={`size-chip${profile.fitPref === key ? ' active' : ''}`}
                  style={{ height: 30, padding: '0 10px', fontSize: 12 }}
                >
                  {FIT_LABELS[key]}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn-lux sm"
              style={{ minHeight: 32, padding: '0 14px', fontSize: 12 }}
              onClick={() => {
                handleChange({})
                onSelectSize(recommendedSize)
                setExpanded(false)
              }}
            >
              Áp dụng cỡ {recommendedSize}
            </button>
          </div>

          <div style={{ fontSize: 12.5, color: 'var(--stone)', lineHeight: 1.55 }}>
            <strong style={{ color: 'var(--charcoal)' }}>Gợi ý cỡ {recommendedSize}:</strong> {result.note}{' '}
            <span style={{ color: recStock > 0 ? '#166534' : '#991b1b' }}>
              ({recStock > 0 ? `Còn ${recStock} sp sẵn sàng` : 'Cỡ này đang tạm hết — có thể đăng ký báo hàng về'})
            </span>
            . Số đo được lưu tự động cho những lần xem sau.
          </div>
        </div>
      )}
    </div>
  )
}
