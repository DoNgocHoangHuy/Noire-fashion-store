import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Minus, Plus, Tag, Trash2 } from 'lucide-react'
import { formatVnd } from '../api'
import { MediaPlaceholder } from '../components/MediaBox'
import { useStore } from '../context/StoreContext'
import { getProductVariantStock } from '../utils/inventory'

export function Cart() {
  const { cart, products, loadingProducts, cartSubtotal, updateCartQty, removeFromCart, validateDiscount } = useStore()
  const [promoInput, setPromoInput] = useState('')
  const [appliedCode, setAppliedCode] = useState('')
  const [discountAmount, setDiscountAmount] = useState(0)
  const [promoError, setPromoError] = useState('')

  // Re-validate applied promo automatically whenever cartSubtotal changes!
  useEffect(() => {
    if (!appliedCode) return
    let active = true
    validateDiscount(appliedCode, cartSubtotal)
      .then((res) => {
        if (!active) return
        if (res.error) {
          setPromoError(res.error)
          setDiscountAmount(0)
        } else {
          setPromoError('')
          setDiscountAmount(res.amount)
        }
      })
      .catch(() => {
        if (active) setDiscountAmount(0)
      })
    return () => { active = false }
  }, [appliedCode, cartSubtotal, validateDiscount])

  const resolvedRows = cart
    .map((item) => ({ item, prod: products.find((p) => p.id === item.productId) }))
    .filter((r): r is { item: (typeof cart)[number]; prod: NonNullable<(typeof products)[number]> } => Boolean(r.prod))
  const shippingFee = cartSubtotal >= 2000000 || cartSubtotal === 0 ? 0 : 45000
  const grandTotal = Math.max(0, cartSubtotal - discountAmount + shippingFee)

  async function applyPromo() {
    if (!promoInput.trim()) {
      setAppliedCode('')
      setDiscountAmount(0)
      setPromoError('')
      return
    }
    try {
      const res = await validateDiscount(promoInput, cartSubtotal)
      if (res.error) {
        setPromoError(res.error)
        setAppliedCode('')
        setDiscountAmount(0)
      } else if (res.discount) {
        setPromoError('')
        setAppliedCode(res.discount.code)
        setDiscountAmount(res.amount)
      }
    } catch {
      setPromoError('Không thể kiểm tra mã ưu đãi lúc này.')
    }
  }

  return (
    <div className="page-offset" style={{ paddingBottom: 88 }}>
      <div className="container">
        <div className="sub-hero">
          <span className="eyebrow">Túi mua sắm</span>
          <h1>Giỏ hàng của bạn</h1>
        </div>

        {loadingProducts && cart.length > 0 && resolvedRows.length === 0 ? (
          <div className="panel-box" style={{ textAlign: 'center', padding: '72px 24px' }}>
            <p className="muted" style={{ margin: 0 }}>Đang đồng bộ thông tin giỏ hàng…</p>
          </div>
        ) : resolvedRows.length === 0 ? (
          <div className="panel-box" style={{ textAlign: 'center', padding: '72px 24px' }}>
            <p className="muted" style={{ marginBottom: 22 }}>Chưa có thiết kế nào trong giỏ hàng của bạn.</p>
            <Link to="/shop" className="btn-lux">Tiếp tục mua sắm</Link>
          </div>
        ) : (
          <div className="two-col">
            <div className="panel-box" style={{ display: 'grid', gap: 18 }}>
              {resolvedRows.map(({ item, prod }) => {
                const variantStock = getProductVariantStock(prod, item.color, item.size)
                const atMax = item.quantity >= variantStock
                return (
                  <div className="cart-row" key={item.key} style={{ gridTemplateColumns: '100px 1fr' }}>
                    {item.image || prod.images[0] ? (
                      <img src={item.image || prod.images[0]} alt={prod.name} style={{ width: 100, height: 128 }} />
                    ) : (
                      <MediaPlaceholder style={{ width: 100, height: 128, borderRadius: 10 }} />
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                        <div style={{ minWidth: 0 }}>
                          <div className="eyebrow" style={{ color: 'var(--stone)' }}>{prod.categoryLabel}</div>
                          <Link to={`/product/${prod.slug}`} className="serif" style={{ fontSize: 20, fontWeight: 600 }}>
                            {prod.name}
                          </Link>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.key)}
                          style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'var(--stone)', flexShrink: 0 }}
                          aria-label={`Xoá ${prod.name}`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                      <div className="muted" style={{ fontSize: 13 }}>
                        Màu sắc: {item.color} · Kích cỡ: {item.size}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: 12, gap: 8, flexWrap: 'wrap' }}>
                        <div className="qty-box">
                          <button type="button" onClick={() => updateCartQty(item.key, item.quantity - 1)} aria-label="Giảm số lượng">
                            <Minus size={13} />
                          </button>
                          <span className="num">{item.quantity}</span>
                          <button
                            type="button"
                            disabled={atMax}
                            onClick={() => updateCartQty(item.key, item.quantity + 1)}
                            aria-label="Tăng số lượng"
                            title={atMax ? `Kho chỉ còn ${variantStock} sản phẩm (${item.color} · cỡ ${item.size})` : undefined}
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                        <strong className="num" style={{ fontSize: 16 }}>{formatVnd(prod.price * item.quantity)}</strong>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="panel-box" style={{ display: 'grid', gap: 18 }}>
              <h3 className="serif" style={{ fontSize: 24, margin: 0 }}>Tóm tắt đơn hàng</h3>

              <div>
                <label htmlFor="cart-promo-input" className="eyebrow" style={{ display: 'block', color: 'var(--stone)', marginBottom: 8 }}>
                  Mã ưu đãi
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    id="cart-promo-input"
                    placeholder="Nhập mã giảm giá..."
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        void applyPromo()
                      }
                    }}
                    style={{ flex: 1, minWidth: 0, height: 42, padding: '0 14px', borderRadius: 8, border: '1px solid var(--line-strong)', background: 'var(--ivory-soft)' }}
                  />
                  <button type="button" className="btn-lux sm" style={{ height: 42, whiteSpace: 'nowrap', flexShrink: 0 }} onClick={() => void applyPromo()}>
                    <Tag size={13} /> Áp dụng
                  </button>
                </div>
                {promoError && <div style={{ fontSize: 13, color: '#991b1b', marginTop: 6 }}>{promoError}</div>}
                {appliedCode && !promoError && <div style={{ fontSize: 13, color: '#166534', marginTop: 6 }}>Đã áp dụng mã {appliedCode}.</div>}
              </div>

              <div style={{ display: 'grid', gap: 10, paddingTop: 12, borderTop: '1px solid var(--line)', fontSize: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="muted">Tạm tính</span>
                  <span className="num">{formatVnd(cartSubtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--champagne-dark)' }}>
                    <span>Ưu đãi ({appliedCode})</span>
                    <span className="num">-{formatVnd(discountAmount)}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="muted">Phí vận chuyển</span>
                  <span className="num">{shippingFee === 0 ? 'Miễn phí' : formatVnd(shippingFee)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 12, borderTop: '1px solid var(--line)', fontSize: 18, fontWeight: 600 }}>
                  <span>Tổng cộng</span>
                  <span className="num">{formatVnd(grandTotal)}</span>
                </div>
              </div>

              <Link to={appliedCode && !promoError ? `/checkout?promo=${encodeURIComponent(appliedCode)}` : '/checkout'} className="btn-lux full">
                Tiến hành thanh toán <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
