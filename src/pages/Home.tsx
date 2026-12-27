import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  Ruler,
  ShoppingBag,
  Truck,
} from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { apiRequest, formatVnd } from '../api'
import { MediaPlaceholder } from '../components/MediaBox'
import { ProductCard } from '../components/ProductCard'
import { useStore } from '../context/StoreContext'
import type { CategorySlug, Product } from '../types'
import { getProductVariantStock, pickFirstInStockSize } from '../utils/inventory'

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

/* ---------- 1. Occasion Wardrobe Matrix ---------- */
interface OccasionEdit {
  id: string
  label: string
  index: string
  tagline: string
  shopQuery: string
  categories: CategorySlug[]
  preferredSkus: string[]
}

const OCCASION_EDITS: OccasionEdit[] = [
  {
    id: 'evening',
    label: 'Tiệc tối & Sự kiện',
    index: '01',
    tagline: 'Tuxedo ve lụa satin, suit 3 mảnh len Biella và sơ mi dạ tiệc chuẩn phom cho không gian trang trọng.',
    shopQuery: '/shop?category=suits',
    categories: ['suits', 'long-sleeve'],
    preferredSkus: ['NR-SU-01', 'NR-SU-03', 'NR-SU-04', 'NR-LS-06'],
  },
  {
    id: 'office',
    label: 'Công sở chuẩn mực',
    index: '02',
    tagline: 'Blazer cấu trúc vai mềm phối sơ mi cotton Ai Cập Giza 87 và quần âu đứng phom suốt ngày làm việc.',
    shopQuery: '/shop?category=long-sleeve',
    categories: ['long-sleeve', 'suits', 'trousers'],
    preferredSkus: ['NR-SU-02', 'NR-LS-01', 'NR-LS-03', 'NR-TR-08'],
  },
  {
    id: 'winter',
    label: 'Thu – Đông giữ ấm',
    index: '03',
    tagline: 'Phối lớp gọn gàng giữa áo len Cashmere 2-ply, áo khoác chống nước và quần nhung tăm ấm áp.',
    shopQuery: '/shop?category=outerwear',
    categories: ['outerwear', 'long-sleeve', 'trousers'],
    preferredSkus: ['NR-OW-02', 'NR-LS-02', 'NR-LS-04', 'NR-OW-04'],
  },
  {
    id: 'weekend',
    label: 'Cuối tuần tối giản',
    index: '04',
    tagline: 'Áo thun Supima 260gsm, polo dệt kim Ý và quần tối giản nhẹ tênh cho nhịp sống thư thái.',
    shopQuery: '/shop?category=short-sleeve',
    categories: ['short-sleeve', 'trousers', 'shorts'],
    preferredSkus: ['NR-SS-01', 'NR-SS-02', 'NR-SS-03', 'NR-SS-05'],
  },
]

/* ---------- 2. Contextual Shop The Look Outfits (Verified Garment-to-Photo Mapping) ---------- */
interface LookPin {
  sku: string
  num: string
  x: number
  y: number
  role: string
}

interface CuratedLook {
  id: string
  code: string
  title: string
  season: string
  image: string
  summary: string
  pins: LookPin[]
}

