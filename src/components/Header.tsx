import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Heart, Menu, Search, Shield, ShoppingBag, User, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../context/StoreContext'
import { useFocusTrap } from '../utils/useFocusTrap'

export function Header() {
  const { pathname } = useLocation()
  const { cartCount, wishlist, setCartOpen, setSearchOpen, currentUser } = useStore()
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const mobileMenuRef = useRef<HTMLDivElement>(null)
  useFocusTrap(mobileMenuRef, mobileOpen)

  const isHome = pathname === '/' || pathname === '/collections' || pathname === '/about'
  const isTransparent = isHome && !scrolled && !mobileOpen
  const isStaffOrAdmin = currentUser && (currentUser.role === 'Admin' || currentUser.role === 'Staff')

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  // Escape key & background scroll lock for mobile drawer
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

  const navItems = [
    { to: '/shop', label: 'Cửa hàng' },
    { to: '/collections', label: 'Bộ sưu tập mới' },
    { to: '/about', label: 'Về Atelier' },
    { to: '/contact', label: 'Liên hệ' },
  ]

  const mobileLinks = [
    { to: '/', label: 'Trang chủ' },
    { to: '/shop', label: 'Cửa hàng' },
    { to: '/collections', label: 'Bộ sưu tập mới' },
    { to: '/track-order', label: 'Tra cứu đơn hàng' },
    { to: '/wishlist', label: `Yêu thích${wishlist.length > 0 ? ` (${wishlist.length})` : ''}` },
    { to: '/cart', label: `Giỏ hàng (${cartCount})` },
    { to: '/account', label: currentUser ? `Tài khoản (${currentUser.fullName.split(' ').slice(-1)[0]})` : 'Đăng nhập / Tài khoản' },
    { to: '/about', label: 'Về NOIRÉ Atelier' },
    { to: '/contact', label: 'Liên hệ' },
    ...(isStaffOrAdmin ? [{ to: '/admin', label: 'Quản trị hệ thống' }] : []),
  ]

  return (
    <>
      <div className="site-top-bar">
        {!scrolled && isHome && !mobileOpen && (
          <div className="announcement">
            Miễn phí vận chuyển đơn từ <span>2.000.000₫</span> · Mã ưu đãi <span>NOIRE10</span> giảm 10%
          </div>
        )}

        <header className={`site-header ${isTransparent ? 'transparent' : 'solid'}`}>
          <div className="container header-inner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                type="button"
                className="icon-action mobile-burger"
                onClick={() => setMobileOpen((v) => !v)}
                aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
                aria-expanded={mobileOpen}
              >
                {mobileOpen ? <X size={20} /> : <Menu size={20} />}
              </button>

              <nav className="header-nav" aria-label="Menu chính">
                {navItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) => `header-link${isActive && item.to === pathname ? ' active' : ''}`}
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>
            </div>

            <Link to="/" className="brand-mark" aria-label="NOIRÉ Men's Atelier">
              <span className="brand-mark-main">NOIRÉ</span>
              <span className="brand-mark-sub">Men&apos;s Atelier</span>
            </Link>

            <div className="header-actions">
              <button type="button" className="icon-action" onClick={() => setSearchOpen(true)} aria-label="Tìm kiếm">
                <Search size={18} strokeWidth={1.6} />
                <span className="icon-label">Tìm</span>
              </button>

              <Link to="/wishlist" className="icon-action" aria-label="Yêu thích">
                <Heart size={18} strokeWidth={1.6} />
                {wishlist.length > 0 && <span className="count-dot">{wishlist.length}</span>}
              </Link>

              <Link to="/account" className="icon-action" aria-label="Tài khoản">
                <User size={18} strokeWidth={1.6} />
                <span className="icon-label">{currentUser ? currentUser.fullName.split(' ').slice(-1)[0] : 'Tài khoản'}</span>
              </Link>

              {isStaffOrAdmin && (
                <Link to="/admin" className="icon-action" aria-label="Quản trị Admin" title="Quản trị hệ thống">
                  <Shield size={17} strokeWidth={1.6} />
                  <span className="icon-label">Quản trị</span>
                </Link>
              )}

              <button type="button" className="icon-action" onClick={() => setCartOpen(true)} aria-label="Giỏ hàng">
                <ShoppingBag size={18} strokeWidth={1.6} />
                <span className="count-dot">{cartCount}</span>
              </button>
            </div>
          </div>
        </header>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            ref={mobileMenuRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menu di động"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.22 }}
            style={{
              position: 'fixed',
              inset: '64px 0 0 0',
              background: '#111111',
              color: '#F5F2EC',
              zIndex: 55,
              padding: '28px 24px 48px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            {mobileLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="serif"
                style={{ fontSize: 24, borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: 12 }}
              >
                {item.label}
              </Link>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
