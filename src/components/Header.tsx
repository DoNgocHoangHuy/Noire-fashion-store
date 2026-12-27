import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { ArrowUpRight, Heart, Menu, Search, Shield, ShoppingBag, User, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../context/StoreContext'
import { useFocusTrap } from '../utils/useFocusTrap'

const NAV_ITEMS = [
  { to: '/', label: 'Trang chủ' },
  { to: '/shop', label: 'Cửa hàng' },
  { to: '/collections', label: 'Bộ sưu tập' },
  { to: '/about', label: 'Về Atelier' },
  { to: '/contact', label: 'Liên hệ' },
]

export function Header() {
  const { pathname } = useLocation()
  const { cartCount, wishlist, setCartOpen, setSearchOpen, currentUser } = useStore()
  const [scrolled, setScrolled] = useState(false)
  const [hoveredNav, setHoveredNav] = useState<string | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const mobileMenuRef = useRef<HTMLDivElement>(null)
  useFocusTrap(mobileMenuRef, mobileOpen)

  const isStaffOrAdmin = currentUser && (currentUser.role === 'Admin' || currentUser.role === 'Staff')

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!mobileOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [mobileOpen])

  const activeNavTo =
    NAV_ITEMS.find((item) => (item.to === '/' ? pathname === '/' : pathname.startsWith(item.to)))?.to ?? null

  const pillTarget = hoveredNav ?? activeNavTo

  const mobileLinks = [
    { to: '/', label: 'Trang chủ' },
    { to: '/shop', label: 'Cửa hàng' },
    { to: '/collections', label: 'Bộ sưu tập mới' },
    { to: '/track-order', label: 'Tra cứu đơn hàng' },
    { to: '/wishlist', label: `Yêu thích${wishlist.length > 0 ? ` (${wishlist.length})` : ''}` },
    { to: '/cart', label: `Giỏ hàng (${cartCount})` },
    { to: '/account', label: currentUser ? `Tài khoản (${currentUser.fullName.split(' ').slice(-1)[0]})` : 'Đăng nhập / Tài khoản' },
    { to: '/about', label: 'Về NOIRÉ Atelier' },
    { to: '/contact', label: 'Liên hệ & Đặt lịch' },
    ...(isStaffOrAdmin ? [{ to: '/admin', label: 'Quản trị hệ thống' }] : []),
  ]

  return (
    <>
      <header className={`ed-header${scrolled ? ' is-scrolled' : ''}`}>
        <div className="ed-header-inner">
          {/* Left: Brand Pill + Sliding Segmented Nav Pill (Orvante Signature) */}
          <div className="ed-header-left">
            <button
              type="button"
              className="ed-mobile-burger"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>

            <Link to="/" className="ed-brand-pill" aria-label="NOIRÉ Men's Atelier">
              <svg className="ed-brand-glyph" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 19L11.5 5H15L7.5 19H4Z" fill="currentColor" />
                <path d="M12.5 19L16.5 11.5L20 19H12.5Z" fill="currentColor" opacity="0.55" />
              </svg>
              <span className="ed-brand-word">NOIRÉ</span>
            </Link>

            <nav
              className="ed-nav-pill"
              aria-label="Menu chính"
              onMouseLeave={() => setHoveredNav(null)}
            >
              {NAV_ITEMS.map((item) => {
                const isHighlight = pillTarget === item.to
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={`ed-nav-link${isHighlight ? ' is-active' : ''}`}
                    onMouseEnter={() => setHoveredNav(item.to)}
                  >
                    {isHighlight && (
                      <motion.span
                        layoutId="ed-nav-indicator"
                        className="ed-nav-indicator"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      />
                    )}
                    <span className="ed-nav-text">{item.label}</span>
                  </NavLink>
                )
              })}
            </nav>
          </div>

          {/* Right: Quiet Utility Pill + Solid Black Cart CTA Pill */}
          <div className="ed-header-right">
            <div className="ed-util-pill">
              <button
                type="button"
                className="ed-util-btn"
                onClick={() => setSearchOpen(true)}
                aria-label="Tìm kiếm"
                title="Tìm kiếm sản phẩm"
              >
                <Search size={16} strokeWidth={1.75} />
              </button>

              <Link
                to="/wishlist"
                className="ed-util-btn ed-hide-mobile"
                aria-label="Yêu thích"
                title="Sản phẩm yêu thích"
              >
                <Heart size={16} strokeWidth={1.75} />
                {wishlist.length > 0 && <span className="ed-util-badge">{wishlist.length}</span>}
              </Link>

              <Link
                to="/account"
                className="ed-util-btn ed-hide-mobile"
                aria-label="Tài khoản"
                title={currentUser ? currentUser.fullName : 'Đăng nhập / Tài khoản'}
              >
                <User size={16} strokeWidth={1.75} />
                {currentUser && (
                  <span className="ed-user-short">{currentUser.fullName.split(' ').slice(-1)[0]}</span>
                )}
              </Link>

              {isStaffOrAdmin && (
                <Link
                  to="/admin"
                  className="ed-util-btn ed-hide-mobile"
                  aria-label="Quản trị Admin"
                  title="Quản trị hệ thống"
                >
                  <Shield size={16} strokeWidth={1.75} />
                </Link>
              )}
            </div>

            <button
              type="button"
              className="ed-cart-pill"
              onClick={() => setCartOpen(true)}
              aria-label={`Giỏ hàng (${cartCount})`}
            >
              <ShoppingBag size={15} strokeWidth={1.8} />
              <span className="ed-cart-label">Giỏ hàng</span>
              <span className="ed-cart-count num">{cartCount}</span>
              <span className="ed-cart-arrow" aria-hidden="true">
                <ArrowUpRight size={13} />
              </span>
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            ref={mobileMenuRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menu di động"
            className="ed-mobile-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 }}
          >
            <div className="ed-mobile-drawer-head">
              <span className="ed-mobile-drawer-eyebrow">NOIRÉ · MEN&apos;S ATELIER</span>
              <button
                type="button"
                className="ed-mobile-close"
                onClick={() => setMobileOpen(false)}
                aria-label="Đóng menu"
              >
                <X size={20} />
              </button>
            </div>

            <nav className="ed-mobile-links" aria-label="Điều hướng di động">
              {mobileLinks.map((item, idx) => (
                <motion.div
                  key={item.to}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: 0.04 + idx * 0.03, ease: [0.22, 1, 0.36, 1] }}
                >
                  <Link to={item.to} className="ed-mobile-link">
                    <span className="ed-mobile-idx num">{String(idx + 1).padStart(2, '0')}</span>
                    <span>{item.label}</span>
                    <ArrowUpRight size={16} className="ed-mobile-link-icon" />
                  </Link>
                </motion.div>
              ))}
            </nav>

            <div className="ed-mobile-foot">
              <span>128 Quang Trung, TP. Quảng Ngãi</span>
              <span>08:30 – 21:00 · Mã ưu đãi NOIRE10</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