const CURATED_LOOKS: CuratedLook[] = [
  {
    id: 'smoking',
    code: 'LOOK 01',
    title: 'Dạ Tiệc Le Smoking',
    season: 'Lễ phục tối · Thu – Đông 2026',
    image: '/images/hero-smoking.jpg',
    summary: 'Cấu trúc tuxedo ve nhọn lụa satin đi cùng sơ mi lụa trắng sứ tạo tỷ lệ vai đứng sắc nét.',
    pins: [
      { sku: 'NR-SU-01', num: '01', x: 41, y: 52, role: 'Bộ lễ phục chính' },
      { sku: 'NR-LS-06', num: '02', x: 60, y: 34, role: 'Sơ mi mặc trong' },
    ],
  },
  {
    id: 'cashmere',
    code: 'LOOK 02',
    title: 'Cashmere Thu – Đông',
    season: 'Phối lớp len Ý · 2026',
    image: '/images/prod-knit.jpg',
    summary: 'Áo len cổ lọ Cashmere 2-ply màu trắng ngà kết hợp quần dài tối màu mang lại cảm giác ấm áp mà nhẹ vai.',
    pins: [
      { sku: 'NR-LS-02', num: '01', x: 47, y: 42, role: 'Áo len cổ lọ' },
      { sku: 'NR-TR-10', num: '02', x: 52, y: 71, role: 'Quần dài phối cùng' },
    ],
  },
  {
    id: 'tailoring',
    code: 'LOOK 03',
    title: 'Công Sở May Đo',
    season: 'Sartorial Daily · 2026',
    image: '/images/blazer-black.jpg',
    summary: 'Blazer đen len Ý vai mềm phối sơ mi cotton Ai Cập Giza 87 và quần dài phom thẳng cho ngày họp quan trọng.',
    pins: [
      { sku: 'NR-SU-02', num: '01', x: 34, y: 48, role: 'Áo khoác Blazer' },
      { sku: 'NR-LS-01', num: '02', x: 54, y: 28, role: 'Sơ mi công sở' },
      { sku: 'NR-TR-08', num: '03', x: 52, y: 71, role: 'Quần dài may đo' },
    ],
  },
]

/* ---------- 3. Quiet Luxury Palette Moods ---------- */
const PALETTE_MOODS = [
  {
    id: 'den',
    name: 'Đen Obsidian',
    code: '#15171E',
    note: 'Tuxedo, Blazer len Ý & áo thun Heavyweight tối giản',
    keywords: ['den', 'obsidian', 'midnight', 'charcoal'],
  },
  {
    id: 'trang',
    name: 'Trắng Ngà & Kem',
    code: '#EDE8DF',
    note: 'Cashmere 2-ply nguyên bản, sơ mi Giza 87 & Supima',
    keywords: ['trang', 'kem', 'ivory', 'alabaster'],
  },
  {
    id: 'xanh',
    name: 'Xanh Navy Đêm',
    code: '#1E3A6D',
    note: 'Suit doanh nhân Biella, polo dệt kim & sơ mi kẻ sọc',
    keywords: ['xanh', 'navy', 'cobalt', 'chambray', 'olive', 'caro'],
  },
  {
    id: 'be',
    name: 'Be Cát & Khaki',
    code: '#B8956A',
    note: 'Quần âu linen, chino chuẩn phom & áo khoác đất nung',
    keywords: ['be', 'camel', 'khaki', 'vang', 'cat', 'nau'],
  },
  {
    id: 'do',
    name: 'Đỏ Rượu Bordeaux',
    code: '#63161C',
    note: 'Điểm nhấn polo Piqué cổ Đức và lớp phối Thu – Đông',
    keywords: ['do', 'bordeaux', 'ruou'],
  },
] as const

/* ---------- 4. Atelier Editorial Journal ---------- */
const JOURNAL_STORIES = [
  {
    num: '01',
    tag: 'CHẤT LIỆU',
    readTime: '3 phút đọc',
    title: 'Cách nhận biết len Virgin Super 130s và sợi pha công nghiệp',
    excerpt: 'Độ đàn hồi tự nhiên sau khi nắm nhẹ, độ thoáng khí vùng vai và lý do sợi len chải kỹ giữ phom bền bỉ nhiều năm.',
    image: '/images/knit-black.jpg',
    to: '/about#atelier-fabrics',
  },
  {
    num: '02',
    tag: 'TỶ LỆ PHOM DÁNG',
    readTime: '4 phút đọc',
    title: 'Quy tắc độ dài tay áo vest và nếp rủ ống quần âu chuẩn mực',
    excerpt: 'Chỉ 1.5 cm cổ tay áo sơ mi lộ ra và độ chạm nhẹ trên mu giày tạo nên khác biệt lớn trong tổng thể bộ suit.',
    image: '/images/trousers-beige.jpg',
    to: '/collections',
  },
  {
    num: '03',
    tag: 'DỊCH VỤ TẠI SHOP',
    readTime: '128 Quang Trung',
    title: 'Trải nghiệm thử đồ riêng & chỉnh phom miễn phí 30 ngày tại Quảng Ngãi',
    excerpt: 'Đặt trước khung giờ để đội ngũ NOIRÉ chuẩn bị sẵn mẫu và cỡ đồ phù hợp vóc dáng của bạn ngay khi ghé shop.',
    image: '/images/atelier-craft.jpg',
    to: '/contact',
  },
] as const

