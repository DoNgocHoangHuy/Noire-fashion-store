import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { formatVnd } from '../api'
import { useStore } from '../context/StoreContext'
import { getProductVariantStock } from '../utils/inventory'
import { useFocusTrap } from '../utils/useFocusTrap'
import { MediaPlaceholder } from './MediaBox'

export function CartDrawer() {
  const { cart, products, loadingProducts, cartOpen, setCartOpen, cartSubtotal, updateCartQty, removeFromCart } = useStore()
  const drawerRef = useRef<HTMLElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  useFocusTrap(drawerRef, cartOpen)
  const freeShipGoal = 2000000
  const remaining = Math.max(0, freeShipGoal - cartSubtotal)
  const progress = Math.min(100, Math.round((cartSubtotal / freeShipGoal) * 100))
  const resolvedRows = cart
    .map((item) => ({ item, prod: products.find((p) => p.id === item.productId) }))
    .filter((r): r is { item: (typeof cart)[number]; prod: NonNullable<(typeof products)[number]> } => Boolean(r.prod))

  useEffect(() => {
    if (!cartOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeBtnRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCartOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [cartOpen, setCartOpen])

  return (
    <AnimatePresence>
      {cartOpen && (
        <>
          <motion.div
            className="drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCartOpen(false)}
          />
          <motion.aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            className="cart-drawer"
            initial={{ x: '110%' }}
            animate={{ x: 0 }}
            exit={{ x: '110%' }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Túi mua sắm"
          >
            <div className="drawer-head">
              <h3>Túi mua sắm ({cart.reduce((s, i) => s + i.quantity, 0)})</h3>
              <button ref={closeBtnRef} type="button" className="icon-action" onClick={() => setCartOpen(false)} aria-label="Đóng giỏ hàng">
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '12px 26px', background: '#EBE6DC', fontSize: 12.5 }}>
              {remaining === 0 ? (
                <span>Đơn hàng được <strong style={{ color: 'var(--champagne-dark)' }}>miễn phí vận chuyển toàn quốc</strong>.</span>
              ) : (
                <span>Mua thêm <strong>{formatVnd(remaining)}</strong> để nhận miễn phí vận chuyển.</span>
              )}
              <div style={{ height: 3, background: 'rgba(17,17,17,0.1)', marginTop: 8, borderRadius: 999 }}>
                <div style={{ height: '100%', width: `${progress}%`, background: '#B49A70', borderRadius: 999, transition: 'width 300ms' }} />
              </div>
            </div>

            <div className="drawer-body">
              {loadingProducts && cart.length > 0 && resolvedRows.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '64px 16px', color: 'var(--stone)' }}>
                  <p style={{ margin: 0 }}>Đang tải thông tin sản phẩm…</p>
                </div>
              ) : resolvedRows.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '64px 16px', color: 'var(--stone)' }}>
                  <ShoppingBag size={36} strokeWidth={1.2} style={{ margin: '0 auto 14px', opacity: 0.6 }} />
                  <p style={{ margin: '0 0 20px' }}>Túi mua sắm của bạn hiện đang trống.</p>
                  <Link to="/shop" className="btn-lux" onClick={() => setCartOpen(false)}>
                    Khám phá bộ sưu tập
                  </Link>
                </div>
              ) : (
                resolvedRows.map(({ item, prod }) => {
                  const variantStock = getProductVariantStock(prod, item.color, item.size)
                  const atMax = item.quantity >= variantStock
                  return (
                    <div className="cart-row" key={item.key}>
                      {item.image || prod.images[0] ? (
                        <img src={item.image || prod.images[0]} alt={prod.name} />
                      ) : (
                        <MediaPlaceholder compact style={{ width: 78, height: 100, borderRadius: 10 }} />
                      )}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                          <Link
                            to={`/product/${prod.slug}`}
                            onClick={() => setCartOpen(false)}
                            className="serif"
                            style={{ fontSize: 17, fontWeight: 600, lineHeight: 1.25 }}
                          >
                            {prod.name}
                          </Link>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.key)}
                            style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'var(--stone)', flexShrink: 0 }}
                            aria-label="Xoá sản phẩm"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                        <div className="muted" style={{ fontSize: 12.5 }}>
                          Màu: {item.color} · Cỡ: {item.size}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: 8 }}>
                          <div className="qty-box">
                            <button type="button" onClick={() => updateCartQty(item.key, item.quantity - 1)} aria-label="Giảm số lượng">
                              <Minus size={12} />
                            </button>
                            <span className="num">{item.quantity}</span>
                            <button
                              type="button"
                              disabled={atMax}
                              onClick={() => updateCartQty(item.key, item.quantity + 1)}
                              aria-label="Tăng số lượng"
                              title={atMax ? `Kho chỉ còn ${variantStock} sản phẩm (${item.color} · cỡ ${item.size})` : undefined}
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                          <strong className="num">{formatVnd(prod.price * item.quantity)}</strong>
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {resolvedRows.length > 0 && (
              <div className="drawer-foot">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span className="eyebrow" style={{ color: 'var(--stone)' }}>Tạm tính</span>
                  <strong className="num" style={{ fontSize: 20 }}>{formatVnd(cartSubtotal)}</strong>
                </div>
                <Link to="/checkout" className="btn-lux full" onClick={() => setCartOpen(false)}>
                  Tiến hành thanh toán
                </Link>
                <Link to="/cart" className="btn-lux outline full sm" onClick={() => setCartOpen(false)}>
                  Xem giỏ hàng &amp; mã ưu đãi
                </Link>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}
