import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, ShoppingBag, Sparkles } from 'lucide-react'
import { motion } from 'framer-motion'
import { apiRequest, formatVnd } from '../api'
import { ProductCard } from '../components/ProductCard'
import { useStore } from '../context/StoreContext'

const MARQUEE_ITEMS = [
  'Biella Virgin Wool',
  'Half-Canvas Tailoring',
  'Cashmere 2-Ply Nguyên Bản',
  'Giao nhanh 2H Nội Thành',
  'Chỉnh sửa phom miễn phí 30 ngày',
  '100% Thời trang nam may đo',
]

function computeSmartSize(height: number, weight: number, fit: 'slim' | 'regular' | 'relaxed') {
  const score = (height - 165) * 0.45 + (weight - 58) * 0.85 + (fit === 'relaxed' ? 6 : fit === 'slim' ? -4 : 0)
  if (score < 11) return { size: 'S', eu: '46', note: 'Phom gọn gàng, ôm vai vừa vặn cho dáng người thanh mảnh.' }
  if (score < 23) return { size: 'M', eu: '48', note: 'Tỷ lệ cân đối chuẩn mẫu Atelier, dễ phối sơ mi hoặc len cổ lọ.' }
  if (score < 35) return { size: 'L', eu: '50', note: 'Bờ vai đứng phom nam tính, thoải mái khi di chuyển cả ngày.' }
  return { size: 'XL', eu: '52', note: 'Không gian ngực và vai rộng rãi, giữ trọn nét sang trọng lịch lãm.' }
}

