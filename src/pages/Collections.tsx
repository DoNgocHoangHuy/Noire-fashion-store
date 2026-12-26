import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { formatVnd } from '../api'
import { MediaPlaceholder } from '../components/MediaBox'
import { ProductCard } from '../components/ProductCard'
import { useStore } from '../context/StoreContext'
import type { Product } from '../types'

const CAPSULES = [
  {
    id: 'evening',
    number: '01',
    viTitle: 'Lễ Phục & May Đo Đêm',
    season: 'Bộ sưu tập Thu – Đông 2026',
    story: 'Những bộ tuxedo ve lụa satin, suit 3 mảnh kẻ caro Biella và blazer cấu trúc vai mềm dành cho những buổi tiệc tối chỉn chu.',
    heroImg: '/images/hero-smoking.jpg',
    categories: ['suits'],
  },
  {
    id: 'winter',
    number: '02',
    viTitle: 'Lớp Khoác & Len Thu – Đông',
    season: 'Tuyển tập Cashmere & Len Ý 2026',
    story: 'Áo len cổ lọ Cashmere 2-ply, sơ mi cotton Ai Cập và áo khoác chống nước Storm-System tạo tỷ lệ phối lớp gọn gàng.',
    heroImg: '/images/prod-knit.jpg',
    categories: ['outerwear', 'long-sleeve'],
  },
  {
    id: 'resort',
    number: '03',
    viTitle: 'Tối Giản Hiện Đại & Nghỉ Dưỡng',
    season: 'Tuyển tập Thường Ngày 2026',
    story: 'Áo thun Supima, polo dệt kim kết hợp quần đùi tây xếp ly và quần dài may đo cho phong thái thư thái nhưng chuẩn mực.',
    heroImg: '/images/ss-white.jpg',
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
  const [activeCapsuleId, setActiveCapsuleId] = useState<(typeof CAPSULES)[number]['id']>('evening')

  const capsule = CAPSULES.find((c) => c.id === activeCapsuleId) ?? CAPSULES[0]
  const capsuleProducts = pickBalancedCapsuleProducts(products, capsule.categories, 8)
  const spotlightItems = capsuleProducts.slice(0, 3)

  return (
    <>
      <section className="hero" style={{ minHeight: '76vh' }}>
        <div className="hero-media">
          <img src={capsule.heroImg} alt={capsule.viTitle} />
        </div>
        <div className="hero-scrim" />
        <div className="container hero-content" style={{ paddingBottom: 64 }}>
          <div className="hero-copy">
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
          </div>
        </div>
      </section>

      <section className="section section-white">
        <div className="container">
          <div className="look-grid">
            <div className="look-stage" style={{ aspectRatio: '4 / 4.6' }}>
              <img src={capsule.heroImg} alt={capsule.viTitle} />
            </div>
            <div>
              <span className="eyebrow">Chương {capsule.number} · {capsule.viTitle}</span>
              <h2 className="section-title">Điểm nhấn bộ sưu tập</h2>
              <p className="muted" style={{ marginTop: 10, lineHeight: 1.75 }}>{capsule.story}</p>

              <div className="look-list">
                {spotlightItems.map((p) => {
                  const v = p.colors[0]
                  return (
                    <div key={p.id} className="look-item">
                      {v?.image ? (
                        <img src={v.image} alt={p.name} />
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

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Bộ sưu tập mới</span>
              <h2 className="section-title">Thiết kế mới thuộc {capsule.viTitle}</h2>
            </div>
            <Link to="/shop" className="section-link">
              Xem toàn bộ {products.length > 0 ? `${products.length} ` : ''}sản phẩm <ArrowRight size={14} />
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
