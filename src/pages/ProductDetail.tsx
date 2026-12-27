import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bell, ChevronDown, Heart, Minus, Plus, Ruler, Scale, ShieldCheck, ShoppingBag, Star, Truck, X, ZoomIn } from 'lucide-react'
import { apiRequest, formatVnd } from '../api'
import { CompleteTheLook } from '../components/CompleteTheLook'
import { MediaPlaceholder } from '../components/MediaBox'
import { ProductCard } from '../components/ProductCard'
import { ProductReviews } from '../components/ProductReviews'
import { ProductSizeAdvisor } from '../components/ProductSizeAdvisor'
import { useStore } from '../context/StoreContext'
import type { Product } from '../types'
import { getColorTotalStock, getProductVariantStock, pickFirstInStockSize } from '../utils/inventory'
import { getRecentlyViewedIds, recordRecentlyViewed } from '../utils/recentlyViewed'
import { useFocusTrap } from '../utils/useFocusTrap'

export function ProductDetail() {
  const { slug } = useParams()
  const { products, currentUser, addToCart, wishlist, toggleWishlist, compareIds, toggleCompare, notify } = useStore()

  const cached = products.find((p) => p.slug === slug) ?? null
  const [product, setProduct] = useState<Product | null>(cached)
  const [loading, setLoading] = useState(!cached)
  const [notFound, setNotFound] = useState(false)
  const [selectedColorIdx, setSelectedColorIdx] = useState(0)
  const [activeThumbIdx, setActiveThumbIdx] = useState(0)
  const [selectedSize, setSelectedSize] = useState(cached?.sizes[0] ?? 'M')
  const [qty, setQty] = useState(1)
  const [openAcc, setOpenAcc] = useState<'material' | 'care' | 'shipping' | null>('material')
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false)
  const [zoomOpen, setZoomOpen] = useState(false)
  const [restockEmail, setRestockEmail] = useState(currentUser?.email ?? '')
  const [restockSubmitting, setRestockSubmitting] = useState(false)
  const [restockDoneKey, setRestockDoneKey] = useState<string | null>(null)
  const [recentIds, setRecentIds] = useState<string[]>(() => getRecentlyViewedIds())

  useEffect(() => {
    if (product?.id) {
      setRecentIds(recordRecentlyViewed(product.id))
    }
  }, [product?.id])

  useEffect(() => {
    if (currentUser?.email) {
      setRestockEmail((prev) => prev || currentUser.email)
    }
  }, [currentUser?.email])

  const sizeModalRef = useRef<HTMLDivElement>(null)
  const zoomModalRef = useRef<HTMLDivElement>(null)
  useFocusTrap(sizeModalRef, sizeGuideOpen)
  useFocusTrap(zoomModalRef, zoomOpen)

  // Immediately hydrate from cached catalog on slug change so navigating related products never flashes blank
  useEffect(() => {
    if (!slug) return
    let active = true
    setNotFound(false)
    setSelectedColorIdx(0)
    setActiveThumbIdx(0)
    setQty(1)
    setZoomOpen(false)

    const hit = products.find((p) => p.slug === slug) ?? null
    if (hit) {
      setProduct(hit)
      setSelectedSize(pickFirstInStockSize(hit, hit.colors[0]?.name ?? '', hit.sizes[0]))
      setLoading(false)
      document.title = `${hit.name} | NOIRÉ Men's Atelier`
    } else {
      setLoading(true)
    }

    apiRequest<Product>(`/api/products/${encodeURIComponent(slug)}`)
      .then((data) => {
        if (!active) return
        setProduct(data)
        setSelectedSize((prev) => pickFirstInStockSize(data, data.colors[0]?.name ?? '', prev))
        document.title = `${data.name} | NOIRÉ Men's Atelier`
      })
      .catch(() => {
        if (!active) return
        setProduct(null)
        setNotFound(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    window.scrollTo({ top: 0 })
    return () => { active = false }
  }, [slug])

  useEffect(() => {
    if (!sizeGuideOpen && !zoomOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSizeGuideOpen(false)
        setZoomOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [sizeGuideOpen, zoomOpen])

  if (notFound) {
    return (
      <div className="page-offset container" style={{ padding: '120px 24px', textAlign: 'center' }}>
        <div className="panel-box" style={{ maxWidth: 520, margin: '0 auto', padding: '48px 32px' }}>
          <span className="eyebrow">404 · Không tìm thấy sản phẩm</span>
          <h1 className="serif" style={{ fontSize: 34, margin: '10px 0 12px' }}>Thiết kế không tồn tại</h1>
          <p className="muted" style={{ marginBottom: 24 }}>
            Sản phẩm bạn tìm có thể đã ngừng kinh doanh hoặc đường dẫn không chính xác.
          </p>
          <Link to="/shop" className="btn-lux">Quay lại cửa hàng</Link>
        </div>
      </div>
    )
  }

  if (loading && !product) {
    return (
      <div className="page-offset container" style={{ padding: '140px 24px', textAlign: 'center' }}>
        <p className="muted">Đang tải thông tin sản phẩm…</p>
      </div>
    )
  }

  if (!product) return null

  const activeVariant = product.colors[selectedColorIdx] ?? product.colors[0]
  const activeGallery = activeVariant?.gallery?.length
    ? activeVariant.gallery.filter(Boolean)
    : activeVariant?.image
      ? [activeVariant.image]
      : []
  const mainImage = activeGallery[activeThumbIdx] ?? activeGallery[0] ?? ''
  const isWished = wishlist.includes(product.id)
  const isPants = product.category === 'shorts' || product.category === 'trousers'
  const isSuit = product.category === 'suits'
  const activeColorName = activeVariant?.name ?? 'Mặc định'
  const variantStock = getProductVariantStock(product, activeColorName, selectedSize)
  const maxQty = Math.max(1, variantStock)

  function handleSelectColor(idx: number) {
    setSelectedColorIdx(idx)
    setActiveThumbIdx(0)
    if (!product) return
    const nextColor = product.colors[idx]?.name ?? ''
    const nextSize = pickFirstInStockSize(product, nextColor, selectedSize)
    setSelectedSize(nextSize)
    const nextStock = getProductVariantStock(product, nextColor, nextSize)
    setQty((q) => Math.min(q, Math.max(1, nextStock)))
  }

  function handleSelectSize(sz: string) {
    setSelectedSize(sz)
    if (!product) return
    const nextStock = getProductVariantStock(product, activeColorName, sz)
    setQty((q) => Math.min(q, Math.max(1, nextStock)))
  }

  function handleAddCurrent() {
    if (!product || variantStock <= 0) return
    addToCart(product.id, selectedSize, activeColorName, activeVariant?.image || '', Math.min(qty, variantStock))
  }

  async function handleRestockSubscribe(e: FormEvent) {
    e.preventDefault()
    if (!product || !restockEmail.trim()) return
    setRestockSubmitting(true)
    try {
      const res = await apiRequest<{ message: string }>(`/api/products/${encodeURIComponent(product.id)}/restock-alert`, {
        method: 'POST',
        body: JSON.stringify({
          color: activeColorName,
          size: selectedSize,
          email: restockEmail.trim(),
        }),
      })
      setRestockDoneKey(`${product.id}__${activeColorName}__${selectedSize}`)
      notify(res.message, 'gold')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể đăng ký thông báo có hàng.', 'error')
    } finally {
      setRestockSubmitting(false)
    }
  }

  const related = products.filter((p) => p.id !== product.id && p.category === product.category).slice(0, 4)
  const fallbackRelated = related.length >= 2 ? related : products.filter((p) => p.id !== product.id).slice(0, 4)
  const recentlyViewed = recentIds
    .filter((id) => id !== product.id)
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p))
    .slice(0, 4)

  return (
    <div className="page-offset page-detail-pad" style={{ paddingBottom: 92 }}>
      <div className="container">
        <nav aria-label="Đường dẫn" style={{ padding: '8px 0 18px', fontSize: 13, color: 'var(--stone)' }}>
          <Link to="/">Trang chủ</Link> &nbsp;/&nbsp; <Link to="/shop">Cửa hàng</Link> &nbsp;/&nbsp;{' '}
          <span style={{ color: 'var(--charcoal)' }}>{product.name}</span>
        </nav>

        <div className="detail-grid">
          <div>
            <div className="gallery-main">
              {mainImage ? (
                <>
                  <img
                    src={mainImage}
                    alt={`${product.name} — ${activeVariant?.name ?? ''}`}
                    style={{ cursor: 'zoom-in' }}
                    onClick={() => setZoomOpen(true)}
                  />
                  <button
                    type="button"
                    className="gallery-zoom-btn"
                    onClick={() => setZoomOpen(true)}
                    aria-label="Phóng to hình ảnh"
                    title="Phóng to hình ảnh"
                  >
                    <ZoomIn size={16} />
                  </button>
                </>
              ) : (
                <MediaPlaceholder />
              )}
              {activeVariant && (
                <div className="gallery-color-pill">
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: activeVariant.hex,
                      border: '1px solid rgba(255,255,255,0.65)',
                    }}
                  />
                  <span>Màu đang xem: {activeVariant.name}</span>
                </div>
              )}
            </div>

            {activeGallery.length > 1 && (
              <div className="gallery-thumbs">
                {activeGallery.map((img, i) => (
                  <button
                    key={img + i}
                    type="button"
                    className={`gallery-thumb${activeThumbIdx === i ? ' active' : ''}`}
                    onClick={() => setActiveThumbIdx(i)}
                  >
                    <img src={img} alt={`${product.name} góc ${i + 1}`} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="detail-sticky">
            <div>
              <span className="eyebrow">{product.categoryLabel} · {product.sku}</span>
              <h1 className="detail-title" style={{ marginTop: 6 }}>{product.name}</h1>
              <div className="muted" style={{ fontSize: 14, marginTop: 4 }}>{product.subtitle}</div>
              {(product.reviewCount ?? 0) > 0 && (
                <a
                  href="#product-reviews"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: 13, color: 'var(--charcoal)' }}
                >
                  <Star size={14} fill="#B49A70" color="#B49A70" />
                  <strong className="num">{(product.ratingAvg ?? 0).toFixed(1)}</strong>
                  <span className="muted">({product.reviewCount} đánh giá đã mua)</span>
                </a>
              )}
            </div>

            <div className="num" style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
              <span className="detail-price">{formatVnd(product.price)}</span>
              {product.compareAtPrice && (
                <span className="prod-compare" style={{ fontSize: 15 }}>{formatVnd(product.compareAtPrice)}</span>
              )}
            </div>

            <p style={{ margin: 0, color: 'var(--stone)', lineHeight: 1.7 }}>{product.description}</p>

            <div>
              <div className="eyebrow" style={{ color: 'var(--charcoal)', marginBottom: 10 }}>
                Màu sắc: <span style={{ color: 'var(--champagne-dark)' }}>{activeVariant?.name}</span>
              </div>
              <div className="color-ring-list">
                {product.colors.map((c, idx) => {
                  const colorTotal = getColorTotalStock(product, c.name)
                  return (
                    <button
                      key={c.name}
                      type="button"
                      className={`color-ring-item${selectedColorIdx === idx ? ' active' : ''}`}
                      style={colorTotal === 0 ? { opacity: 0.55 } : undefined}
                      onClick={() => handleSelectColor(idx)}
                    >
                      <span className="color-ring-swatch" style={{ background: c.hex }} />
                      <span>{c.name}{colorTotal === 0 ? ' (Hết)' : ''}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span className="eyebrow" style={{ color: 'var(--charcoal)' }}>
                  Kích cỡ: <span style={{ color: 'var(--champagne-dark)' }}>{selectedSize}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen(true)}
                  style={{
                    border: 0,
                    background: 'transparent',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    color: 'var(--champagne-dark)',
                    textDecoration: 'underline',
                  }}
                >
                  <Ruler size={14} /> Bảng quy đổi kích cỡ
                </button>
              </div>
              <div className="chip-row">
                {product.sizes.map((s) => {
                  const szStock = getProductVariantStock(product, activeColorName, s)
                  const soldOut = szStock <= 0
                  return (
                    <button
                      key={s}
                      type="button"
                      className={`size-chip${selectedSize === s ? ' active' : ''}`}
                      title={soldOut ? `Tạm hết hàng cỡ ${s} (${activeColorName}) — bấm để nhận thông báo khi có hàng lại` : `Còn ${szStock} sản phẩm`}
                      style={
                        soldOut
                          ? { opacity: selectedSize === s ? 0.85 : 0.48, textDecoration: 'line-through' }
                          : undefined
                      }
                      onClick={() => handleSelectSize(s)}
                    >
                      {s}
                    </button>
                  )
                })}
              </div>
              <ProductSizeAdvisor
                product={product}
                activeColorName={activeColorName}
                selectedSize={selectedSize}
                onSelectSize={handleSelectSize}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ fontSize: 13, color: variantStock > 2 ? '#166534' : variantStock > 0 ? '#92400e' : '#991b1b', fontWeight: 500 }}>
                {variantStock > 0
                  ? `Còn ${variantStock} sản phẩm (${activeColorName} · cỡ ${selectedSize})`
                  : `Tạm hết hàng cho màu ${activeColorName} · cỡ ${selectedSize}`}
              </div>
              {variantStock > 0 && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <span className="muted" style={{ fontSize: 12.5 }}>Số lượng</span>
                  <div className="qty-box">
                    <button
                      type="button"
                      disabled={qty <= 1}
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      aria-label="Giảm số lượng"
                    >
                      <Minus size={13} />
                    </button>
                    <span className="num">{Math.min(qty, maxQty)}</span>
                    <button
                      type="button"
                      disabled={qty >= maxQty}
                      onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                      aria-label="Tăng số lượng"
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 10 }}>
              <button type="button" className="btn-lux full" disabled={variantStock <= 0} onClick={handleAddCurrent}>
                <ShoppingBag size={16} /> {variantStock <= 0 ? 'Tạm hết cỡ này' : 'Thêm vào giỏ hàng'}
              </button>
              <button
                type="button"
                className="btn-lux outline"
                style={{ width: 50, padding: 0 }}
                onClick={() => void toggleWishlist(product.id)}
                aria-label="Lưu yêu thích"
                title="Lưu yêu thích"
              >
                <Heart size={18} fill={isWished ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                className="btn-lux outline"
                style={{
                  width: 50,
                  padding: 0,
                  borderColor: compareIds.includes(product.id) ? 'var(--champagne)' : undefined,
                  background: compareIds.includes(product.id) ? 'rgba(180,154,112,0.14)' : undefined,
                  color: compareIds.includes(product.id) ? 'var(--champagne-dark)' : undefined,
                }}
                onClick={() => toggleCompare(product.id)}
                aria-label={compareIds.includes(product.id) ? 'Bỏ khỏi bảng so sánh' : 'Thêm vào bảng so sánh'}
                title={compareIds.includes(product.id) ? 'Đang so sánh (bấm để bỏ)' : 'So sánh chất liệu, giá & kích cỡ'}
              >
                <Scale size={17} />
              </button>
            </div>

            {variantStock <= 0 && (
              <form
                onSubmit={(e) => void handleRestockSubscribe(e)}
                style={{
                  padding: '14px 16px',
                  borderRadius: 12,
                  background: 'var(--ivory-soft)',
                  border: '1px solid var(--line-strong)',
                  display: 'grid',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 600 }}>
                  <Bell size={15} color="#785f36" />
                  <span>Nhận email ngay khi có hàng lại ({activeColorName} · Cỡ {selectedSize})</span>
                </div>
                {restockDoneKey === `${product.id}__${activeColorName}__${selectedSize}` ? (
                  <div style={{ fontSize: 13, color: '#166534' }}>
                    Đã đăng ký! Hệ thống sẽ tự động gửi email tới <strong>{restockEmail}</strong> ngay khi phiên bản này được nhập lại kho.
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                      type="email"
                      required
                      value={restockEmail}
                      onChange={(e) => setRestockEmail(e.target.value)}
                      placeholder="Nhập email của bạn..."
                      aria-label="Email nhận thông báo có hàng lại"
                      style={{ flex: 1, minWidth: 180, height: 40, padding: '0 12px', borderRadius: 8, border: '1px solid var(--line-strong)', background: '#fff' }}
                    />
                    <button type="submit" className="btn-lux sm" disabled={restockSubmitting} style={{ height: 40 }}>
                      {restockSubmitting ? 'Đang lưu…' : 'Báo khi có hàng'}
                    </button>
                  </div>
                )}
              </form>
            )}

            <div className="detail-trust-row">
              <span className="detail-trust-item">
                <Truck size={16} color="#785f36" /> Miễn phí giao hàng đơn từ 2 triệu
              </span>
              <span className="detail-trust-item">
                <ShieldCheck size={16} color="#785f36" /> Đổi size &amp; chỉnh phom 30 ngày
              </span>
            </div>

            <div className="accordion">
              <div className="accordion-item">
                <button
                  type="button"
                  className="accordion-btn"
                  aria-expanded={openAcc === 'material'}
                  onClick={() => setOpenAcc(openAcc === 'material' ? null : 'material')}
                >
                  <span>Chất liệu &amp; Xuất xứ</span>
                  <ChevronDown size={15} style={{ transform: openAcc === 'material' ? 'rotate(180deg)' : 'none', transition: 'transform 180ms' }} />
                </button>
                {openAcc === 'material' && (
                  <div className="accordion-body">
                    <strong>Chất liệu:</strong> {product.material}
                    <br />
                    <strong>Chế tác:</strong> {product.origin}
                  </div>
                )}
              </div>
              <div className="accordion-item">
                <button
                  type="button"
                  className="accordion-btn"
                  aria-expanded={openAcc === 'care'}
                  onClick={() => setOpenAcc(openAcc === 'care' ? null : 'care')}
                >
                  <span>Hướng dẫn bảo quản</span>
                  <ChevronDown size={15} style={{ transform: openAcc === 'care' ? 'rotate(180deg)' : 'none', transition: 'transform 180ms' }} />
                </button>
                {openAcc === 'care' && <div className="accordion-body">{product.care}</div>}
              </div>
              <div className="accordion-item">
                <button
                  type="button"
                  className="accordion-btn"
                  aria-expanded={openAcc === 'shipping'}
                  onClick={() => setOpenAcc(openAcc === 'shipping' ? null : 'shipping')}
                >
                  <span>Vận chuyển &amp; Đổi trả</span>
                  <ChevronDown size={15} style={{ transform: openAcc === 'shipping' ? 'rotate(180deg)' : 'none', transition: 'transform 180ms' }} />
                </button>
                {openAcc === 'shipping' && (
                  <div className="accordion-body">
                    Giao nhanh nội thành TP. Quảng Ngãi và chuyển phát nhanh toàn quốc trong hộp cứng kèm túi vải bảo quản. Hỗ trợ đổi size trong 30 ngày.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <CompleteTheLook
          currentProduct={product}
          currentColorName={activeColorName}
          currentSize={selectedSize}
          currentImage={mainImage || activeVariant?.image || ''}
        />

        <ProductReviews
          productId={product.id}
          productSlug={product.slug}
          onSummaryChange={(avg, count) => {
            setProduct((prev) => (prev && (prev.ratingAvg !== avg || prev.reviewCount !== count) ? { ...prev, ratingAvg: avg, reviewCount: count } : prev))
          }}
        />

        <section style={{ marginTop: 84 }}>
          <div className="section-head">
            <h2 className="section-title">Thiết kế tương đồng</h2>
          </div>
          <div className="product-grid">
            {fallbackRelated.map((p, i) => (
              <ProductCard key={p.id} product={p} index={i} />
            ))}
          </div>
        </section>

        {recentlyViewed.length > 0 && (
          <section style={{ marginTop: 72, paddingTop: 52, borderTop: '1px solid var(--line)' }}>
            <div className="section-head" style={{ marginBottom: 24 }}>
              <div>
                <span className="eyebrow">Lịch sử duyệt xem</span>
                <h2 className="section-title" style={{ marginTop: 4 }}>Sản phẩm bạn vừa xem</h2>
              </div>
            </div>
            <div className="product-grid">
              {recentlyViewed.map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Mobile Sticky Add-to-Cart Bar */}
      <div className="mobile-sticky-atc">
        <div>
          <div style={{ fontSize: 12, color: 'var(--stone)' }}>Cỡ {selectedSize} · {activeVariant?.name}</div>
          <strong className="num" style={{ fontSize: 16 }}>{formatVnd(product.price)}</strong>
        </div>
        <button type="button" className="btn-lux sm" disabled={variantStock <= 0} onClick={handleAddCurrent}>
          <ShoppingBag size={14} /> {variantStock <= 0 ? 'Hết cỡ này' : 'Thêm vào giỏ'}
        </button>
      </div>

      {/* Full-Size Image Lightbox Zoom */}
      {zoomOpen && mainImage && (
        <div className="drawer-backdrop modal-center" onClick={() => setZoomOpen(false)}>
          <div
            ref={zoomModalRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Ảnh phóng to ${product.name}`}
            style={{ position: 'relative', maxWidth: 'min(900px, 94vw)', maxHeight: '90vh' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="icon-action"
              onClick={() => setZoomOpen(false)}
              aria-label="Đóng ảnh phóng to"
              style={{
                position: 'absolute',
                top: 12,
                right: 12,
                background: 'rgba(17,17,17,0.78)',
                color: '#ffffff',
                zIndex: 2,
              }}
            >
              <X size={20} />
            </button>
            <img
              src={mainImage}
              alt={`${product.name} — ${activeVariant?.name ?? ''}`}
              style={{ maxWidth: '100%', maxHeight: '88vh', borderRadius: 14, objectFit: 'contain', background: '#141312' }}
            />
          </div>
        </div>
      )}

      {sizeGuideOpen && (
        <div className="drawer-backdrop modal-center" onClick={() => setSizeGuideOpen(false)}>
          <div ref={sizeModalRef} role="dialog" aria-modal="true" aria-label="Bảng quy đổi kích cỡ" className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div>
                <span className="eyebrow">Hướng dẫn chọn cỡ</span>
                <h3 className="serif" style={{ fontSize: 26, margin: '4px 0 0' }}>
                  {isPants ? 'Bảng size Quần nam (29 – 34)' : isSuit ? 'Bảng size Suit & Vest (EU 46 – 52)' : 'Bảng size Áo nam (S – XL)'}
                </h3>
              </div>
              <button type="button" className="icon-action" onClick={() => setSizeGuideOpen(false)} aria-label="Đóng bảng size">
                <X size={20} />
              </button>
            </div>
            <div className="table-card">
              {isPants ? (
                <table className="lux-table">
                  <thead>
                    <tr><th>Size</th><th>Vòng eo (cm)</th><th>Cân nặng</th><th>Chiều cao</th></tr>
                  </thead>
                  <tbody>
                    <tr><td><strong>29</strong></td><td>74 – 77</td><td>56 – 63 kg</td><td>1m64 – 1m72</td></tr>
                    <tr><td><strong>30</strong></td><td>77 – 80</td><td>63 – 69 kg</td><td>1m68 – 1m75</td></tr>
                    <tr><td><strong>31</strong></td><td>80 – 83</td><td>69 – 74 kg</td><td>1m70 – 1m78</td></tr>
                    <tr><td><strong>32</strong></td><td>83 – 86</td><td>74 – 80 kg</td><td>1m74 – 1m82</td></tr>
                    <tr><td><strong>34</strong></td><td>88 – 92</td><td>82 – 90 kg</td><td>1m78 – 1m88</td></tr>
                  </tbody>
                </table>
              ) : (
                <table className="lux-table">
                  <thead>
                    <tr><th>{isSuit ? 'Cỡ EU' : 'Cỡ'}</th><th>Chiều cao</th><th>Cân nặng</th><th>Vòng ngực</th></tr>
                  </thead>
                  <tbody>
                    <tr><td><strong>{isSuit ? '46' : 'S'}</strong></td><td>1m65 – 1m72</td><td>58 – 66 kg</td><td>92 – 96 cm</td></tr>
                    <tr><td><strong>{isSuit ? '48' : 'M'}</strong></td><td>1m70 – 1m77</td><td>66 – 74 kg</td><td>96 – 101 cm</td></tr>
                    <tr><td><strong>{isSuit ? '50' : 'L'}</strong></td><td>1m75 – 1m82</td><td>74 – 82 kg</td><td>101 – 106 cm</td></tr>
                    <tr><td><strong>{isSuit ? '52' : 'XL'}</strong></td><td>1m80 – 1m88</td><td>82 – 92 kg</td><td>106 – 112 cm</td></tr>
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
