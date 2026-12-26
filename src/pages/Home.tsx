import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Ruler } from 'lucide-react'
import { motion } from 'framer-motion'
import { apiRequest, formatVnd } from '../api'
import { MediaPlaceholder } from '../components/MediaBox'
import { ProductCard } from '../components/ProductCard'
import { useStore } from '../context/StoreContext'

function computeSmartSize(height: number, weight: number, fit: 'slim' | 'regular' | 'relaxed') {
  const score = (height - 165) * 0.45 + (weight - 58) * 0.85 + (fit === 'relaxed' ? 6 : fit === 'slim' ? -4 : 0)
  if (score < 11) return { size: 'S', pant: '29', eu: '46', note: 'Phom gọn gàng, ôm vai vừa vặn cho dáng người thanh mảnh.' }
  if (score < 23) return { size: 'M', pant: '30–31', eu: '48', note: 'Tỷ lệ cân đối tiêu chuẩn, dễ phối sơ mi hoặc len cổ lọ.' }
  if (score < 35) return { size: 'L', pant: '32', eu: '50', note: 'Bờ vai đứng phom nam tính, thoải mái khi di chuyển cả ngày.' }
  return { size: 'XL', pant: '34', eu: '52', note: 'Không gian ngực và vai rộng rãi, giữ trọn nét lịch lãm.' }
}

