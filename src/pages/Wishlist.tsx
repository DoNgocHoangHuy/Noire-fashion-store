import { Link } from 'react-router-dom'
import { Heart, ShoppingBag, Trash2 } from 'lucide-react'
import { formatVnd } from '../api'
import { useStore } from '../context/StoreContext'

export function Wishlist() {
  const { wishlist, products, currentUser, toggleWishlist, addToCart } = useStore()
  const items = products.filter((p) => wishlist.includes(p.id))

  return (
    <div className="page-offset" style={{ paddingBottom: 88 }}>
      <div className="container">
        <div className="sub-hero">
          <span className="eyebrow">Saved Selection</span>
          <h1>Danh sách yêu thích ({items.length})</h1>
        </div>

        {!currentUser ? (
          <div className="panel-box" style={{ textAlign: 'center', padding: '72px 24px' }}>
            <Heart size={36} strokeWidth={1.2} color="#8C8982" style={{ margin: '0 auto 14px' }} />
            <p className="muted" style={{ marginBottom: 22 }}>Vui lòng đăng nhập để đồng bộ danh sách yêu thích với tài khoản của bạn.</p>
            <Link to="/account" className="btn-lux">Đăng nhập ngay</Link>
          </div>
        ) : items.length === 0 ? (
          <div className="panel-box" style={{ textAlign: 'center', padding: '72px 24px' }}>
            <Heart size={36} strokeWidth={1.2} color="#8C8982" style={{ margin: '0 auto 14px' }} />
            <p className="muted" style={{ marginBottom: 22 }}>Bạn chưa lưu thiết kế nào vào danh sách yêu thích.</p>
            <Link to="/shop" className="btn-lux">Khám phá bộ sưu tập</Link>
          </div>
        ) : (
          <div className="product-grid">
            {items.map((p) => {
              const v = p.colors[0]
              return (
                <article key={p.id} className="prod-card">
                  <Link to={`/product/${p.slug}`} className="prod-media">
                    <img src={v?.image ?? p.images[0]} alt={p.name} className="prod-img-primary" />
                  </Link>
                  <div className="prod-info">
                    <span className="prod-cat">{p.categoryLabel}</span>
                    <Link to={`/product/${p.slug}`} className="prod-name">{p.name}</Link>
                    <div className="prod-price num">{formatVnd(p.price)}</div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                      <button
                        type="button"
                        className="btn-lux sm full"
                        onClick={() => addToCart(p.id, p.sizes[0] ?? 'M', v?.name ?? 'Mặc định', v?.image ?? p.images[0], 1)}
                      >
                        <ShoppingBag size={13} /> Chuyển vào giỏ
                      </button>
                      <button
                        type="button"
                        className="btn-lux outline sm"
                        style={{ padding: '0 12px' }}
                        onClick={() => void toggleWishlist(p.id)}
                        aria-label="Xoá khỏi yêu thích"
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