function normVi(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
}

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
  const { products, categories, addToCart, notify } = useStore()
  const reduceMotion = useReducedMotion()

  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [heroImgSrc, setHeroImgSrc] = useState(HERO_EDITORIAL_IMG)
  const [heroImgReady, setHeroImgReady] = useState(false)
  const [studioImgSrc, setStudioImgSrc] = useState(STUDIO_FEED_IMG)
  const [parallaxY, setParallaxY] = useState(0)

  const [spotlightIdx, setSpotlightIdx] = useState(0)
  const [activeOccasionId, setActiveOccasionId] = useState<string>(OCCASION_EDITS[0].id)
  const [activeLookId, setActiveLookId] = useState<string>(CURATED_LOOKS[0].id)
  const [activePinNum, setActivePinNum] = useState<string>('01')
  const [lookSizes, setLookSizes] = useState<Record<string, string>>({})
  const [activePaletteId, setActivePaletteId] = useState<(typeof PALETTE_MOODS)[number]['id']>('den')

  const [height, setHeight] = useState(175)
  const [weight, setWeight] = useState(70)
  const [fitPref, setFitPref] = useState<'slim' | 'regular' | 'relaxed'>('regular')

  const isOpenNow = useMemo(() => isBoutiqueOpenNow(), [])

  const spotlightList = useMemo(() => {
    const preferredSkus = ['NR-SU-01', 'NR-LS-02', 'NR-SU-02', 'NR-OW-02']
    const picked: Product[] = []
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

  // Occasion Wardrobe Products (verified images prioritized)
  const activeOccasion = OCCASION_EDITS.find((o) => o.id === activeOccasionId) ?? OCCASION_EDITS[0]
  const occasionProducts = useMemo(() => {
    const picked: Product[] = []
    for (const sku of activeOccasion.preferredSkus) {
      const found = products.find((p) => p.sku === sku && p.colors[0]?.image)
      if (found) picked.push(found)
    }
    if (picked.length < 4) {
      for (const p of products) {
        if (picked.length >= 4) break
        if (
          activeOccasion.categories.includes(p.category) &&
          p.colors[0]?.image &&
          !picked.some((x) => x.id === p.id)
        ) {
          picked.push(p)
        }
      }
    }
    return picked.slice(0, 4)
  }, [activeOccasion, products])

  // Shop The Look resolved products
  const activeLook = CURATED_LOOKS.find((l) => l.id === activeLookId) ?? CURATED_LOOKS[0]
  const activeLookItems = useMemo(() => {
    return activeLook.pins
      .map((pin) => {
        const prod = products.find((p) => p.sku === pin.sku)
        return prod ? { pin, product: prod } : null
      })
      .filter((x): x is { pin: LookPin; product: Product } => x !== null)
  }, [activeLook, products])

  const lookTotal = useMemo(
    () => activeLookItems.reduce((sum, item) => sum + item.product.price, 0),
    [activeLookItems],
  )

  // Quiet Luxury Palette Explorer products (deduplicated by photo & diversified across categories)
  const activePalette = PALETTE_MOODS.find((m) => m.id === activePaletteId) ?? PALETTE_MOODS[0]
  const paletteProducts = useMemo(() => {
    const candidates = products
      .map((p) => {
        const matchedColor = p.colors.find((c) => {
          if (!c.image) return false
          const n = normVi(c.name)
          return activePalette.keywords.some((kw) => n.includes(kw))
        })
        return matchedColor ? { product: p, img: matchedColor.image } : null
      })
      .filter((x): x is { product: Product; img: string } => x !== null)

    const picked: Product[] = []
    const seenImgs = new Set<string>()
    const seenCats = new Set<string>()

    // Pass 1: prefer unique photo AND unique category for editorial variety
    for (const c of candidates) {
      if (picked.length >= 4) break
      if (!seenImgs.has(c.img) && !seenCats.has(c.product.category)) {
        seenImgs.add(c.img)
        seenCats.add(c.product.category)
        picked.push(c.product)
      }
    }
    // Pass 2: fill remaining slots with unique photos
    for (const c of candidates) {
      if (picked.length >= 4) break
      if (!seenImgs.has(c.img) && !picked.some((x) => x.id === c.product.id)) {
        seenImgs.add(c.img)
        picked.push(c.product)
      }
    }
    // Pass 3: fallback if a niche color (like Bordeaux) has fewer unique photos
    for (const c of candidates) {
      if (picked.length >= 4) break
      if (!picked.some((x) => x.id === c.product.id)) {
        picked.push(c.product)
      }
    }
    return picked
  }, [activePalette, products])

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

  function getSelectedLookSize(prod: Product): string {
    const colorName = prod.colors[0]?.name ?? 'Mặc định'
    return pickFirstInStockSize(
      prod,
      colorName,
      lookSizes[prod.id] ?? prod.sizes[Math.min(1, prod.sizes.length - 1)] ?? prod.sizes[0] ?? 'M',
    )
  }

  function handleAddSingleLookItem(prod: Product) {
    const size = getSelectedLookSize(prod)
    const variant = prod.colors[0]
    addToCart(prod.id, size, variant?.name ?? 'Mặc định', variant?.image || '', 1)
  }

  function handleAddCompleteLook() {
    let addedCount = 0
    for (const { product } of activeLookItems) {
      const size = getSelectedLookSize(product)
      const variant = product.colors[0]
      if (addToCart(product.id, size, variant?.name ?? 'Mặc định', variant?.image || '', 1)) {
        addedCount++
      }
    }
    if (addedCount > 0) {
      notify(`Đã thêm trọn bộ "${activeLook.title}" (${addedCount} món) vào giỏ hàng.`, 'gold')
    }
  }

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

          <div className="orv-hem-marks" aria-hidden="true">
            <span>BIELLA WOOL</span>
            <span>·</span>
            <span>CASHMERE 2-PLY</span>
            <span>·</span>
            <span>GIZA 87</span>
          </div>
        </div>

        <div className="orv-hero-grid">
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
                <p>Trang phục nam may đo sắc nét từ len Ý, cashmere 2-ply và cotton Ai Cập.</p>
                <div className="orv-cta-group">
                  <Link to="/shop" className="orv-btn-solid">
                    <span>Khám phá cửa hàng</span>
                    <span className="orv-btn-disc" aria-hidden="true">
                      <ArrowUpRight size={14} />
                    </span>
                  </Link>
                  <a href="#shop-the-look" className="orv-btn-ghost">
                    <ShoppingBag size={14} />
                    <span>Phối trọn bộ</span>
                  </a>
                </div>
              </motion.div>
            </div>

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

      {/* 3. SCROLL-REACTIVE EDITORIAL MANIFESTO */}
      <ScrollManifesto />

      {/* 4. BORDERED ARCHITECTURAL ATELIER PANEL */}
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

      {/* 5. LIGHT ALABASTER STOREFRONT SHEET 1 */}
      <div className="orv-store-sheet">
        {/* [01] New Arrivals */}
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

        {/* [02] NEW — Interactive Occasion Wardrobe Selector (2026 Digital Flagship Trend) */}
        <section className="section section-white" id="occasion-edit">
          <div className="container">
            <div className="section-head" style={{ marginBottom: 26 }}>
              <div>
                <span className="ed-index">[ 02 ] · CHỌN THEO DỊP</span>
                <h2 className="section-title">Tủ đồ cho từng bối cảnh</h2>
              </div>
              <Link to={activeOccasion.shopQuery} className="section-link">
                Xem gợi ý {activeOccasion.label} <ArrowRight size={14} />
              </Link>
            </div>

            <div className="ed-occasion-bar" role="tablist" aria-label="Chọn bối cảnh trang phục">
              {OCCASION_EDITS.map((occ) => {
                const isActive = occ.id === activeOccasionId
                return (
                  <button
                    key={occ.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`ed-occasion-pill${isActive ? ' is-active' : ''}`}
                    onClick={() => setActiveOccasionId(occ.id)}
                  >
                    <span className="num">{occ.index}</span>
                    <span>{occ.label}</span>
                  </button>
                )
              })}
            </div>

            <p className="ed-occasion-note">{activeOccasion.tagline}</p>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeOccasion.id}
                className="product-grid"
                initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                {occasionProducts.map((p, idx) => (
                  <ProductCard key={p.id} product={p} index={idx} />
                ))}
              </motion.div>
            </AnimatePresence>
          </div>
        </section>

        {/* [03] NEW — Interactive Shop The Look Studio (Hotspots + Inline Size Picker + Bundle Add) */}
        <section className="section" id="shop-the-look">
          <div className="container">
            <div className="section-head" style={{ marginBottom: 28 }}>
              <div>
                <span className="ed-index">[ 03 ] · PHỐI ĐỒ TRỌN BỘ</span>
                <h2 className="section-title">Chạm điểm ghim — chọn size &amp; mua trọn bộ</h2>
              </div>
              <div className="ed-stl-switcher" role="tablist" aria-label="Chọn bộ phối đồ">
                {CURATED_LOOKS.map((look) => (
                  <button
                    key={look.id}
                    type="button"
                    role="tab"
                    aria-selected={look.id === activeLookId}
                    className={`ed-stl-tab${look.id === activeLookId ? ' is-active' : ''}`}
                    onClick={() => {
                      setActiveLookId(look.id)
                      setActivePinNum('01')
                    }}
                  >
                    {look.code}
                  </button>
                ))}
              </div>
            </div>

            <div className="ed-stl-grid">
              {/* Left Interactive Campaign Frame with Garment Hotspots */}
              <div className="ed-stl-stage">
                <img key={activeLook.image} src={activeLook.image} alt={activeLook.title} />
                <div className="ed-stl-stage-scrim" />

                {activeLook.pins.map((pin) => {
                  const isActive = activePinNum === pin.num
                  return (
                    <button
                      key={`${activeLook.id}-${pin.num}`}
                      type="button"
                      className={`ed-stl-pin${isActive ? ' is-active' : ''}`}
                      style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                      onClick={() => setActivePinNum(pin.num)}
                      aria-label={`Xem món ${pin.num}: ${pin.role}`}
                    >
                      <span className="num">{pin.num}</span>
                    </button>
                  )
                })}

                <div className="ed-stl-stage-caption">
                  <span>{activeLook.season}</span>
                  <strong>{activeLook.title}</strong>
                </div>
              </div>

              {/* Right Outfit Breakdown with Explicit Per-Item Size Chips + Bundle CTA */}
              <div className="ed-stl-panel">
                <div className="ed-stl-panel-head">
                  <div>
                    <span className="ed-index">{activeLook.code} · {activeLookItems.length} MÓN PHỐI CÙNG</span>
                    <h3 className="serif" style={{ fontSize: 28, margin: '4px 0 6px', letterSpacing: '-0.03em' }}>
                      {activeLook.title}
                    </h3>
                    <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.65 }}>
                      {activeLook.summary}
                    </p>
                  </div>
                </div>

                <div className="ed-stl-items">
                  {activeLookItems.map(({ pin, product }) => {
                    const selectedSize = getSelectedLookSize(product)
                    const isFocused = activePinNum === pin.num
                    const v = product.colors[0]
                    return (
                      <div
                        key={product.id}
                        className={`ed-stl-item${isFocused ? ' is-focused' : ''}`}
                        onMouseEnter={() => setActivePinNum(pin.num)}
                      >
                        <Link to={`/product/${product.slug}`} className="ed-stl-thumb">
                          {v?.image ? (
                            <img src={v.image} alt={product.name} loading="lazy" />
                          ) : (
                            <MediaPlaceholder compact style={{ width: '100%', height: '100%' }} />
                          )}
                          <span className="ed-stl-thumb-num num">{pin.num}</span>
                        </Link>

                        <div className="ed-stl-meta">
                          <span className="ed-stl-role">{pin.role}</span>
                          <Link to={`/product/${product.slug}`} className="ed-stl-name">
                            {product.name}
                          </Link>
                          <div className="ed-stl-price num">{formatVnd(product.price)}</div>

                          <div className="ed-stl-size-row" aria-label={`Chọn kích cỡ cho ${product.name}`}>
                            {product.sizes.slice(0, 5).map((s) => {
                              const szStock = getProductVariantStock(product, v?.name ?? 'Mặc định', s)
                              const soldOut = szStock <= 0
                              return (
                                <button
                                  key={s}
                                  type="button"
                                  disabled={soldOut}
                                  title={soldOut ? `Tạm hết cỡ ${s}` : `Còn ${szStock} sản phẩm`}
                                  className={`ed-stl-size-chip${selectedSize === s ? ' is-active' : ''}`}
                                  style={soldOut ? { opacity: 0.38, textDecoration: 'line-through', cursor: 'not-allowed' } : undefined}
                                  onClick={() => setLookSizes((prev) => ({ ...prev, [product.id]: s }))}
                                >
                                  {s}
                                </button>
                              )
                            })}
                          </div>
                        </div>

                        <button
                          type="button"
                          className="ed-stl-add-one"
                          disabled={getProductVariantStock(product, v?.name ?? 'Mặc định', selectedSize) <= 0}
                          onClick={() => handleAddSingleLookItem(product)}
                          aria-label={`Thêm ${product.name} cỡ ${selectedSize} vào giỏ`}
                        >
                          <Plus size={14} />
                          <span>{getProductVariantStock(product, v?.name ?? 'Mặc định', selectedSize) <= 0 ? 'Hết' : 'Thêm'}</span>
                        </button>
                      </div>
                    )
                  })}
                </div>

                {activeLookItems.length > 0 && (
                  <div className="ed-stl-bundle-bar">
                    <div>
                      <span className="muted" style={{ fontSize: 12, display: 'block' }}>
                        Tổng giá trị trọn bộ ({activeLookItems.length} món)
                      </span>
                      <strong className="num" style={{ fontSize: 20, letterSpacing: '-0.02em' }}>
                        {formatVnd(lookTotal)}
                      </strong>
                    </div>
                    <button type="button" className="orv-btn-solid" onClick={handleAddCompleteLook}>
                      <span>Thêm trọn bộ vào giỏ</span>
                      <span className="orv-btn-disc" aria-hidden="true">
                        <ShoppingBag size={14} />
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* [04] Categories Bento Grid */}
        <section className="section section-white">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="ed-index">[ 04 ] · CHUYÊN MỤC</span>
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
      </div>

      {/* 6. PURE OBSIDIAN BAND — [05] NEW QUIET LUXURY PALETTE EXPLORER */}
      <section className="ed-palette-band" id="palette-explorer">
        <div className="container">
          <div className="section-head" style={{ marginBottom: 28 }}>
            <div>
              <span className="ed-index ed-index--light">[ 05 ] · BẢNG MÀU CHỦ ĐẠO</span>
              <h2 className="section-title" style={{ color: '#F5F2EC' }}>
                Khám phá tủ đồ theo sắc thái
              </h2>
            </div>
            <Link to={`/shop?colorGroup=${activePalette.id}`} className="ed-link-light">
              Xem toàn bộ gam {activePalette.name} <ArrowRight size={14} />
            </Link>
          </div>

          <div className="ed-palette-strip" role="tablist" aria-label="Chọn bảng màu trang phục">
            {PALETTE_MOODS.map((mood) => {
              const isActive = mood.id === activePaletteId
              return (
                <button
                  key={mood.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`ed-palette-card${isActive ? ' is-active' : ''}`}
                  onClick={() => setActivePaletteId(mood.id)}
                >
                  <span className="ed-palette-swatch" style={{ background: mood.code }} aria-hidden="true" />
                  <div className="ed-palette-copy">
                    <strong>{mood.name}</strong>
                    <span className="num">{mood.code}</span>
                  </div>
                </button>
              )
            })}
          </div>

          <p className="ed-palette-note">{activePalette.note}</p>

          <div className="ed-palette-products">
            {paletteProducts.map((p, idx) => (
              <ProductCard key={`${activePalette.id}-${p.id}`} product={p} index={idx} activeColorGroup={activePalette.id} />
            ))}
          </div>
        </div>
      </section>

      {/* 7. LIGHT ALABASTER STOREFRONT SHEET 2 */}
      <div className="orv-store-sheet">
        {/* [06] Best Sellers */}
        <section className="section">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="ed-index">[ 06 ] · ĐƯỢC YÊU THÍCH</span>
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

        {/* [07] Smart Size Assistant */}
        <section className="section section-white" id="smart-fit">
          <div className="container">
            <div className="fit-lab">
              <div>
                <span className="ed-index ed-index--light">[ 07 ] · TƯ VẤN KÍCH CỠ</span>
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

        {/* [08] NEW — Atelier Journal & Quiet Clienteling Strip */}
        <section className="section">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="ed-index">[ 08 ] · TẠP CHÍ ATELIER</span>
                <h2 className="section-title">Cẩm nang chất liệu &amp; phom dáng</h2>
              </div>
              <Link to="/about" className="section-link">
                Khám phá câu chuyện Atelier <ArrowRight size={14} />
              </Link>
            </div>

            <div className="ed-journal-grid">
              {JOURNAL_STORIES.map((story) => (
                <Link key={story.num} to={story.to} className="ed-journal-card">
                  <div className="ed-journal-media">
                    <img src={story.image} alt={story.title} loading="lazy" />
                    <span className="ed-journal-tag">{story.tag}</span>
                  </div>
                  <div className="ed-journal-body">
                    <div className="ed-journal-meta">
                      <span className="num">{story.num}</span>
                      <span>·</span>
                      <span>{story.readTime}</span>
                    </div>
                    <h3>{story.title}</h3>
                    <p>{story.excerpt}</p>
                    <span className="ed-journal-more">
                      Đọc chi tiết <ArrowUpRight size={14} />
                    </span>
                  </div>
                </Link>
              ))}
            </div>

            {/* Quiet Clienteling Service Pillars */}
            <div className="ed-clienteling-strip">
              <div className="ed-client-item">
                <Truck size={18} strokeWidth={1.6} />
                <div>
                  <strong>Miễn phí giao hàng toàn quốc</strong>
                  <span>Áp dụng cho mọi đơn từ 2.000.000₫, đóng gói hộp cứng chữ ký.</span>
                </div>
              </div>
              <div className="ed-client-item">
                <RefreshCw size={18} strokeWidth={1.6} />
                <div>
                  <strong>Chỉnh phom &amp; đổi size 30 ngày</strong>
                  <span>Hỗ trợ lên gấu quần, chỉnh tay áo miễn phí tại 128 Quang Trung.</span>
                </div>
              </div>
              <div className="ed-client-item">
                <Calendar size={18} strokeWidth={1.6} />
                <div>
                  <strong>Đặt lịch thử đồ riêng tư</strong>
                  <span>Chọn sẵn khung giờ tại cửa hàng TP. Quảng Ngãi không cần chờ đợi.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* [09] Newsletter */}
        <section className="section section-white" style={{ paddingTop: 48 }}>
          <div className="container">
            <div className="newsletter-box">
              <span className="ed-index">[ 09 ] · THÀNH VIÊN ATELIER</span>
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

      {/* Hidden Ruler helper link anchor compatibility */}
      <span className="sr-only">
        <Ruler size={1} />
      </span>
    </>
  )
}
