import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronDown, Heart, Ruler, ShieldCheck, ShoppingBag, Truck, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { apiRequest, formatVnd } from '../api'
import { ProductCard } from '../components/ProductCard'
import { useStore } from '../context/StoreContext'
import type { Product } from '../types'

export function ProductDetail() {
  const { slug } = useParams()
  const { products, addToCart, wishlist, toggleWishlist } = useStore()

  const cached = products.find((p) => p.slug === slug) ?? null
  const [product, setProduct] = useState<Product | null>(cached)
  const [selectedColorIdx, setSelectedColorIdx] = useState(0)
  const [activeThumbIdx, setActiveThumbIdx] = useState(0)
  const [selectedSize, setSelectedSize] = useState('M')
  const [openAcc, setOpenAcc] = useState<'material' | 'care' | 'shipping'>('material')
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false)

  useEffect(() => {
    if (!slug) return
    let active = true
    apiRequest<Product>(`/api/products/${slug}`)
      .then((data) => {
        if (!active) return
        setProduct(data)
        setSelectedColorIdx(0)
        setActiveThumbIdx(0)
        setSelectedSize(data.sizes[0] ?? 'M')
      })
      .catch(() => {
        if (active && cached) setProduct(cached)
      })
    window.scrollTo({ top: 0, behavior: 'smooth' })
    return () => { active = false }
  }, [slug])

  if (!product) {
    return (
      <div className="page-offset container" style={{ padding: '140px 40px', textAlign: 'center' }}>
        <p className="muted">Đang tải thông tin thiết kế từ NOIRÉ Atelier…</p>
      </div>
    )
  }

  const activeVariant = product.colors[selectedColorIdx] ?? product.colors[0]
  const activeGallery = activeVariant?.gallery?.length ? activeVariant.gallery : [activeVariant?.image ?? product.images[0]]
  const mainImage = activeGallery[activeThumbIdx] ?? activeGallery[0]
  const isWished = wishlist.includes(product.id)

  function handleSelectColor(idx: number) {
    setSelectedColorIdx(idx)
    setActiveThumbIdx(0)
  }

  const related = products.filter((p) => p.id !== product.id && p.category === product.category).slice(0, 4)
  const fallbackRelated = related.length >= 2 ? related : products.filter((p) => p.id !== product.id).slice(0, 4)

  return (
    <div className="page-offset" style={{ paddingBottom: 92 }}>
      <div className="container">
        <div style={{ padding: '20px 0 30px', fontSize: 12, color: 'var(--stone)', letterSpacing: '0.06em' }}>
          <Link to="/">Trang chủ</Link> &nbsp;/&nbsp; <Link to="/shop">Cửa hàng</Link> &nbsp;/&nbsp;{' '}
          <span style={{ color: 'var(--charcoal)' }}>{product.name}</span>
        </div>

        <div className="detail-grid">
          <div>
            <div className="gallery-main">
              <AnimatePresence mode="wait">
                <motion.img
                  key={mainImage}
                  src={mainImage}
                  alt={`${product.name} — ${activeVariant?.name ?? ''}`}
                  initial={{ opacity: 0.25, scale: 1.02 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0.25 }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                />
              </AnimatePresence>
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
              <span className="eyebrow">{product.categoryLabel} · SKU {product.sku}</span>
              <h1 className="detail-title" style={{ marginTop: 8 }}>{product.name}</h1>
              <div className="muted" style={{ fontSize: 14, marginTop: 6 }}>{product.subtitle}</div>
            </div>

            <div className="num" style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
              <span className="detail-price">{formatVnd(product.price)}</span>
              {product.compareAtPrice && (
                <span className="prod-compare" style={{ fontSize: 15 }}>{formatVnd(product.compareAtPrice)}</span>
              )}
            </div>

            <p style={{ margin: 0, color: 'var(--stone)', lineHeight: 1.8 }}>{product.description}</p>

            {/* True Color-Switching Swatches */}
            <div>
              <div className="eyebrow" style={{ color: 'var(--charcoal)', marginBottom: 12 }}>
                Màu sắc: <span style={{ color: 'var(--champagne-dark)' }}>{activeVariant?.name}</span>
              </div>
              <div className="color-ring-list">
                {product.colors.map((c, idx) => (
                  <button
                    key={c.name}
                    type="button"
                    className={`color-ring-item${selectedColorIdx === idx ? ' active' : ''}`}
                    onClick={() => handleSelectColor(idx)}
                  >
                    <span className="color-ring-swatch" style={{ background: c.hex }} />
                    <span>{c.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Size Selector */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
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
                    fontSize: 12.5,
                    color: 'var(--champagne-dark)',
                    textDecoration: 'underline',
                  }}
                >
                  <Ruler size={14} /> Bảng quy đổi kích cỡ
                </button>
              </div>
              <div className="chip-row">
                {product.sizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`size-chip${selectedSize === s ? ' active' : ''}`}
                    onClick={() => setSelectedSize(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ fontSize: 12.5, color: product.stock > 5 ? '#166534' : '#991b1b', fontWeight: 500 }}>
              {product.stock > 0 ? `Sẵn sàng giao từ Atelier (${product.stock} sản phẩm trong kho)` : 'Tạm hết hàng'}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 12 }}>
              <button
                type="button"
                className="btn-lux full"
                disabled={product.stock === 0}
                onClick={() =>
                  addToCart(
                    product.id,
                    selectedSize,
                    activeVariant?.name ?? 'Mặc định',
                    activeVariant?.image ?? product.images[0],
                    1,
                  )
                }
              >
                <ShoppingBag size={16} /> Thêm vào giỏ hàng
              </button>
              <button
                type="button"
                className="btn-lux outline"
                style={{ width: 50, padding: 0 }}
                onClick={() => void toggleWishlist(product.id)}
                aria-label="Lưu yêu thích"
              >
                <Heart size={18} fill={isWished ? 'currentColor' : 'none'} />
              </button>
            </div>

            <div className="detail-trust-row">
              <span className="detail-trust-item">
                <Truck size={16} color="#B49A70" /> Miễn phí vận chuyển toàn quốc
              </span>
              <span className="detail-trust-item">
                <ShieldCheck size={16} color="#B49A70" /> Chỉnh sửa phom dáng miễn phí 30 ngày
              </span>
            </div>

            <div className="accordion">
              <div className="accordion-item">
                <button type="button" className="accordion-btn" onClick={() => setOpenAcc('material')}>
                  <span>Chất liệu &amp; Xuất xứ</span>
                  <ChevronDown size={15} />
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
                <button type="button" className="accordion-btn" onClick={() => setOpenAcc('care')}>
                  <span>Hướng dẫn bảo quản</span>
                  <ChevronDown size={15} />
                </button>
                {openAcc === 'care' && <div className="accordion-body">{product.care}</div>}
              </div>
              <div className="accordion-item">
                <button type="button" className="accordion-btn" onClick={() => setOpenAcc('shipping')}>
                  <span>Vận chuyển &amp; Đổi trả</span>
                  <ChevronDown size={15} />
                </button>
                {openAcc === 'shipping' && (
                  <div className="accordion-body">
                    Giao nhanh 2h nội thành TP.HCM &amp; Hà Nội trong hộp cứng chữ ký NOIRÉ kèm túi vải chống bụi. Đổi size tận nhà trong 30 ngày.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <section style={{ marginTop: 92 }}>
          <div className="section-head">
            <div>
              <span className="eyebrow">You May Also Like</span>
              <h2 className="section-title">Thiết kế tương đồng</h2>
            </div>
          </div>
          <div className="product-grid">
            {fallbackRelated.map((p, i) => (
              <ProductCard key={p.id} product={p} index={i} />
            ))}
          </div>
        </section>
      </div>

      {sizeGuideOpen && (
        <div className="drawer-backdrop modal-center" onClick={() => setSizeGuideOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div>
                <span className="eyebrow">Atelier Fitting Guide</span>
                <h3 className="serif" style={{ fontSize: 28, margin: '4px 0 0' }}>Bảng quy đổi kích cỡ nam</h3>
              </div>
              <button type="button" className="icon-action" onClick={() => setSizeGuideOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="table-card">
              <table className="lux-table">
                <thead>
                  <tr><th>Cỡ</th><th>Chiều cao</th><th>Cân nặng</th><th>Vòng ngực</th></tr>
                </thead>
                <tbody>
                  <tr><td><strong>S (46)</strong></td><td>1m65 – 1m72</td><td>58 – 66 kg</td><td>92 – 96 cm</td></tr>
                  <tr><td><strong>M (48)</strong></td><td>1m70 – 1m77</td><td>66 – 74 kg</td><td>96 – 101 cm</td></tr>
                  <tr><td><strong>L (50)</strong></td><td>1m75 – 1m82</td><td>74 – 82 kg</td><td>101 – 106 cm</td></tr>
                  <tr><td><strong>XL (52)</strong></td><td>1m80 – 1m88</td><td>82 – 92 kg</td><td>106 – 112 cm</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
