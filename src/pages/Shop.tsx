import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Grid2X2, LayoutGrid, Search, SlidersHorizontal, X } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { apiRequest } from '../api'
import { ProductCard } from '../components/ProductCard'
import { useStore } from '../context/StoreContext'
import type { CategorySlug, Product } from '../types'
import { getRecentlyViewedIds } from '../utils/recentlyViewed'

const PRICE_RANGES = [
  { id: 'all', label: 'Tất cả mức giá', min: '', max: '' },
  { id: 'under3', label: 'Dưới 3.000.000₫', min: '0', max: '3000000' },
  { id: '3to8', label: '3.000.000₫ – 8.000.000₫', min: '3000000', max: '8000000' },
  { id: 'over8', label: 'Trên 8.000.000₫', min: '8000000', max: '' },
]

const COLOR_GROUPS = [
  { id: 'den', label: 'Đen', hex: '#15171E' },
  { id: 'trang', label: 'Trắng & Kem', hex: '#F3EFE6' },
  { id: 'xanh', label: 'Xanh', hex: '#1E3A6D' },
  { id: 'be', label: 'Be & Nâu', hex: '#B8956A' },
  { id: 'xam', label: 'Xám', hex: '#5A5E63' },
  { id: 'do', label: 'Đỏ rượu', hex: '#63161C' },
]

const PAGE_SIZE = 12

