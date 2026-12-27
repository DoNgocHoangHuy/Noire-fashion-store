import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight, ArrowUpRight } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { formatVnd } from '../api'
import { MediaPlaceholder } from '../components/MediaBox'
import { ProductCard } from '../components/ProductCard'
import { useStore } from '../context/StoreContext'
import type { Product } from '../types'

const CAPSULES = [
  {
    id: 'evening',
    number: '01',
    shortLabel: 'Lễ Phục & Suit',
    viTitle: 'LỄ PHỤC & MAY ĐO ĐÊM',
    season: 'THU – ĐÔNG 2026',
    fabricNote: 'Len Virgin Biella · Lụa Satin',
    story:
      'Những bộ tuxedo ve lụa satin, suit 3 mảnh kẻ caro Biella và blazer cấu trúc vai mềm dành cho những buổi tiệc tối chỉn chu.',
    heroImg: '/images/hero-smoking.jpg',
    detailImg: '/images/blazer-black.jpg',
    categories: ['suits'],
  },
  {
    id: 'winter',
    number: '02',
    shortLabel: 'Khoác & Len Ý',
    viTitle: 'LỚP KHOÁC & LEN THU – ĐÔNG',
    season: 'CASHMERE & LEN Ý 2026',
    fabricNote: 'Cashmere 2-Ply · Cotton Giza 87',
    story:
      'Áo len cổ lọ Cashmere 2-ply, sơ mi cotton Ai Cập và áo khoác chống nước tạo tỷ lệ phối lớp gọn gàng và ấm áp.',
    heroImg: '/images/prod-knit.jpg',
    detailImg: '/images/coat-trench.jpg',
    categories: ['outerwear', 'long-sleeve'],
  },
  {
    id: 'resort',
    number: '03',
    shortLabel: 'Tối Giản Thường Ngày',
    viTitle: 'TỐI GIẢN HIỆN ĐẠI & NGHỈ DƯỠNG',
    season: 'TUYỂN TẬP THƯỜNG NGÀY 2026',
    fabricNote: 'Supima 260gsm · Linen Bỉ',
    story:
      'Áo thun Supima, polo dệt kim kết hợp quần đùi tây xếp ly và quần dài may đo cho phong thái thư thái nhưng chuẩn mực.',
    heroImg: '/images/ss-white.jpg',
    detailImg: '/images/trousers-gray.jpg',
    categories: ['short-sleeve', 'trousers', 'shorts'],
  },
] as const

function pickBalancedCapsuleProducts(all: Product[], cats: readonly string[], limit: number): Product[] {
  const buckets = cats.map((cat) => all.filter((p) => p.category === cat && p.isNew))
  const result: Product[] = []
  let round = 0
  while (result.length < limit) {
    let added = false
    for (const bucket of buckets) {
      if (bucket[round] && result.length < limit) {
        result.push(bucket[round])
        added = true
      }
    }
    if (!added) break
    round++
  }
  return result
}

