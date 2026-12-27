import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight, ArrowUpRight, Check, ChevronLeft, ChevronRight, Ruler } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { apiRequest, formatVnd } from '../api'
import { MediaPlaceholder } from '../components/MediaBox'
import { ProductCard } from '../components/ProductCard'
import { useStore } from '../context/StoreContext'

const HERO_EDITORIAL_IMG =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/7dc8b8f3-4ccb-4599-8ce4-7f7c7881bad9.webp'
const STUDIO_FEED_IMG =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/a9d3641f-d629-46e5-8d2d-5f75386b803d.webp'

const ATELIER_MINI_GALLERY = [
  { src: '/images/hero-smoking.jpg', alt: 'Le Smoking Tuxedo' },
  { src: '/images/prod-knit.jpg', alt: 'Áo len cổ lọ Cashmere' },
  { src: '/images/blazer-black.jpg', alt: 'Blazer may đo đen' },
  { src: '/images/atelier-craft.jpg', alt: 'Sơ mi cotton Giza 87' },
  { src: '/images/ss-white.jpg', alt: 'Áo thun Supima trắng' },
  { src: '/images/trousers-gray.jpg', alt: 'Quần âu phom chuẩn' },
]

const MANIFESTO_WORDS =
  'Chúng tôi tin rằng phong thái đích thực không đến từ những chi tiết phô trương, mà từ đường vai chuẩn xác, độ rủ tự nhiên của sợi vải và sự tự tin tĩnh lặng khi bạn bước vào bất kỳ không gian nào.'.split(
    ' ',
  )

function computeSmartSize(height: number, weight: number, fit: 'slim' | 'regular' | 'relaxed') {
  const score = (height - 165) * 0.45 + (weight - 58) * 0.85 + (fit === 'relaxed' ? 6 : fit === 'slim' ? -4 : 0)
  if (score < 11) return { size: 'S', pant: '29', eu: '46', note: 'Phom gọn gàng, ôm vai vừa vặn cho dáng người thanh mảnh.' }
  if (score < 23) return { size: 'M', pant: '30–31', eu: '48', note: 'Tỷ lệ cân đối tiêu chuẩn, dễ phối sơ mi hoặc len cổ lọ.' }
  if (score < 35) return { size: 'L', pant: '32', eu: '50', note: 'Bờ vai đứng phom nam tính, thoải mái khi di chuyển cả ngày.' }
  return { size: 'XL', pant: '34', eu: '52', note: 'Không gian ngực và vai rộng rãi, giữ trọn nét lịch lãm.' }
}

function isBoutiqueOpenNow(): boolean {
  const now = new Date()
  const mins = now.getHours() * 60 + now.getMinutes()
  return mins >= 8 * 60 + 30 && mins < 21 * 60
}