export function Home() {
  const { products, categories, notify } = useStore()
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [height, setHeight] = useState(175)
  const [weight, setWeight] = useState(70)
  const [fitPref, setFitPref] = useState<'slim' | 'regular' | 'relaxed'>('regular')

  const heroProduct = products.find((p) => p.sku === 'NR-SU-01') ?? products[0]
  const newCollection = products.filter((p) => p.isNew).slice(0, 4)
  const bestSellers = [...products]
    .sort((a, b) => b.soldCount - a.soldCount || Number(Boolean(b.bestSeller)) - Number(Boolean(a.bestSeller)))
    .slice(0, 4)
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
      {/* 1. Full-Screen Hero */}
      <section className="hero">
        <div className="hero-media">
          <img src="/images/hero-smoking.jpg" alt="NOIRÉ Men's Atelier — Bộ sưu tập Thu Đông 2026" />
        </div>
        <div className="hero-scrim" />

        <div className="container hero-content">
          <motion.div
            className="hero-copy"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="eyebrow" style={{ color: 'var(--champagne)' }}>
              Bộ sưu tập Thu – Đông 2026
            </div>
            <h1 className="hero-title">
              Timeless. <em>Refined.</em>
              <br />
              Essential.
            </h1>
            <p className="hero-desc">
              Thời trang nam may đo đương đại — tập trung vào trang phục chuẩn phom từ len virgin Biella, cashmere 2-ply và cotton Ai Cập thượng hạng.
            </p>
            <div className="hero-cta-row">
              <Link to="/shop" className="btn-lux champagne">
                Khám phá cửa hàng <ArrowRight size={15} />
              </Link>
              <a href="#smart-fit" className="btn-lux outline-light">
                <Ruler size={15} /> Gợi ý chọn size
              </a>
            </div>
          </motion.div>

          {heroProduct && (
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.2 }}
            >
              <Link to={`/product/${heroProduct.slug}`} className="hero-spotlight">
                <img src={heroProduct.colors[0]?.image ?? '/images/hero-smoking.jpg'} alt={heroProduct.name} />
                <div style={{ display: 'grid', gap: 4 }}>
                  <span style={{ fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--champagne)' }}>
                    Thiết kế nổi bật
                  </span>
                  <strong style={{ fontSize: 14, lineHeight: 1.3 }}>{heroProduct.name}</strong>
                  <span className="num" style={{ fontSize: 13.5, color: 'rgba(245,242,236,0.9)' }}>
                    {formatVnd(heroProduct.price)}
                  </span>
                </div>
                <ArrowUpRight size={18} color="#B49A70" style={{ marginLeft: 'auto', flexShrink: 0 }} />
              </Link>
            </motion.div>
          )}
        </div>
      </section>

      {/* 2. New Arrivals */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <h2 className="section-title">Thiết kế mới ra mắt</h2>
            </div>
            <Link to="/collections" className="section-link">
              Xem bộ sưu tập mới <ArrowRight size={14} />
            </Link>
          </div>
          <div className="product-grid">
            {newCollection.map((p, idx) => (
              <ProductCard key={p.id} product={p} index={idx} />
            ))}
          </div>
        </div>
      </section>

      {/* 3. Categories Bento Grid (Clean 6-card grid, zero inline row override) */}
      <section className="section section-white">
        <div className="container">
          <div className="section-head">
            <div>
              <h2 className="section-title">Danh mục trang phục</h2>
            </div>
            <Link to="/shop" className="section-link">
              Tất cả {products.length} mẫu <ArrowRight size={14} />
            </Link>
          </div>

          <div className="bento-cats">
            {categories.map((cat, idx) => (
              <Link
                key={cat.slug}
                to={`/shop?category=${cat.slug}`}
                className={`bento-card${idx === 0 ? ' tall' : idx === 5 ? ' wide' : ''}`}
              >
                {cat.image ? (
                  <img src={cat.image} alt={cat.name} loading="lazy" />
                ) : (
                  <MediaPlaceholder dark />
                )}
                <div className="bento-body">
                  <div>
                    <h3>{cat.name}</h3>
                    <p>{cat.tagline}</p>
                  </div>
                  <span className="bento-arrow" aria-hidden="true">
                    <ArrowUpRight size={17} />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Best Sellers */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <h2 className="section-title">Sản phẩm bán chạy</h2>
            </div>
            <Link to="/shop?sort=best" className="section-link">
              Xem tất cả <ArrowRight size={14} />
            </Link>
          </div>
          <div className="product-grid">
            {bestSellers.map((p, idx) => (
              <ProductCard key={p.id} product={p} index={idx} />
            ))}
          </div>
        </div>
      </section>

      {/* 5. Smart Size Assistant */}
      <section className="section section-white" id="smart-fit">
        <div className="container">
          <div className="fit-lab">
            <div>
              <span className="eyebrow" style={{ color: 'var(--champagne)' }}>Tư vấn kích cỡ</span>
              <h2 className="section-title" style={{ color: '#fff', marginBottom: 12 }}>
                Chọn size chuẩn theo dáng người
              </h2>
              <p style={{ color: 'rgba(245,242,236,0.82)', marginBottom: 28, maxWidth: 460 }}>
                Nhập chiều cao, cân nặng và sở thích phom dáng để nhận gợi ý cỡ áo, quần và suit tham khảo từ bảng đo của NOIRÉ.
              </p>

              <div className="fit-slider-row">
                <div className="fit-slider-head">
                  <label htmlFor="fit-height">Chiều cao</label>
                  <strong className="num">{height} cm</strong>
                </div>
                <input
                  id="fit-height"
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
                  <label htmlFor="fit-weight">Cân nặng</label>
                  <strong className="num">{weight} kg</strong>
                </div>
                <input
                  id="fit-weight"
                  type="range"
                  min={52}
                  max={96}
                  value={weight}
                  onChange={(e) => setWeight(Number(e.target.value))}
                  className="fit-range"
                />
              </div>

              <div style={{ marginTop: 22 }}>
                <div style={{ fontSize: 13, color: 'rgba(245,242,236,0.8)', marginBottom: 10 }}>Phong cách phom dáng:</div>
                <div className="fit-pills">
                  {([
                    ['slim', 'Ôm gọn dáng'],
                    ['regular', 'Tiêu chuẩn'],
                    ['relaxed', 'Thoải mái'],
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
              <span className="eyebrow" style={{ color: 'var(--champagne)' }}>Gợi ý tham khảo</span>
              <div className="fit-size-big">{fitResult.size}</div>
              <div style={{ fontSize: 13.5, color: 'rgba(245,242,236,0.85)' }}>
                Áo <strong style={{ color: '#fff' }}>{fitResult.size}</strong> · Quần <strong style={{ color: '#fff' }}>{fitResult.pant}</strong> · Suit <strong style={{ color: '#fff' }}>EU {fitResult.eu}</strong>
              </div>
              <p style={{ margin: 0, fontSize: 13.5, color: 'rgba(245,242,236,0.85)', lineHeight: 1.65 }}>
                {fitResult.note}
              </p>
              <Link to={`/shop?size=${fitResult.size}`} className="btn-lux champagne full" style={{ marginTop: 8 }}>
                Xem trang phục cỡ {fitResult.size} <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Newsletter */}
      <section className="section">
        <div className="container">
          <div className="newsletter-box">
            <h2 className="section-title" style={{ marginTop: 0 }}>
              Nhận ưu đãi thành viên mới
            </h2>
            <p className="muted" style={{ maxWidth: 460, margin: '12px auto 0' }}>
              Nhận thông báo bộ sưu tập mới và mã giảm 10% (NOIRE10) cho đơn từ 2.000.000₫.
            </p>
            <form className="newsletter-form" onSubmit={(e) => void handleSubscribe(e)}>
              <label htmlFor="newsletter-email" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }}>
                Địa chỉ email
              </label>
              <input
                id="newsletter-email"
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