export function Collections() {
  const { products } = useStore()
  const reduceMotion = useReducedMotion()
  const [activeCapsuleId, setActiveCapsuleId] = useState<(typeof CAPSULES)[number]['id']>('evening')

  const capsuleIdx = CAPSULES.findIndex((c) => c.id === activeCapsuleId)
  const capsule = CAPSULES[capsuleIdx >= 0 ? capsuleIdx : 0]
  const capsuleProducts = pickBalancedCapsuleProducts(products, capsule.categories, 8)
  const spotlightItems = [
    ...capsuleProducts.filter((p) => Boolean(p.colors[0]?.image)),
    ...capsuleProducts.filter((p) => !p.colors[0]?.image),
  ].slice(0, 3)

  return (
    <div className="ed-page-dark">
      {/* 1. Obsidian Split Editorial Lookbook Stage */}
      <section className="ed-col-hero">
        <div className="container ed-col-hero-grid">
          <div className="ed-col-left">
            <div>
              <span className="ed-index ed-index--light">
                [ CHƯƠNG {capsule.number} / 0{CAPSULES.length} ] · {capsule.season}
              </span>

              <AnimatePresence mode="wait">
                <motion.div
                  key={capsule.id}
                  initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -12 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                >
                  <h1 className="ed-col-title">{capsule.viTitle}</h1>
                  <p className="ed-col-story">{capsule.story}</p>
                </motion.div>
              </AnimatePresence>

              <div className="ed-col-actions">
                <a href="#capsule-catalog" className="orv-btn-ivory">
                  <span>Xem {capsuleProducts.length} thiết kế</span>
                  <span className="orv-btn-disc-dark" aria-hidden="true">
                    <ArrowDown size={14} />
                  </span>
                </a>
                <Link to="/shop" className="ed-btn-dark-ghost">
                  <span>Toàn bộ cửa hàng</span>
                  <ArrowUpRight size={14} />
                </Link>
              </div>
            </div>

            {/* Interactive Chapter Switcher */}
            <div className="ed-chapter-bar" role="tablist" aria-label="Chọn chương bộ sưu tập">
              {CAPSULES.map((c) => {
                const isActive = c.id === activeCapsuleId
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`ed-chapter-tab${isActive ? ' is-active' : ''}`}
                    onClick={() => setActiveCapsuleId(c.id)}
                  >
                    <span className="ed-chapter-num num">{c.number}</span>
                    <strong>{c.shortLabel}</strong>
                    <span className="ed-chapter-line" aria-hidden="true" />
                  </button>
                )
              })}
            </div>
          </div>

          {/* Right Framed Editorial Campaign Stage */}
          <div className="ed-col-stage">
            <AnimatePresence mode="wait">
              <motion.img
                key={capsule.heroImg}
                src={capsule.heroImg}
                alt={capsule.viTitle}
                className="ed-col-stage-img"
                initial={reduceMotion ? false : { opacity: 0, scale: 1.04 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduceMotion ? undefined : { opacity: 0 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              />
            </AnimatePresence>
            <div className="ed-col-stage-scrim" />
            <div className="ed-col-stage-plate">
              <div>
                <span>LOOKBOOK AW26</span>
                <strong>{capsule.fabricNote}</strong>
              </div>
              <span className="ed-col-stage-idx num">
                {capsule.number}/0{CAPSULES.length}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Architectural Obsidian Bar */}
      <div className="orv-bar">
        <div className="container orv-bar-inner">
          <span className="orv-bar-left">
            CHƯƠNG <em>{capsule.number}</em>
          </span>
          <a href="#capsule-highlights" className="orv-bar-center">
            <span>ĐIỂM NHẤN BỘ SƯU TẬP</span>
            <span className="orv-bar-circle" aria-hidden="true">
              <ArrowDown size={13} />
            </span>
          </a>
          <span className="orv-bar-right">{capsule.fabricNote.toUpperCase()}</span>
        </div>
      </div>

      {/* 3. Bordered Obsidian Chapter Highlights Panel */}
      <section className="ed-col-highlights" id="capsule-highlights">
        <div className="container">
          <div className="ed-col-panel">
            <div className="ed-col-panel-visual">
              <img src={capsule.detailImg} alt={`Chi tiết ${capsule.shortLabel}`} loading="lazy" />
              <div className="ed-col-panel-cap">
                <span>CHƯƠNG {capsule.number}</span>
                <strong>{capsule.shortLabel}</strong>
              </div>
            </div>

            <div className="ed-col-panel-list">
              <div style={{ marginBottom: 18 }}>
                <span className="ed-index ed-index--light">[ 01 ] · ĐIỂM NHẤN</span>
                <h2 className="section-title" style={{ color: '#F5F2EC' }}>
                  Thiết kế chủ đạo trong chương
                </h2>
              </div>

              <div className="ed-dark-look-list">
                {spotlightItems.map((p, idx) => {
                  const v = p.colors[0]
                  return (
                    <div key={p.id} className="ed-dark-look-row">
                      <span className="ed-dark-look-idx num">0{idx + 1}</span>
                      <div className="ed-dark-look-thumb">
                        {v?.image ? (
                          <img src={v.image} alt={p.name} loading="lazy" />
                        ) : (
                          <MediaPlaceholder compact dark style={{ width: '100%', height: '100%' }} />
                        )}
                      </div>
                      <div className="ed-dark-look-meta">
                        <span className="ed-dark-look-cat">{p.categoryLabel}</span>
                        <Link to={`/product/${p.slug}`} className="ed-dark-look-name">
                          {p.name}
                        </Link>
                        <span className="ed-dark-look-price num">{formatVnd(p.price)}</span>
                      </div>
                      <Link to={`/product/${p.slug}`} className="orv-btn-ivory ed-row-cta">
                        <span>Chọn size</span>
                        <span className="orv-btn-disc-dark" aria-hidden="true">
                          <ArrowUpRight size={13} />
                        </span>
                      </Link>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Sculpted Alabaster Sheet — Full Capsule Product Grid */}
      <div className="orv-store-sheet" id="capsule-catalog">
        <section className="section">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="ed-index">[ 02 ] · CHƯƠNG {capsule.number}</span>
                <h2 className="section-title">Thiết kế mới · {capsule.shortLabel}</h2>
              </div>
              <Link to="/shop" className="section-link">
                Xem toàn bộ {products.length > 0 ? `${products.length} ` : ''}mẫu <ArrowRight size={14} />
              </Link>
            </div>

            <div className="product-grid">
              {capsuleProducts.map((p, idx) => (
                <ProductCard key={p.id} product={p} index={idx} />
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