export function Home() {
  const { products, categories, addToCart, notify } = useStore()
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [activeHotspot, setActiveHotspot] = useState(0)

  // Smart Fit Finder state
  const [height, setHeight] = useState(175)
  const [weight, setWeight] = useState(70)
  const [fitPref, setFitPref] = useState<'slim' | 'regular' | 'relaxed'>('regular')

  const heroProduct = products.find((p) => p.sku === 'NR-SU-01') ?? products[0]
  const newCollection = products.filter((p) => p.isNew).slice(0, 4)
  const bestSellers = [...products].sort((a, b) => b.soldCount - a.soldCount).slice(0, 4)

  // Shop The Look items linked to real DB products
  const lookProducts = [
    { sku: 'NR-LS-02', label: '01', top: '38%', left: '48%', role: 'Áo tay dài · Len Cashmere' },
    { sku: 'NR-TR-01', label: '02', top: '74%', left: '52%', role: 'Quần dài · Quần âu cạp cao' },
    { sku: 'NR-SU-02', label: '03', top: '48%', left: '68%', role: 'Suit & Vest · Blazer Len Ý' },
  ]
    .map((h) => ({ ...h, product: products.find((p) => p.sku === h.sku) }))
    .filter((h): h is typeof h & { product: NonNullable<typeof h.product> } => Boolean(h.product))

  const fitResult = computeSmartSize(height, weight, fitPref)

  async function handleSubscribe(e: FormEvent) {
    e.preventDefault()
    if (!email.trim()) return
    setSubmitting(true)
    try {
      const res = await apiRequest<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email }),
      })
      notify(res.message, 'gold')
      setEmail('')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể đăng ký.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      {/* 1. Full-Screen Architectural Hero + Floating Glass Spotlight */}
      <section className="hero">
        <div className="hero-media">
          <img src="/images/hero-smoking.jpg" alt="NOIRÉ Men's Atelier — AW26 Collection" />
        </div>
        <div className="hero-scrim" />

        <div className="container hero-content">
          <motion.div
            className="hero-copy"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="eyebrow" style={{ color: 'var(--champagne)' }}>
              AW26 Menswear Atelier · The Smoking
            </div>
            <h1 className="hero-title">
              Timeless. <em>Refined.</em>
              <br />
              Essential.
            </h1>
            <p className="hero-desc">
              Thời trang nam may đo hiện đại — chỉ tập trung vào trang phục chuẩn phom từ len virgin Biella, cashmere 2-ply
              và cotton Ai Cập thượng hạng.
            </p>
            <div className="hero-cta-row">
              <Link to="/shop" className="btn-lux champagne">
                Khám phá bộ sưu tập <ArrowRight size={15} />
              </Link>
              <a href="#smart-fit" className="btn-lux outline-light">
                <Sparkles size={14} /> Đo Size Thông Minh
              </a>
            </div>
          </motion.div>

          {heroProduct && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.25 }}
            >
              <Link to={`/product/${heroProduct.slug}`} className="hero-spotlight">
                <img src={heroProduct.colors[0]?.image ?? '/images/hero-smoking.jpg'} alt={heroProduct.name} />
                <div style={{ display: 'grid', gap: 4 }}>
                  <span style={{ fontSize: 10, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--champagne)' }}>
                    Featured Look
                  </span>
                  <strong style={{ fontSize: 14, lineHeight: 1.3 }}>{heroProduct.name}</strong>
                  <span className="num" style={{ fontSize: 13, color: 'rgba(245,242,236,0.8)' }}>
                    {formatVnd(heroProduct.price)}
                  </span>
                </div>
                <ArrowUpRight size={18} color="#B49A70" style={{ marginLeft: 'auto', flexShrink: 0 }} />
              </Link>
            </motion.div>
          )}
        </div>
      </section>

      {/* 2. Infinite Sleek Craftsmanship Marquee */}
      <div className="marquee-band" aria-hidden="true">
        <div className="marquee-track">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((text, idx) => (
            <span className="marquee-item" key={idx}>
              <span className="marquee-dot" />
              {text}
            </span>
          ))}
        </div>
      </div>

      {/* 3. New Collection (Live Interactive Color Switching on Cards) */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">01 · New Arrivals</span>
              <h2 className="section-title">Tuyệt tác mới ra mắt</h2>
            </div>
            <Link to="/collections" className="section-link">
              Xem Lookbook mới <ArrowRight size={14} />
            </Link>
          </div>
          <div className="product-grid">
            {newCollection.map((p, idx) => (
              <ProductCard key={p.id} product={p} index={idx} />
            ))}
          </div>
        </div>
      </section>

      {/* 4. Asymmetric 2026 Bento Grid — 4 Pure Clothing Categories */}
      <section className="section section-white">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">02 · Wardrobe Architecture</span>
              <h2 className="section-title">Tủ đồ quý ông hiện đại</h2>
            </div>
            <Link to="/shop" className="section-link">
              Tất cả trang phục <ArrowRight size={14} />
            </Link>
          </div>

          <div className="bento-cats" style={{ gridTemplateRows: '260px 260px 260px' }}>
            {categories.map((cat, idx) => (
              <Link
                key={cat.slug}
                to={`/shop?category=${cat.slug}`}
                className={`bento-card${idx === 0 ? ' tall' : idx === 5 ? ' wide' : ''}`}
              >
                <img src={cat.image} alt={cat.name} loading="lazy" />
                <div className="bento-body">
                  <div>
                    <h3>{cat.name}</h3>
                    <p>{cat.tagline}</p>
                  </div>
                  <span className="bento-arrow">
                    <ArrowUpRight size={17} />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Interactive "Shop The Look" Hotspots */}
      {lookProducts.length > 0 && (
        <section className="section">
          <div className="container">
            <div className="look-grid">
              <div className="look-stage">
                <img src="/images/prod-knit.jpg" alt="NOIRÉ Autumn Layering Lookbook" loading="lazy" />
                {lookProducts.map((item, idx) => (
                  <button
                    key={item.sku}
                    type="button"
                    className={`hotspot${activeHotspot === idx ? ' active' : ''}`}
                    style={{ top: item.top, left: item.left }}
                    onClick={() => setActiveHotspot(idx)}
                    aria-label={`Xem ${item.product.name}`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div>
                <span className="eyebrow">03 · Interactive Lookbook</span>
                <h2 className="section-title">Shop The Look</h2>
                <p className="muted" style={{ marginTop: 10 }}>
                  Nhấn vào các điểm đánh số trên ảnh để khám phá công thức phối đồ tối giản của NOIRÉ và thêm thẳng từng món vào túi.
                </p>

                <div className="look-list">
                  {lookProducts.map((item, idx) => {
                    const p = item.product
                    const v = p.colors[0]
                    return (
                      <div
                        key={p.id}
                        className={`look-item${activeHotspot === idx ? ' active' : ''}`}
                        onClick={() => setActiveHotspot(idx)}
                      >
                        <img src={v?.image ?? p.images[0]} alt={p.name} />
                        <div>
                          <div className="eyebrow" style={{ fontSize: 10 }}>{item.label} · {item.role}</div>
                          <Link to={`/product/${p.slug}`} className="serif" style={{ fontSize: 18, fontWeight: 600, display: 'block', marginTop: 2 }}>
                            {p.name}
                          </Link>
                          <div className="num" style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>{formatVnd(p.price)}</div>
                        </div>
                        <button
                          type="button"
                          className="btn-lux sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            addToCart(p.id, 'M', v?.name ?? 'Mặc định', v?.image ?? p.images[0], 1)
                          }}
                        >
                          <ShoppingBag size={13} /> Thêm
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 6. Best Sellers */}
      <section className="section section-white">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">04 · Best Sellers</span>
              <h2 className="section-title">Thiết kế bán chạy nhất</h2>
            </div>
            <Link to="/shop?sort=best" className="section-link">
              Xem thêm <ArrowRight size={14} />
            </Link>
          </div>
          <div className="product-grid">
            {bestSellers.map((p, idx) => (
              <ProductCard key={p.id} product={p} index={idx} />
            ))}
          </div>
        </div>
      </section>

      {/* 7. Smart Fit & Size Finder (2026 Interactive Fashion Tech) */}
      <section className="section" id="smart-fit">
        <div className="container">
          <div className="fit-lab">
            <div>
              <span className="eyebrow" style={{ color: 'var(--champagne)' }}>05 · Smart Fit Assistant</span>
              <h2 className="section-title" style={{ color: '#fff', marginBottom: 12 }}>
                Tìm size chuẩn theo dáng người
              </h2>
              <p style={{ color: 'rgba(245,242,236,0.72)', marginBottom: 28, maxWidth: 460 }}>
                Điều chỉnh chiều cao, cân nặng và sở thích phom dáng — thuật toán tỷ lệ may đo Atelier sẽ gợi ý cỡ chuẩn xác trong tích tắc.
              </p>

              <div className="fit-slider-row">
                <div className="fit-slider-head">
                  <span>Chiều cao</span>
                  <strong className="num">{height} cm</strong>
                </div>
                <input
                  type="range"
                  min={160}
                  max={192}
                  value={height}
                  onChange={(e) => setHeight(Number(e.target.value))}
                  className="fit-range"
                />
              </div>

              <div className="fit-slider-row">
                <div className="fit-slider-head">
                  <span>Cân nặng</span>
                  <strong className="num">{weight} kg</strong>
                </div>
                <input
                  type="range"
                  min={52}
                  max={96}
                  value={weight}
                  onChange={(e) => setWeight(Number(e.target.value))}
                  className="fit-range"
                />
              </div>

              <div style={{ marginTop: 22 }}>
                <div style={{ fontSize: 12, color: 'rgba(245,242,236,0.68)', marginBottom: 10 }}>Phong cách phom dáng:</div>
                <div className="fit-pills">
                  {([
                    ['slim', 'Ôm tôn dáng'],
                    ['regular', 'Tiêu chuẩn Atelier'],
                    ['relaxed', 'Thoải mái hiện đại'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`fit-pill${fitPref === key ? ' active' : ''}`}
                      onClick={() => setFitPref(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="fit-result-card">
              <span className="eyebrow" style={{ color: 'var(--champagne)' }}>Đề xuất dành riêng cho bạn</span>
              <div className="fit-size-big">{fitResult.size}</div>
              <div style={{ fontSize: 13, color: 'rgba(245,242,236,0.7)' }}>
                Tương đương chuẩn Âu <strong style={{ color: '#fff' }}>EU {fitResult.eu}</strong> · Độ khớp 96%
              </div>
              <p style={{ margin: 0, fontSize: 13.5, color: 'rgba(245,242,236,0.85)', lineHeight: 1.65 }}>
                {fitResult.note}
              </p>
              <Link to={`/shop?size=${fitResult.size}`} className="btn-lux champagne full" style={{ marginTop: 8 }}>
                Xem đồ Size {fitResult.size} đang có sẵn <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Private Newsletter */}
      <section className="section" style={{ paddingTop: 20 }}>
        <div className="container">
          <div className="newsletter-box">
            <span className="eyebrow">Private Membership</span>
            <h2 className="section-title" style={{ marginTop: 10 }}>
              Nhận đặc quyền sớm từ NOIRÉ
            </h2>
            <p className="muted" style={{ maxWidth: 460, margin: '12px auto 0' }}>
              Nhận thông báo bộ sưu tập giới hạn và mã giảm 10% (`NOIRE10`) cho đơn hàng đầu tiên.
            </p>
            <form className="newsletter-form" onSubmit={(e) => void handleSubscribe(e)}>
              <input
                type="email"
                required
                placeholder="Nhập địa chỉ email của bạn..."
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button type="submit" className="btn-lux" disabled={submitting}>
                {submitting ? 'Đang gửi…' : 'Đăng ký'}
              </button>
            </form>
          </div>
        </div>
      </section>
    </>
  )
}
