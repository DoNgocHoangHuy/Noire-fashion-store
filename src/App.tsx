import { Suspense, lazy, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { CartDrawer } from './components/CartDrawer'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { SearchOverlay } from './components/SearchOverlay'
import { useStore } from './context/StoreContext'
import { About } from './pages/About'
import { Account } from './pages/Account'
import { Cart } from './pages/Cart'
import { Checkout } from './pages/Checkout'
import { Collections } from './pages/Collections'
import { Contact } from './pages/Contact'
import { Home } from './pages/Home'
import { NotFound } from './pages/NotFound'
import { Policy } from './pages/Policy'
import { ProductDetail } from './pages/ProductDetail'
import { Shop } from './pages/Shop'
import { TrackOrder } from './pages/TrackOrder'
import { Wishlist } from './pages/Wishlist'

const Admin = lazy(() => import('./pages/Admin').then((m) => ({ default: m.Admin })))

function AdminFallback() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: '#F5F2EC',
        color: '#111111',
        fontSize: 14,
      }}
    >
      Đang tải khu vực quản trị…
    </div>
  )
}

const PAGE_TITLES: Record<string, string> = {
  '/': "NOIRÉ — Men's Atelier | Thời trang nam hiện đại",
  '/shop': 'Cửa hàng quần áo nam | NOIRÉ',
  '/collections': 'Bộ sưu tập mới 2026 | NOIRÉ',
  '/cart': 'Giỏ hàng | NOIRÉ',
  '/checkout': 'Thanh toán đơn hàng | NOIRÉ',
  '/account': 'Tài khoản thành viên | NOIRÉ',
  '/wishlist': 'Sản phẩm yêu thích | NOIRÉ',
  '/about': 'Về NOIRÉ Atelier | NOIRÉ',
  '/contact': 'Liên hệ & Đặt lịch may đo | NOIRÉ',
  '/track-order': 'Tra cứu đơn hàng | NOIRÉ',
  '/admin': 'Quản trị hệ thống | NOIRÉ',
}

function ToastStack() {
  const { toasts } = useStore()
  return (
    <div className="toast-wrap" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            className={`toast-lux${t.tone === 'error' ? ' error' : ''}`}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
          >
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

export default function App() {
  const location = useLocation()
  const isAdmin = location.pathname.startsWith('/admin')

  useEffect(() => {
    window.scrollTo(0, 0)
    if (!location.pathname.startsWith('/product/')) {
      document.title = PAGE_TITLES[location.pathname] ?? "NOIRÉ — Men's Atelier"
    }
  }, [location.pathname])

  return (
    <>
      {!isAdmin && <Header />}
      {!isAdmin && <CartDrawer />}
      {!isAdmin && <SearchOverlay />}

      <AnimatePresence mode="wait">
        <motion.main
          key={location.pathname}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/shop" element={<Shop />} />
            <Route path="/collections" element={<Collections />} />
            <Route path="/product/:slug" element={<ProductDetail />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/account" element={<Account />} />
            <Route path="/wishlist" element={<Wishlist />} />
            <Route path="/about" element={<About />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/track-order" element={<TrackOrder />} />
            <Route path="/policy/:type" element={<Policy />} />
            <Route
              path="/admin"
              element={
                <Suspense fallback={<AdminFallback />}>
                  <Admin />
                </Suspense>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </motion.main>
      </AnimatePresence>

      {!isAdmin && <Footer />}
      <ToastStack />
    </>
  )
}