function ScrollManifesto() {
  const sectionRef = useRef<HTMLElement>(null)
  const reduceMotion = useReducedMotion()
  const [progress, setProgress] = useState(() => (reduceMotion ? 1 : 0.18))

  useEffect(() => {
    if (reduceMotion) {
      setProgress(1)
      return
    }
    let rafId = 0
    const update = () => {
      rafId = 0
      const el = sectionRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const vh = window.innerHeight || 800
      const raw = (vh * 0.82 - rect.top) / (rect.height + vh * 0.28)
      const clamped = Math.min(1, Math.max(0.08, raw))
      setProgress(clamped)
    }
    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [reduceMotion])

  const total = MANIFESTO_WORDS.length

  return (
    <section className="orv-manifesto" id="manifesto" ref={sectionRef}>
      <div className="container">
        <div className="orv-manifesto-inner">
          <p className="orv-manifesto-text">
            {MANIFESTO_WORDS.map((word, idx) => {
              const start = idx / total
              const softWindow = 3 / total
              const lit = reduceMotion ? 1 : Math.min(1, Math.max(0, (progress - start) / softWindow))
              const opacity = 0.32 + lit * 0.68
              return (
                <span key={idx} className="orv-m-word" style={{ opacity }}>
                  {word}{' '}
                </span>
              )
            })}
          </p>

          <p className="orv-manifesto-sub">
            Tuyển chọn từ len virgin Biella, cashmere 2-ply và cotton Ai Cập.
            <br />
            <span>Chế tác chuẩn tỷ lệ cho vóc dáng nam giới Việt.</span>
          </p>
        </div>
      </div>
    </section>
  )
}

export function Home() {
  const { products, categories, notify } = useStore()
  const reduceMotion = useReducedMotion()

  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [heroImgSrc, setHeroImgSrc] = useState(HERO_EDITORIAL_IMG)
  const [heroImgReady, setHeroImgReady] = useState(false)
  const [studioImgSrc, setStudioImgSrc] = useState(STUDIO_FEED_IMG)
  const [parallaxY, setParallaxY] = useState(0)

  const [spotlightIdx, setSpotlightIdx] = useState(0)
  const [height, setHeight] = useState(175)
  const [weight, setWeight] = useState(70)
  const [fitPref, setFitPref] = useState<'slim' | 'regular' | 'relaxed'>('regular')

  const isOpenNow = useMemo(() => isBoutiqueOpenNow(), [])

  const spotlightList = useMemo(() => {
    const preferredSkus = ['NR-SU-01', 'NR-LS-01', 'NR-SU-02', 'NR-OT-01']
    const picked: typeof products = []
    for (const sku of preferredSkus) {
      const found = products.find((p) => p.sku === sku && p.colors[0]?.image)
      if (found) picked.push(found)
    }
    if (picked.length < 3) {
      for (const p of products) {
        if (picked.length >= 3) break
        if (p.colors[0]?.image && !picked.some((x) => x.id === p.id)) picked.push(p)
      }
    }
    return picked.slice(0, 3)
  }, [products])

  const activeSpotlight = spotlightList[spotlightIdx % Math.max(1, spotlightList.length)]

  const newCollection = useMemo(() => products.filter((p) => p.isNew).slice(0, 4), [products])
  const bestSellers = useMemo(
    () =>
      [...products]
        .sort((a, b) => b.soldCount - a.soldCount || Number(Boolean(b.bestSeller)) - Number(Boolean(a.bestSeller)))
        .slice(0, 4),
    [products],
  )
  const fitResult = computeSmartSize(height, weight, fitPref)

  // Subtle 0.1x scroll drift on hero portrait (disabled on reduced motion / mobile)
  useEffect(() => {
    if (reduceMotion) return
    let rafId = 0
    const onScroll = () => {
      if (rafId) return
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        if (window.innerWidth <= 920) {
          setParallaxY(0)
          return
        }
        const y = Math.min(window.scrollY, 900)
        setParallaxY(Number((y * 0.1).toFixed(1)))
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', onScroll)
    }
  }, [reduceMotion])

  // Auto-advance hero spotlight every 6s unless reduced motion
  useEffect(() => {
    if (reduceMotion || spotlightList.length <= 1) return
    const id = window.setInterval(() => {
      setSpotlightIdx((prev) => (prev + 1) % spotlightList.length)
    }, 6000)
    return () => window.clearInterval(id)
  }, [reduceMotion, spotlightList.length])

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

  const catalogCount = products.length > 0 ? products.length : 64

  return (
    <>
      {/* 1. ORVANTE-INSPIRED MONOCHROME EDITORIAL HERO */}
      <section className="orv-hero">
        {/* Centered studio portrait seamlessly edge-blended into #dadada paper */}
        <div
          className="orv-hero-subject-wrap"
          style={parallaxY ? { transform: `translate3d(-50%, ${parallaxY}px, 0)` } : undefined}
        >
          <img
            src={heroImgSrc}
            alt="NOIRÉ Men's Atelier — Bộ sưu tập Thu Đông 2026"
            className={`orv-hero-subject${heroImgReady ? ' is-ready' : ''}`}
            onLoad={() => setHeroImgReady(true)}
            onError={() => {
              if (heroImgSrc !== '/images/hero-smoking.jpg') setHeroImgSrc('/images/hero-smoking.jpg')
              setHeroImgReady(true)
            }}
          />

          {/* Signature floating dark-glass NOIRÉ Brand Plate centered on the jacket */}
          <div className="orv-brand-plate-pos">
            <motion.a
              href="#manifesto"
              className="orv-brand-plate"
              initial={reduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.85, delay: 0.32, ease: [0.16, 1, 0.3, 1] }}
              aria-label="Khám phá triết lý NOIRÉ Men's Atelier"
            >
              <svg className="orv-plate-glyph" viewBox="0 0 28 24" aria-hidden="true">
                <path d="M2 22L12.5 2H17L6.5 22H2Z" fill="#F5F2EC" />
                <path d="M13.5 22L19 11.5L24.5 22H13.5Z" fill="#C5AE87" />
              </svg>
              <span className="orv-plate-name">NOIRÉ</span>
              <span className="orv-plate-bars" aria-hidden="true">
                <i />
                <i />
              </span>
            </motion.a>
          </div>

          {/* Quiet atelier fabric wordmarks across the lower hem */}
          <div className="orv-hem-marks" aria-hidden="true">
            <span>BIELLA WOOL</span>
            <span>·</span>
            <span>CASHMERE 2-PLY</span>
            <span>·</span>
            <span>GIZA 87</span>
          </div>
        </div>

        {/* Editorial 3-zone foreground grid */}
        <div className="orv-hero-grid">
          {/* Left Column: Monumental Display Title + About + CTA + Duo Proof Frame */}
          <div className="orv-hero-left">
            <div className="orv-hero-head">
              <h1 className="orv-hero-title">
                <span className="orv-mask-line">
                  <motion.span
                    className="orv-mask-inner"
                    initial={reduceMotion ? false : { y: '108%' }}
                    animate={{ y: '0%' }}
                    transition={{ duration: 0.9, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                  >
                    CHUẨN PHOM
                  </motion.span>
                </span>
                <span className="orv-mask-line">
                  <motion.span
                    className="orv-mask-inner"
                    initial={reduceMotion ? false : { y: '108%' }}
                    animate={{ y: '0%' }}
                    transition={{ duration: 0.9, delay: 0.19, ease: [0.16, 1, 0.3, 1] }}
                  >
                    ĐƯƠNG ĐẠI<sup className="orv-year-sup">(&rsquo;26)</sup>
                  </motion.span>
                </span>
              </h1>

              <motion.div
                className="orv-hero-about"
                initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.75, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
              >
                <span className="orv-dot-label">
                  <i aria-hidden="true" /> (ATELIER)
                </span>
                <p>
                  Trang phục nam may đo sắc nét từ len Ý, cashmere 2-ply và cotton Ai Cập.
                </p>
                <div className="orv-cta-group">
                  <Link to="/shop" className="orv-btn-solid">
                    <span>Khám phá cửa hàng</span>
                    <span className="orv-btn-disc" aria-hidden="true">
                      <ArrowUpRight size={14} />
                    </span>
                  </Link>
                  <a href="#smart-fit" className="orv-btn-ghost">
                    <Ruler size={14} />
                    <span>Chọn size</span>
                  </a>
                </div>
              </motion.div>
            </div>

            {/* Bottom-Left Framed Architectural Duo Cards (Orvante Proof Frame) */}
            <motion.div
              className="orv-proof-tray"
              initial={reduceMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.42, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="orv-proof-dark">
                <div className="orv-proof-dark-top">
                  <strong className="num">{catalogCount}+</strong>
                  <span>Thiết kế quần áo nam</span>
                </div>
                <div className="orv-proof-tags" aria-label="Nhóm chất liệu chính">
                  <span>Suit</span>
                  <span>Khoác</span>
                  <span>Len Ý</span>
                  <span>Sơ mi</span>
                </div>
                <Link to="/contact" className="orv-proof-bar">
                  <span>Đặt lịch thử đồ</span>
                  <ArrowUpRight size={13} />
                </Link>
              </div>

              <Link to="/collections" className="orv-proof-photo">
                <img
                  src={studioImgSrc}
                  alt="Bộ sưu tập Thu – Đông 2026"
                  onError={() => {
                    if (studioImgSrc !== '/images/cand-knit-black.jpg') setStudioImgSrc('/images/cand-knit-black.jpg')
                  }}
                />
                <div className="orv-proof-photo-scrim" />
                <div className="orv-proof-photo-top">
                  <span>Studio Feed</span>
                  <span className="num">AW26</span>
                </div>
                <div className="orv-proof-photo-bot">
                  <strong>03 Chương</strong>
                  <span>Bộ sưu tập mới 2026</span>
                </div>
              </Link>
            </motion.div>
          </div>

          {/* Right Column: Season Chip + Live Boutique Status + Interactive Spotlight Card */}
          <div className="orv-hero-right">
            <motion.div
              className="orv-hero-right-top"
              initial={reduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="orv-season-chip">
                <span className="orv-season-check" aria-hidden="true">
                  <Check size={11} strokeWidth={2.8} />
                </span>
                <span>Thu – Đông 2026</span>
              </div>

              <div className="orv-status-block">
                <span className="orv-status-city">Quảng Ngãi Flagship</span>
                <span className="orv-status-live">
                  <i className={isOpenNow ? 'is-open' : 'is-closed'} aria-hidden="true" />
                  {isOpenNow ? 'Đang mở cửa · 08:30–21:00' : 'Mở cửa 08:30 ngày mai'}
                </span>
              </div>
            </motion.div>

            {/* Interactive Spotlight Product Card (Powered by live SQLite catalog) */}
            {activeSpotlight && (
              <motion.div
                className="orv-spotlight-wrap"
                initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="orv-spotlight-head">
                  <div>
                    <span className="orv-spotlight-kicker">Mới ra mắt</span>
                    <strong className="orv-spotlight-name">{activeSpotlight.name}</strong>
                  </div>
                  <span className="orv-spotlight-year num">
                    [{String((spotlightIdx % spotlightList.length) + 1).padStart(2, '0')}/0{spotlightList.length}]
                  </span>
                </div>

                <div className="orv-spotlight-card">
                  <Link to={`/product/${activeSpotlight.slug}`} className="orv-spotlight-img-link">
                    <img
                      key={activeSpotlight.id}
                      src={activeSpotlight.colors[0]?.image || '/images/hero-smoking.jpg'}
                      alt={activeSpotlight.name}
                    />
                    <div className="orv-spotlight-scrim" />
                    <div className="orv-spotlight-foot">
                      <span className="num">{formatVnd(activeSpotlight.price)}</span>
                      <span className="orv-spotlight-go" aria-hidden="true">
                        <ArrowUpRight size={15} />
                      </span>
                    </div>
                  </Link>

                  <div className="orv-spotlight-controls">
                    <div className="orv-spotlight-track" aria-hidden="true">
                      <span
                        className="orv-spotlight-fill"
                        style={{ width: `${(((spotlightIdx % spotlightList.length) + 1) / spotlightList.length) * 100}%` }}
                      />
                    </div>
                    {spotlightList.length > 1 && (
                      <div className="orv-spotlight-nav">
                        <button
                          type="button"
                          onClick={() => setSpotlightIdx((i) => (i - 1 + spotlightList.length) % spotlightList.length)}
                          aria-label="Thiết kế trước"
                        >
                          <ChevronLeft size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSpotlightIdx((i) => (i + 1) % spotlightList.length)}
                          aria-label="Thiết kế tiếp theo"
                        >
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </section>

      {/* 2. ARCHITECTURAL OBSIDIAN DIVIDER BAR */}
      <div className="orv-bar">
        <div className="container orv-bar-inner">
          <span className="orv-bar-left">
            EST <em>2026</em>
          </span>
          <a href="#manifesto" className="orv-bar-center">
            <span>CUỘN XUỐNG</span>
            <span className="orv-bar-circle" aria-hidden="true">
              <ArrowDown size={13} />
            </span>
          </a>
          <span className="orv-bar-right">MIỄN PHÍ GIAO TỪ 2TR · MÃ NOIRE10</span>
        </div>
      </div>

      {/* 3. SCROLL-REACTIVE EDITORIAL MANIFESTO (PURE BLACK) */}
      <ScrollManifesto />

      {/* 4. BORDERED ARCHITECTURAL ATELIER PANEL (ORVANTE TRUST PANEL) */}
      <section className="orv-trust-section">
        <div className="container">
          <div className="orv-trust-panel">
            <div className="orv-trust-copy">
              <div className="orv-trust-heading-wrap">
                <h2 className="orv-trust-title">
                  Chuẩn mực
                  <br />
                  từ xưởng may
                  <br />
                  đến tủ đồ
                  <br />
                  mỗi ngày
                </h2>
                <span className="orv-glass-tile orv-glass-tile--a" aria-hidden="true">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" />
                  </svg>
                </span>
                <span className="orv-glass-tile orv-glass-tile--b" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                    <circle cx="7" cy="7" r="2.2" />
                    <circle cx="17" cy="7" r="2.2" />
                    <circle cx="7" cy="17" r="2.2" />
                    <circle cx="17" cy="17" r="2.2" />
                  </svg>
                </span>
              </div>

              <p className="orv-trust-desc">
                Chỉ tập trung 100% vào quần áo nam chuẩn phom — cắt rập riêng cho dáng người Việt và hỗ trợ chỉnh sửa trực tiếp tại 128 Quang Trung, TP. Quảng Ngãi.
              </p>

              <Link to="/about" className="orv-btn-ivory">
                <span>Khám phá Atelier</span>
                <span className="orv-btn-disc-dark" aria-hidden="true">
                  <ArrowUpRight size={14} />
                </span>
              </Link>
            </div>

            <div className="orv-trust-cards">
              {/* Card 1: Stone-grey Catalog Overview Card */}
              <Link to="/shop" className="orv-tcard orv-tcard--stone">
                <div className="orv-mini-grid" aria-hidden="true">
                  {ATELIER_MINI_GALLERY.map((item) => (
                    <img key={item.src} src={item.src} alt="" loading="lazy" />
                  ))}
                </div>
                <div className="orv-tcard-foot">
                  <strong className="num">{catalogCount}</strong>
                  <span>Mẫu thiết kế trong 6 danh mục chuyên biệt</span>
                </div>
              </Link>

              {/* Card 2: Obsidian Atelier Standard Card */}
              <Link to="/policy/returns" className="orv-tcard orv-tcard--dark">
                <div>
                  <strong className="num">30 Ngày</strong>
                  <span className="orv-tcard-sub">Chỉnh phom &amp; Đổi trả</span>
                </div>

                <div className="orv-seal-badge" aria-hidden="true">
                  <span>NOIRÉ ATELIER</span>
                  <small>QUẢNG NGÃI · 2026</small>
                </div>

                <p className="orv-tcard-note">
                  Chỉnh sửa phom miễn phí tại cửa hàng và miễn phí vận chuyển toàn quốc cho đơn từ 2.000.000₫.
                </p>
              </Link>

              {/* Card 3: Vertical Lookbook Portrait */}
              <Link to="/collections" className="orv-tcard orv-tcard--portrait">
                <img src="/images/prod-knit.jpg" alt="Lookbook NOIRÉ 2026" loading="lazy" />
                <div className="orv-tcard-portrait-scrim" />
                <div className="orv-tcard-portrait-cap">
                  <span>LOOKBOOK</span>
                  <strong>Thu – Đông 2026</strong>
                </div>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 5. LIGHT ALABASTER STOREFRONT SHEET (REAL FULL-STACK E-COMMERCE) */}
      <div className="orv-store-sheet">
        {/* New Arrivals */}
        <section className="section">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="ed-index">[ 01 ] · MỚI RA MẮT</span>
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

        {/* Categories Bento Grid */}
        <section className="section section-white">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="ed-index">[ 02 ] · CHUYÊN MỤC</span>
                <h2 className="section-title">Danh mục trang phục</h2>
              </div>
              <Link to="/shop" className="section-link">
                Tất cả {catalogCount} mẫu <ArrowRight size={14} />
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

        {/* Best Sellers */}
        <section className="section">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="ed-index">[ 03 ] · ĐƯỢC YÊU THÍCH</span>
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

        {/* Smart Size Assistant */}
        <section className="section section-white" id="smart-fit">
          <div className="container">
            <div className="fit-lab">
              <div>
                <span className="ed-index ed-index--light">[ 04 ] · TƯ VẤN KÍCH CỠ</span>
                <h2 className="section-title" style={{ color: '#F5F2EC', marginBottom: 14 }}>
                  Chọn size chuẩn theo dáng người
                </h2>
                <p style={{ color: 'rgba(245,242,236,0.74)', marginBottom: 28, maxWidth: 460 }}>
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
                  <div style={{ fontSize: 13, color: 'rgba(245,242,236,0.76)', marginBottom: 10 }}>
                    Phong cách phom dáng:
                  </div>
                  <div className="fit-pills">
                    {(
                      [
                        ['slim', 'Ôm gọn dáng'],
                        ['regular', 'Tiêu chuẩn'],
                        ['relaxed', 'Thoải mái'],
                      ] as const
                    ).map(([key, label]) => (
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
                <span className="eyebrow" style={{ color: 'var(--champagne)' }}>
                  Gợi ý tham khảo
                </span>
                <div className="fit-size-big">{fitResult.size}</div>
                <div style={{ fontSize: 13.5, color: 'rgba(245,242,236,0.85)' }}>
                  Áo <strong style={{ color: '#fff' }}>{fitResult.size}</strong> · Quần{' '}
                  <strong style={{ color: '#fff' }}>{fitResult.pant}</strong> · Suit{' '}
                  <strong style={{ color: '#fff' }}>EU {fitResult.eu}</strong>
                </div>
                <p style={{ margin: 0, fontSize: 13.5, color: 'rgba(245,242,236,0.78)', lineHeight: 1.65 }}>
                  {fitResult.note}
                </p>
                <Link to={`/shop?size=${fitResult.size}`} className="orv-btn-ivory full" style={{ marginTop: 8 }}>
                  <span>Xem trang phục cỡ {fitResult.size}</span>
                  <span className="orv-btn-disc-dark" aria-hidden="true">
                    <ArrowUpRight size={14} />
                  </span>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Newsletter */}
        <section className="section">
          <div className="container">
            <div className="newsletter-box">
              <span className="ed-index">[ 05 ] · THÀNH VIÊN ATELIER</span>
              <h2 className="section-title" style={{ marginTop: 8 }}>
                Nhận ưu đãi thành viên mới
              </h2>
              <p className="muted" style={{ maxWidth: 460, margin: '12px auto 0' }}>
                Nhận thông báo bộ sưu tập mới và mã giảm 10% (NOIRE10) cho đơn hàng từ 2.000.000₫.
              </p>
              <form className="newsletter-form" onSubmit={(e) => void handleSubscribe(e)}>
                <label htmlFor="newsletter-email" className="sr-only">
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
      </div>
    </>
  )
}
