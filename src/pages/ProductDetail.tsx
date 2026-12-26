import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronDown, Heart, Ruler, ShieldCheck, ShoppingBag, Truck, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { apiRequest, formatVnd } from '../api'
import { MediaPlaceholder } from '../components/MediaBox'
import { ProductCard } from '../components/ProductCard'
import { useStore } from '../context/StoreContext'
import type { Product } from '../types'

export function ProductDetail() {
  const { slug } = useParams()
  const { products, addToCart, wishlist, toggleWishlist } = useStore()

  const cached = products.find((p) => p.slug === slug) ?? null
  const [product, setProduct] = useState<Product | null>(cached)
  const [loading, setLoading] = useState(!cached)
  const [notFound, setNotFound] = useState(false)
  const [selectedColorIdx, setSelectedColorIdx] = useState(0)
  const [activeThumbIdx, setActiveThumbIdx] = useState(0)
  const [selectedSize, setSelectedSize] = useState(cached?.sizes[0] ?? 'M')
  const [openAcc, setOpenAcc] = useState<'material' | 'care' | 'shipping'>('material')
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false)

  useEffect(() => {
    if (!slug) return
    let active = true
    setNotFound(false)
    setLoading(true)
    apiRequest<Product>(`/api/products/${slug}`)
      .then((data) => {
        if (!active) return
        setProduct(data)
        setSelectedColorIdx(0)
        setActiveThumbIdx(0)
        setSelectedSize(data.sizes[0] ?? 'M')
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
    window.scrollTo({ top: 0, behavior: 'smooth' })
    return () => { active = false }
  }, [slug])

  useEffect(() => {
    if (!sizeGuideOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSizeGuideOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [sizeGuideOpen])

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
      : product.images.filter(Boolean)
  const mainImage = activeGallery[activeThumbIdx] ?? activeGallery[0] ?? ''
  const isWished = wishlist.includes(product.id)
  const isPants = product.category === 'shorts' || product.category === 'trousers'
  const isSuit = product.category === 'suits'

  function handleSelectColor(idx: number) {
    setSelectedColorIdx(idx)
    setActiveThumbIdx(0)
  }

  function handleAddCurrent() {
    if (!product) return
    addToCart(product.id, selectedSize, activeVariant?.name ?? 'Mặc định', activeVariant?.image ?? product.images[0], 1)
  }

  const related = products.filter((p) => p.id !== product.id && p.category === product.category).slice(0, 4)
  const fallbackRelated = related.length >= 2 ? related : products.filter((p) => p.id !== product.id).slice(0, 4)

  return (
    <div className="page-offset page-detail-pad" style={{ paddingBottom: 92 }}>
      <div className="container">
        <nav aria-label="Đường dẫn" style={{ padding: '16px 0 24px', fontSize: 13, color: 'var(--stone)' }}>
          <Link to="/">Trang chủ</Link> &nbsp;/&nbsp; <Link to="/shop">Cửa hàng</Link> &nbsp;/&nbsp;{' '}
          <span style={{ color: 'var(--charcoal)' }}>{product.name}</span>
        </nav>

        <div className="detail-grid">
          <div>
            <div className="gallery-main">
              {mainImage ? (
                <AnimatePresence mode="wait">
                  <motion.img
                    key={mainImage}
                    src={mainImage}
                    alt={`${product.name} — ${activeVariant?.name ?? ''}`}
                    initial={{ opacity: 0.25 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0.25 }}
                    transition={{ duration: 0.28 }}
                  />
                </AnimatePresence>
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
              <h1 className="detail-title" style={{ marginTop: 8 }}>{product.name}</h1>
              <div className="muted" style={{ fontSize: 14, marginTop: 6 }}>{product.subtitle}</div>
            </div>

            <div className="num" style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
              <span className="detail-price">{formatVnd(product.price)}</span>
              {product.compareAtPrice && (
                <span className="prod-compare" style={{ fontSize: 15 }}>{formatVnd(product.compareAtPrice)}</span>
              )}
            </div>

            <p style={{ margin: 0, color: 'var(--stone)', lineHeight: 1.75 }}>{product.description}</p>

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
                    fontSize: 13,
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

            <div style={{ fontSize: 13, color: product.stock > 5 ? '#166534' : '#991b1b', fontWeight: 500 }}>
              {product.stock > 0 ? `Còn ${product.stock} sản phẩm sẵn sàng giao hàng` : 'Tạm hết hàng'}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 12 }}>
              <button type="button" className="btn-lux full" disabled={product.stock === 0} onClick={handleAddCurrent}>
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
                <Truck size={16} color="#785f36" /> Miễn phí giao hàng đơn từ 2 triệu
              </span>
              <span className="detail-trust-item">
                <ShieldCheck size={16} color="#785f36" /> Đổi size &amp; chỉnh phom 30 ngày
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
                    Giao nhanh nội thành TP. Quảng Ngãi và chuyển phát nhanh toàn quốc trong hộp cứng kèm túi vải bảo quản. Hỗ trợ đổi size trong 30 ngày.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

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
      </div>

      {/* Mobile Sticky Add-to-Cart Bar */}
      <div className="mobile-sticky-atc">
        <div>
          <div style={{ fontSize: 12, color: 'var(--stone)' }}>Cỡ {selectedSize} · {activeVariant?.name}</div>
          <strong className="num" style={{ fontSize: 16 }}>{formatVnd(product.price)}</strong>
        </div>
        <button type="button" className="btn-lux sm" disabled={product.stock === 0} onClick={handleAddCurrent}>
          <ShoppingBag size={14} /> Thêm vào giỏ
        </button>
      </div>

      {sizeGuideOpen && (
        <div className="drawer-backdrop modal-center" onClick={() => setSizeGuideOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Bảng quy đổi kích cỡ" className="modal-card" onClick={(e) => e.stopPropagation()}>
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
