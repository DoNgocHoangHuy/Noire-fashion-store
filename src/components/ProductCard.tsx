import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, Scale } from 'lucide-react'
import { motion } from 'framer-motion'
import { formatVnd } from '../api'
import { useStore } from '../context/StoreContext'
import type { Product } from '../types'
import { getProductVariantStock } from '../utils/inventory'
import { MediaPlaceholder } from './MediaBox'

const COLOR_GROUP_KEYWORDS: Record<string, string[]> = {
  den: ['den', 'obsidian', 'midnight', 'charcoal'],
  trang: ['trang', 'kem', 'ivory', 'alabaster'],
  xanh: ['xanh', 'navy', 'cobalt', 'chambray', 'olive', 'caro'],
  be: ['be', 'camel', 'khaki', 'vang', 'cat', 'nau'],
  xam: ['xam', 'slate', 'melange'],
  do: ['do', 'bordeaux', 'ruou'],
}

function normVi(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
}

export function ProductCard({
  product,
  index = 0,
  activeColorGroup,
}: {
  product: Product
  index?: number
  activeColorGroup?: string
}) {
  const { wishlist, toggleWishlist, addToCart, compareIds, toggleCompare } = useStore()
  const [selectedColorIdx, setSelectedColorIdx] = useState(0)
  const [hovered, setHovered] = useState(false)
  const isCompared = compareIds.includes(product.id)

  useEffect(() => {
    if (!activeColorGroup) {
      setSelectedColorIdx(0)
      return
    }
    const kws = COLOR_GROUP_KEYWORDS[activeColorGroup]
    if (!kws) return
    const matchIdx = product.colors.findIndex((c) => {
      const n = normVi(c.name)
      return kws.some((kw) => n.includes(kw))
    })
    setSelectedColorIdx(matchIdx >= 0 ? matchIdx : 0)
  }, [activeColorGroup, product.id, product.colors])

  const activeVariant = product.colors[selectedColorIdx] ?? product.colors[0]
  const displayImage = hovered && activeVariant?.hoverImage ? activeVariant.hoverImage : (activeVariant?.image || '')
  const isWished = wishlist.includes(product.id)

  return (
    <motion.article
      className="prod-card"
      initial={{ opacity: 0.96, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.01 }}
      transition={{ duration: 0.36, delay: Math.min(index * 0.03, 0.12), ease: [0.22, 1, 0.36, 1] }}
    >
      <div
        className="prod-media"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <Link to={`/product/${product.slug}`} aria-label={product.name}>
          {displayImage ? (
            <img
              key={displayImage}
              src={displayImage}
              alt={`${product.name} - ${activeVariant?.name ?? ''}`}
              className="prod-img-primary"
              loading={index < 4 ? 'eager' : 'lazy'}
            />
          ) : (
            <MediaPlaceholder />
          )}
        </Link>

        <div className="prod-badges">
          {product.isNew && <span className="prod-badge">Mới</span>}
          {product.compareAtPrice && <span className="prod-badge gold">Ưu đãi</span>}
        </div>

        <button
          type="button"
          className={`prod-wish${isWished ? ' active' : ''}`}
          onClick={() => void toggleWishlist(product.id)}
          aria-label={isWished ? 'Bỏ yêu thích' : 'Thêm yêu thích'}
        >
          <Heart size={14} fill={isWished ? 'currentColor' : 'none'} />
        </button>

        <div className="prod-quick">
          <div className="prod-quick-label">
            Thêm nhanh · {activeVariant?.name ?? 'Mặc định'}
          </div>
          <div className="prod-quick-sizes">
            {product.sizes.map((size) => {
              const colorName = activeVariant?.name ?? 'Mặc định'
              const sizeStock = getProductVariantStock(product, colorName, size)
              const soldOut = sizeStock <= 0
              return (
                <button
                  key={size}
                  type="button"
                  className="size-mini"
                  disabled={soldOut}
                  title={soldOut ? `Tạm hết cỡ ${size} (${colorName})` : `Còn ${sizeStock} sản phẩm`}
                  style={soldOut ? { opacity: 0.38, textDecoration: 'line-through', cursor: 'not-allowed' } : undefined}
                  onClick={() =>
                    addToCart(
                      product.id,
                      size,
                      colorName,
                      activeVariant?.image || '',
                      1,
                    )
                  }
                >
                  {size}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="prod-info">
        <div className="prod-meta-top">
          <span className="prod-cat">{product.categoryLabel}</span>
          <div className="color-dots" aria-label="Chọn màu nhanh">
            {product.colors.map((c, idx) => (
              <button
                key={c.name}
                type="button"
                className={`color-dot-btn${selectedColorIdx === idx ? ' active' : ''}`}
                title={c.name}
                aria-label={`Xem màu ${c.name}`}
                onClick={() => { setSelectedColorIdx(idx); setHovered(false) }}
                onMouseEnter={() => { setSelectedColorIdx(idx); setHovered(false) }}
              >
                <span className="color-dot" style={{ background: c.hex }} />
              </button>
            ))}
          </div>
        </div>
        <Link to={`/product/${product.slug}`} className="prod-name">
          {product.name}
        </Link>
        <div className="prod-price-row">
          <div className="num">
            <span className="prod-price">{formatVnd(product.price)}</span>
            {product.compareAtPrice && <span className="prod-compare">{formatVnd(product.compareAtPrice)}</span>}
          </div>
          <button
            type="button"
            onClick={() => toggleCompare(product.id)}
            aria-label={isCompared ? `Bỏ so sánh ${product.name}` : `So sánh ${product.name}`}
            title={isCompared ? 'Đang trong bảng so sánh' : 'Thêm vào so sánh chất liệu & giá'}
            style={{
              border: `1px solid ${isCompared ? 'var(--champagne)' : 'var(--line-strong)'}`,
              background: isCompared ? 'rgba(180,154,112,0.16)' : 'transparent',
              color: isCompared ? 'var(--champagne-dark)' : 'var(--stone)',
              borderRadius: 999,
              padding: '3px 8px',
              fontSize: 11,
              fontWeight: 500,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              flexShrink: 0,
            }}
          >
            <Scale size={11} />
            <span>{isCompared ? 'Đã chọn' : 'So sánh'}</span>
          </button>
        </div>
      </div>
    </motion.article>
  )
}