export function Shop() {
  const { products: allProducts, categories } = useStore()
  const reduceMotion = useReducedMotion()
  const [params, setParams] = useSearchParams()
  const [cols, setCols] = useState<3 | 4>(3)
  const [filtered, setFiltered] = useState<Product[]>(allProducts)
  const [loading, setLoading] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [searchInput, setSearchInput] = useState(params.get('search') ?? '')

  const category = (params.get('category') ?? 'all') as CategorySlug | 'all'
  const size = params.get('size') ?? ''
  const colorGroup = params.get('colorGroup') ?? ''
  const priceId = params.get('price') ?? 'all'
  const sort = params.get('sort') ?? 'newest'
  const search = params.get('search') ?? ''
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1)

  const sizeOptions =
    category === 'shorts' || category === 'trousers'
      ? ['29', '30', '31', '32', '34']
      : category === 'suits'
        ? ['46', '48', '50', '52']
        : ['S', 'M', 'L', 'XL', '29', '30', '31', '32', '34', '46', '48', '50', '52']

  function setFilter(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (!v || v === 'all') next.delete(k)
      else next.set(k, v)
    }
    if (!('page' in patch)) next.delete('page')
    setParams(next, { replace: true })
  }

  useEffect(() => {
    if (!drawerOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [drawerOpen])

  useEffect(() => {
    setSearchInput(search)
  }, [search])

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (searchInput.trim() !== search) setFilter({ search: searchInput.trim() || null })
    }, 240)
    return () => window.clearTimeout(t)
  }, [searchInput, search])

  useEffect(() => {
    const range = PRICE_RANGES.find((r) => r.id === priceId) ?? PRICE_RANGES[0]
    const qs = new URLSearchParams()
    if (category !== 'all') qs.set('category', category)
    if (size) qs.set('size', size)
    if (colorGroup) qs.set('colorGroup', colorGroup)
    if (range.min) qs.set('minPrice', range.min)
    if (range.max) qs.set('maxPrice', range.max)
    if (search) qs.set('search', search)
    if (sort) qs.set('sort', sort)

    let active = true
    setLoading(true)
    apiRequest<Product[]>(`/api/products?${qs.toString()}`)
      .then((rows) => {
        if (active) setFiltered(rows)
      })
      .catch(() => {
        if (active) setFiltered([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [category, size, colorGroup, priceId, search, sort])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const activeCategoryName = categories.find((c) => c.slug === category)?.name
  const activePriceLabel = PRICE_RANGES.find((r) => r.id === priceId && r.id !== 'all')?.label
  const activeColorLabel = COLOR_GROUPS.find((c) => c.id === colorGroup)?.label

  const activeChips: { label: string; clear: () => void }[] = []
  if (activeCategoryName) activeChips.push({ label: activeCategoryName, clear: () => setFilter({ category: null }) })
  if (activePriceLabel) activeChips.push({ label: activePriceLabel, clear: () => setFilter({ price: null }) })
  if (size) activeChips.push({ label: `Cỡ ${size}`, clear: () => setFilter({ size: null }) })
  if (activeColorLabel) activeChips.push({ label: `Màu ${activeColorLabel}`, clear: () => setFilter({ colorGroup: null }) })
  if (search)
    activeChips.push({
      label: `"${search}"`,
      clear: () => {
        setSearchInput('')
        setFilter({ search: null })
      },
    })

  return (
    <div className="ed-page-paper">
      {/* Studio Paper Architectural Header */}
      <section className="ed-sub-banner">
        <div className="container">
          <div className="ed-sub-banner-top">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            >
              <span className="orv-dot-label">
                <i aria-hidden="true" /> (CATALOG · {allProducts.length || 64} THIẾT KẾ)
              </span>
              <h1 className="ed-sub-title">
                {activeCategoryName ?? 'CỬA HÀNG'}
                <sup className="ed-sub-sup num">({filtered.length})</sup>
              </h1>
              <p className="ed-sub-lead">
                Tuyển tập quần áo nam chuẩn phom — chọn chấm màu ngay trên từng thẻ sản phẩm để xem trực tiếp các phiên bản màu sắc.
              </p>
            </motion.div>

            <motion.div
              className="ed-shop-hero-search"
              initial={reduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            >
              <label htmlFor="shop-hero-search" className="sr-only">
                Tìm kiếm quần áo
              </label>
              <Search size={16} className="ed-shop-search-icon" aria-hidden="true" />
              <input
                id="shop-hero-search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm nhanh: áo thun, quần đùi, suit..."
              />
              {searchInput && (
                <button
                  type="button"
                  className="ed-shop-search-clear"
                  onClick={() => {
                    setSearchInput('')
                    setFilter({ search: null })
                  }}
                  aria-label="Xoá từ khoá tìm kiếm"
                >
                  <X size={14} />
                </button>
              )}
            </motion.div>
          </div>

          {/* Horizontal Quick Category Pill Strip */}
          <div className="ed-cat-rail" role="navigation" aria-label="Chọn nhanh danh mục">
            <button
              type="button"
              className={`ed-cat-pill${category === 'all' ? ' is-active' : ''}`}
              onClick={() => setFilter({ category: null, size: null })}
            >
              <span>Tất cả</span>
              <em className="num">{allProducts.length}</em>
            </button>
            {categories.map((c) => (
              <button
                key={c.slug}
                type="button"
                className={`ed-cat-pill${category === c.slug ? ' is-active' : ''}`}
                onClick={() => setFilter({ category: c.slug, size: null })}
              >
                <span>{c.name}</span>
                <em className="num">{allProducts.filter((p) => p.category === c.slug).length}</em>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Sculpted Alabaster Storefront Sheet */}
      <div className="ed-sub-sheet">
        <div className="container" style={{ paddingTop: 28, paddingBottom: 92 }}>
          {drawerOpen && <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} />}

          <div className="shop-layout">
            <aside className={`filter-panel ed-filter-rail${drawerOpen ? ' open' : ''}`} aria-label="Bộ lọc sản phẩm">
              <div className="filter-drawer-head">
                <strong className="serif" style={{ fontSize: 19 }}>
                  Bộ lọc sản phẩm
                </strong>
                <button
                  type="button"
                  className="icon-action"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Đóng bộ lọc"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="filter-block">
                <h4>
                  <label htmlFor="shop-search-input">Tìm nhanh</label>
                </h4>
                <div style={{ position: 'relative' }}>
                  <Search
                    size={14}
                    style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--stone)' }}
                  />
                  <input
                    id="shop-search-input"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="ao thun, quan dui, suit..."
                    className="ed-filter-input"
                  />
                </div>
              </div>

              <div className="filter-block">
                <h4>Danh mục quần áo</h4>
                <div className="filter-list">
                  <button
                    type="button"
                    className={`filter-btn${category === 'all' ? ' active' : ''}`}
                    onClick={() => setFilter({ category: null, size: null })}
                  >
                    <span>Tất cả quần áo</span>
                    <span className="num">{allProducts.length}</span>
                  </button>
                  {categories.map((c) => (
                    <button
                      key={c.slug}
                      type="button"
                      className={`filter-btn${category === c.slug ? ' active' : ''}`}
                      onClick={() => setFilter({ category: c.slug, size: null })}
                    >
                      <span>{c.name}</span>
                      <span className="num">{allProducts.filter((p) => p.category === c.slug).length}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="filter-block">
                <h4>Khoảng giá</h4>
                <div className="filter-list">
                  {PRICE_RANGES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className={`filter-btn${priceId === r.id ? ' active' : ''}`}
                      onClick={() => setFilter({ price: r.id })}
                    >
                      <span>{r.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="filter-block">
                <h4>Kích cỡ</h4>
                <div className="chip-row">
                  {sizeOptions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`size-chip${size === s ? ' active' : ''}`}
                      onClick={() => setFilter({ size: size === s ? null : s })}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="filter-block">
                <h4>Nhóm màu sắc</h4>
                <div className="color-ring-list" style={{ gap: 8 }}>
                  {COLOR_GROUPS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`color-ring-item${colorGroup === c.id ? ' active' : ''}`}
                      style={{ padding: '4px 10px 4px 5px', fontSize: 12.5 }}
                      onClick={() => setFilter({ colorGroup: colorGroup === c.id ? null : c.id })}
                    >
                      <span className="color-ring-swatch" style={{ width: 16, height: 16, background: c.hex }} />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="filter-drawer-foot">
                <button type="button" className="btn-lux sm full" onClick={() => setDrawerOpen(false)}>
                  Áp dụng bộ lọc ({filtered.length} mẫu)
                </button>
                {activeChips.length > 0 && (
                  <button
                    type="button"
                    className="btn-lux outline sm full"
                    onClick={() => {
                      setSearchInput('')
                      setParams(new URLSearchParams(), { replace: true })
                      setDrawerOpen(false)
                    }}
                  >
                    Xoá toàn bộ bộ lọc
                  </button>
                )}
              </div>

              {activeChips.length > 0 && (
                <button
                  type="button"
                  className="btn-lux outline sm full desktop-clear-filters"
                  onClick={() => {
                    setSearchInput('')
                    setParams(new URLSearchParams(), { replace: true })
                  }}
                >
                  Xoá toàn bộ bộ lọc
                </button>
              )}
            </aside>

            <div>
              <div className="shop-bar ed-shop-toolbar">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-lux sm mobile-filter-trigger"
                    onClick={() => setDrawerOpen(true)}
                  >
                    <SlidersHorizontal size={14} /> Bộ lọc{activeChips.length > 0 ? ` (${activeChips.length})` : ''}
                  </button>
                  <div className="muted" style={{ fontSize: 13.5 }}>
                    {loading ? (
                      'Đang tải sản phẩm…'
                    ) : (
                      <>
                        Hiển thị <strong style={{ color: 'var(--obsidian)' }}>{pageItems.length}</strong> /{' '}
                        <span className="num">{filtered.length}</span> thiết kế
                      </>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <select
                    className="select-lux"
                    value={sort}
                    onChange={(e) => setFilter({ sort: e.target.value })}
                    aria-label="Sắp xếp sản phẩm"
                  >
                    <option value="newest">Sắp xếp: Mới nhất</option>
                    <option value="best">Sắp xếp: Bán chạy nhất</option>
                    <option value="price-asc">Giá: Thấp đến cao</option>
                    <option value="price-desc">Giá: Cao đến thấp</option>
                  </select>

                  <button
                    type="button"
                    className="size-chip desktop-only-grid-toggle"
                    onClick={() => setCols(cols === 3 ? 4 : 3)}
                    title="Chuyển lưới 3 / 4 cột"
                    aria-label="Chuyển kiểu lưới"
                  >
                    {cols === 3 ? <LayoutGrid size={15} /> : <Grid2X2 size={15} />}
                  </button>
                </div>
              </div>

              {activeChips.length > 0 && (
                <div className="active-filter-chips" aria-label="Bộ lọc đang áp dụng">
                  {activeChips.map((ch) => (
                    <button key={ch.label} type="button" className="active-chip" onClick={ch.clear}>
                      <span>{ch.label}</span>
                      <X size={13} />
                    </button>
                  ))}
                  <button
                    type="button"
                    className="active-chip"
                    style={{ borderStyle: 'dashed', color: 'var(--stone)' }}
                    onClick={() => {
                      setSearchInput('')
                      setParams(new URLSearchParams(), { replace: true })
                    }}
                  >
                    Xoá tất cả
                  </button>
                </div>
              )}

              {pageItems.length === 0 && !loading ? (
                <div className="panel-box" style={{ textAlign: 'center', padding: '64px 24px', border: '1px solid var(--line)', boxShadow: 'none' }}>
                  <p className="muted" style={{ marginBottom: 20 }}>
                    Không có mẫu quần áo phù hợp với bộ lọc hiện tại.
                  </p>
                  <button
                    type="button"
                    className="btn-lux"
                    onClick={() => {
                      setSearchInput('')
                      setParams(new URLSearchParams(), { replace: true })
                    }}
                  >
                    Xem toàn bộ {allProducts.length} mẫu
                  </button>
                </div>
              ) : (
                <>
                  <div
                    className={`product-grid${cols === 3 ? ' cols-3' : ''}`}
                    style={{ opacity: loading ? 0.55 : 1, transition: 'opacity 180ms' }}
                  >
                    {pageItems.map((p, idx) => (
                      <ProductCard key={p.id} product={p} index={idx} activeColorGroup={colorGroup || undefined} />
                    ))}
                  </div>

                  {totalPages > 1 && (
                    <div className="ed-pagination">
                      <button
                        type="button"
                        className="btn-lux outline sm"
                        disabled={safePage <= 1}
                        onClick={() => {
                          setFilter({ page: String(safePage - 1) })
                          window.scrollTo({ top: 180, behavior: 'smooth' })
                        }}
                      >
                        ‹ Trước
                      </button>
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                        <button
                          key={n}
                          type="button"
                          className={`ed-page-dot num${safePage === n ? ' is-active' : ''}`}
                          onClick={() => {
                            setFilter({ page: String(n) })
                            window.scrollTo({ top: 180, behavior: 'smooth' })
                          }}
                        >
                          {n}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="btn-lux outline sm"
                        disabled={safePage >= totalPages}
                        onClick={() => {
                          setFilter({ page: String(safePage + 1) })
                          window.scrollTo({ top: 180, behavior: 'smooth' })
                        }}
                      >
                        Sau ›
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {(() => {
            const recentProducts = getRecentlyViewedIds()
              .map((id) => allProducts.find((p) => p.id === id))
              .filter((p): p is Product => Boolean(p))
              .slice(0, 4)
            if (recentProducts.length === 0) return null
            return (
              <section style={{ marginTop: 76, paddingTop: 52, borderTop: '1px solid var(--line)' }}>
                <div className="section-head" style={{ marginBottom: 24 }}>
                  <div>
                    <span className="eyebrow">Tiếp tục hành trình</span>
                    <h2 className="section-title" style={{ marginTop: 4 }}>Sản phẩm bạn vừa xem</h2>
                  </div>
                </div>
                <div className="product-grid">
                  {recentProducts.map((p, i) => (
                    <ProductCard key={p.id} product={p} index={i} />
                  ))}
                </div>
              </section>
            )
          })()}
        </div>
      </div>
    </div>
  )
}
