import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, ShoppingBag, Trash2 } from 'lucide-react'
import { formatVnd } from '../api'
import { MediaPlaceholder } from '../components/MediaBox'
import { useStore } from '../context/StoreContext'
import { getProductVariantStock, pickFirstInStockSize } from '../utils/inventory'

export function Wishlist() {
  const { wishlist, products, currentUser, toggleWishlist, addToCart } = useStore()
  const [chosenSizes, setChosenSizes] = useState<Record<string, string>>({})
  const [chosenColors, setChosenColors] = useState<Record<string, number>>({})
  const items = products.filter((p) => wishlist.includes(p.id))

  async function handleMoveToCart(prodId: string) {
    const p = items.find((x) => x.id === prodId)
    if (!p) return
    const cIdx = chosenColors[p.id] ?? 0
    const v = p.colors[cIdx] ?? p.colors[0]
    const colorName = v?.name ?? 'Mặc định'
    const sz = pickFirstInStockSize(p, colorName, chosenSizes[p.id] ?? p.sizes[Math.min(1, p.sizes.length - 1)])
    const added = addToCart(p.id, sz, colorName, v?.image || '', 1)
    if (added) {
      await toggleWishlist(p.id)
    }
  }

  return (
    <div className="page-offset" style={{ paddingBottom: 88 }}>
      <div className="container">
        <div className="sub-hero">
          <span className="eyebrow">Danh sách đã lưu</span>
          <h1>Sản phẩm yêu thích ({items.length})</h1>
        </div>

        {!currentUser ? (
          <div className="panel-box" style={{ textAlign: 'center', padding: '72px 24px' }}>
            <Heart size={36} strokeWidth={1.2} color="#57544f" style={{ margin: '0 auto 14px' }} />
            <p className="muted" style={{ marginBottom: 22 }}>Vui lòng đăng nhập để đồng bộ danh sách yêu thích với tài khoản của bạn.</p>
            <Link to="/account?redirect=/wishlist" className="btn-lux">Đăng nhập ngay</Link>
          </div>
        ) : items.length === 0 ? (
          <div className="panel-box" style={{ textAlign: 'center', padding: '72px 24px' }}>
            <Heart size={36} strokeWidth={1.2} color="#57544f" style={{ margin: '0 auto 14px' }} />
            <p className="muted" style={{ marginBottom: 22 }}>Bạn chưa lưu thiết kế nào vào danh sách yêu thích.</p>
            <Link to="/shop" className="btn-lux">Khám phá bộ sưu tập</Link>
          </div>
        ) : (
          <div className="product-grid">
            {items.map((p) => {
              const colorIdx = chosenColors[p.id] ?? 0
              const v = p.colors[colorIdx] ?? p.colors[0]
              const colorName = v?.name ?? 'Mặc định'
              const selectedSize = pickFirstInStockSize(p, colorName, chosenSizes[p.id] ?? p.sizes[Math.min(1, p.sizes.length - 1)])
              const variantStock = getProductVariantStock(p, colorName, selectedSize)
              return (
                <article key={p.id} className="prod-card">
                  <Link to={`/product/${p.slug}`} className="prod-media">
                    {v?.image ? (
                      <img src={v.image} alt={p.name} className="prod-img-primary" />
                    ) : (
                      <MediaPlaceholder />
                    )}
                  </Link>
                  <div className="prod-info">
                    <span className="prod-cat">{p.categoryLabel}</span>
                    <Link to={`/product/${p.slug}`} className="prod-name">{p.name}</Link>
                    <div className="prod-price num">{formatVnd(p.price)}</div>

                    {p.colors.length > 1 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                        <div className="color-dots" aria-label="Chọn màu">
                          {p.colors.map((c, idx) => (
                            <button
                              key={c.name}
                              type="button"
                              className={`color-dot-btn${colorIdx === idx ? ' active' : ''}`}
                              title={c.name}
                              aria-label={`Chọn màu ${c.name}`}
                              onClick={() => setChosenColors((prev) => ({ ...prev, [p.id]: idx }))}
                            >
                              <span className="color-dot" style={{ background: c.hex }} />
                            </button>
                          ))}
                        </div>
                        <span className="muted" style={{ fontSize: 12 }}>{v?.name}</span>
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                      {p.sizes.map((s) => {
                        const szStock = getProductVariantStock(p, colorName, s)
                        const soldOut = szStock <= 0
                        return (
                          <button
                            key={s}
                            type="button"
                            disabled={soldOut}
                            className={`size-chip${selectedSize === s ? ' active' : ''}`}
                            title={soldOut ? `Tạm hết cỡ ${s}` : `Còn ${szStock}`}
                            style={{
                              height: 30,
                              minWidth: 34,
                              padding: '0 8px',
                              fontSize: 12,
                              ...(soldOut ? { opacity: 0.38, textDecoration: 'line-through', cursor: 'not-allowed' } : {}),
                            }}
                            onClick={() => setChosenSizes((prev) => ({ ...prev, [p.id]: s }))}
                          >
                            {s}
                          </button>
                        )
                      })}
                    </div>

                    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                      <button
                        type="button"
                        className="btn-lux sm full"
                        disabled={variantStock <= 0}
                        onClick={() => void handleMoveToCart(p.id)}
                      >
                        <ShoppingBag size={13} /> {variantStock <= 0 ? 'Tạm hết cỡ này' : 'Chuyển vào giỏ'}
                      </button>
                      <button
                        type="button"
                        className="btn-lux outline sm"
                        style={{ padding: '0 12px' }}
                        onClick={() => void toggleWishlist(p.id)}
                        aria-label={`Xoá ${p.name} khỏi yêu thích`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
