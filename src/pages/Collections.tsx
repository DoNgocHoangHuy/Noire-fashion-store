import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { motion } from 'framer-motion'
import { formatVnd } from '../api'
import { MediaPlaceholder } from '../components/MediaBox'
import { ProductCard } from '../components/ProductCard'
import { useStore } from '../context/StoreContext'

const CAPSULES = [
  {
    id: 'evening',
    number: '01',
    title: 'Evening Tailoring & Suits',
    viTitle: 'Lễ Phục & May Đo Đêm',
    season: 'AW26 Campaign · Milano',
    story: 'Những bộ tuxedo ve lụa satin, suit 3 mảnh kẻ caro Biella và blazer cấu trúc vai mềm dành cho những buổi tiệc tối đỉnh cao.',
    heroImg: '/images/hero-smoking.jpg',
    categories: ['suits'],
  },
  {
    id: 'winter',
    number: '02',
    title: 'Cashmere & Outerwear',
    viTitle: 'Lớp Khoác Thu – Đông',
    season: 'AW26 Campaign · Biella Wool',
    story: 'Áo măng tô Cashmere dáng dài, Parka chống nước Storm-System và len cổ lọ 2-ply tạo nên tỷ lệ phối lớp kiến trúc sắc sảo.',
    heroImg: '/images/coat-camel.jpg',
    categories: ['outerwear', 'long-sleeve'],
  },
  {
    id: 'resort',
    number: '03',
    title: 'Modern Resort & Essentials',
    viTitle: 'Tối Giản Hiện Đại & Resort',
    season: 'Resort 2026 · Mediterranean',
    story: 'Áo polo dệt kim, áo thun Supima 260gsm kết hợp quần đùi tây xếp ly cạp cao và quần chino may đo cho phong thái thư thái nhưng chuẩn mực.',
    heroImg: '/images/ss-white.jpg',
    categories: ['short-sleeve', 'shorts', 'trousers'],
  },
] as const

export function Collections() {
  const { products } = useStore()
  const [activeCapsuleId, setActiveCapsuleId] = useState<(typeof CAPSULES)[number]['id']>('evening')

  const capsule = CAPSULES.find((c) => c.id === activeCapsuleId) ?? CAPSULES[0]
  const capsuleProducts = products
    .filter((p) => (capsule.categories as readonly string[]).includes(p.category) && p.isNew)
    .slice(0, 8)
  const spotlightItems = capsuleProducts.slice(0, 3)

  return (
    <>
      {/* Editorial Dark Campaign Hero (Completely distinct from /shop) */}
      <section className="hero" style={{ minHeight: '76vh' }}>
        <div className="hero-media">
          <img key={capsule.heroImg} src={capsule.heroImg} alt={capsule.viTitle} />
        </div>
        <div className="hero-scrim" />
        <div className="container hero-content" style={{ paddingBottom: 64 }}>
          <motion.div
            key={capsule.id}
            className="hero-copy"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="eyebrow" style={{ color: 'var(--champagne)' }}>{capsule.season}</span>
            <h1 className="hero-title" style={{ fontSize: 'clamp(40px, 5vw, 72px)' }}>
              {capsule.viTitle}
            </h1>
            <p className="hero-desc">{capsule.story}</p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {CAPSULES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveCapsuleId(c.id)}
                  className={`btn-lux sm ${activeCapsuleId === c.id ? 'champagne' : 'outline-light'}`}
                >
                  {c.number} · {c.viTitle}
                </button>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Editorial Lookbook Split Spread */}
      <section className="section section-white">
        <div className="container">
          <div className="look-grid">
            <div className="look-stage" style={{ aspectRatio: '4 / 4.6' }}>
              <img src={capsule.heroImg} alt={capsule.title} />
            </div>
            <div>
              <span className="eyebrow">Capsule {capsule.number} · {capsule.title}</span>
              <h2 className="section-title">Điểm nhấn bộ sưu tập</h2>
              <p className="muted" style={{ marginTop: 10, lineHeight: 1.75 }}>{capsule.story}</p>

              <div className="look-list">
                {spotlightItems.map((p) => {
                  const v = p.colors[0]
                  return (
                    <div key={p.id} className="look-item">
                      {v?.image || p.images[0] ? (
                        <img src={v?.image || p.images[0]} alt={p.name} />
                      ) : (
                        <MediaPlaceholder compact style={{ width: 76, height: 96, borderRadius: 10 }} />
                      )}
                      <div>
                        <div className="eyebrow" style={{ fontSize: 12 }}>{p.categoryLabel}</div>
                        <Link to={`/product/${p.slug}`} className="serif" style={{ fontSize: 18, fontWeight: 600, display: 'block', marginTop: 2 }}>
                          {p.name}
                        </Link>
                        <div className="num" style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>{formatVnd(p.price)}</div>
                      </div>
                      <Link to={`/product/${p.slug}`} className="btn-lux sm">
                        Chọn size
                      </Link>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Full Curated Capsule Releases */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">New Season Drops</span>
              <h2 className="section-title">Thiết kế mới thuộc {capsule.viTitle}</h2>
            </div>
            <Link to="/shop" className="section-link">
              Xem toàn bộ 64 sản phẩm <ArrowRight size={14} />
            </Link>
          </div>
          <div className="product-grid">
            {capsuleProducts.map((p, idx) => (
              <ProductCard key={p.id} product={p} index={idx} />
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
