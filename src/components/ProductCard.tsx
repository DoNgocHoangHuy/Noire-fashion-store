import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { motion } from 'framer-motion'
import { formatVnd } from '../api'
import { useStore } from '../context/StoreContext'
import type { Product } from '../types'
import { MediaPlaceholder } from './MediaBox'

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const { wishlist, toggleWishlist, addToCart } = useStore()
  const [selectedColorIdx, setSelectedColorIdx] = useState(0)
  const [hovered, setHovered] = useState(false)

  const activeVariant = product.colors[selectedColorIdx] ?? product.colors[0]
  const displayImage = hovered && activeVariant?.hoverImage ? activeVariant.hoverImage : (activeVariant?.image ?? product.images[0])
  const isWished = wishlist.includes(product.id)

  return (
    <motion.article
      className="prod-card"
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.5, delay: Math.min(index * 0.06, 0.24), ease: [0.22, 1, 0.36, 1] }}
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
              loading="lazy"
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
          <Heart size={15} fill={isWished ? 'currentColor' : 'none'} />
        </button>

        <div className="prod-quick">
          <div className="prod-quick-label">
            Thêm nhanh · {activeVariant?.name ?? 'Mặc định'}
          </div>
          <div className="prod-quick-sizes">
            {product.sizes.map((size) => (
              <button
                key={size}
                type="button"
                className="size-mini"
                onClick={() =>
                  addToCart(
                    product.id,
                    size,
                    activeVariant?.name ?? 'Mặc định',
                    activeVariant?.image ?? product.images[0],
                    1,
                  )
                }
              >
                {size}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="prod-info">
        <span className="prod-cat">{product.categoryLabel}</span>
        <Link to={`/product/${product.slug}`} className="prod-name">
          {product.name}
        </Link>
        <div className="prod-price-row">
          <div className="num">
            <span className="prod-price">{formatVnd(product.price)}</span>
            {product.compareAtPrice && <span className="prod-compare">{formatVnd(product.compareAtPrice)}</span>}
          </div>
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
      </div>
    </motion.article>
  )
}
