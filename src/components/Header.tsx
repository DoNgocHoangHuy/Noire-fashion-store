import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Heart, Menu, Search, Shield, ShoppingBag, User, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../context/StoreContext'

export function Header() {
  const { pathname } = useLocation()
  const { cartCount, wishlist, setCartOpen, setSearchOpen, currentUser } = useStore()
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const isHome = pathname === '/' || pathname === '/collections'
  const isTransparent = isHome && !scrolled && !mobileOpen

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  const navItems = [
    { to: '/shop', label: 'Cửa hàng' },
    { to: '/collections', label: 'Bộ sưu tập mới' },
    { to: '/about', label: 'Về Atelier' },
    { to: '/contact', label: 'Liên hệ' },
  ]

  return (
    <>
      {!scrolled && isHome && (
        <div className="announcement">
          Miễn phí vận chuyển toàn quốc đơn từ <span>2.000.000₫</span> &nbsp;·&nbsp; Mã ưu đãi <span>NOIRE10</span> giảm 10%
        </div>
      )}

      <header className={`site-header ${isTransparent ? 'transparent with-announce' : 'solid'}`}>
        <div className="container header-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <button
              type="button"
              className="icon-action mobile-burger"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Mở menu"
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
              <Search size={17} strokeWidth={1.6} />
              <span className="icon-label">Tìm</span>
            </button>

            <Link to="/wishlist" className="icon-action" aria-label="Yêu thích">
              <Heart size={17} strokeWidth={1.6} />
              {wishlist.length > 0 && <span className="count-dot">{wishlist.length}</span>}
            </Link>

            <Link to="/account" className="icon-action" aria-label="Tài khoản">
              <User size={17} strokeWidth={1.6} />
              <span className="icon-label">{currentUser ? currentUser.fullName.split(' ').slice(-1)[0] : 'Tài khoản'}</span>
            </Link>

            <Link to="/admin" className="icon-action" aria-label="Quản trị Admin" title="Giao diện quản trị Admin">
              <Shield size={16} strokeWidth={1.6} />
              <span className="icon-label">Admin</span>
            </Link>

            <button type="button" className="icon-action" onClick={() => setCartOpen(true)} aria-label="Giỏ hàng">
              <ShoppingBag size={17} strokeWidth={1.6} />
              <span className="count-dot">{cartCount}</span>
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.24 }}
            style={{
              position: 'fixed',
              inset: '76px 0 0 0',
              background: '#111111',
              color: '#F5F2EC',
              zIndex: 55,
              padding: '32px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 18,
            }}
          >
            {[
              { to: '/', label: 'Trang chủ' },
              { to: '/shop', label: 'Cửa hàng' },
              { to: '/wishlist', label: 'Yêu thích' },
              { to: '/cart', label: 'Giỏ hàng' },
              { to: '/account', label: 'Tài khoản' },
              { to: '/about', label: 'Về NOIRÉ Atelier' },
              { to: '/contact', label: 'Liên hệ' },
              { to: '/admin', label: 'Quản trị Admin' },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="serif"
                style={{ fontSize: 30, borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: 12 }}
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
