import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { apiRequest, getToken, setToken } from '../api'
import type { CartItem, CategoryInfo, DiscountCode, Order, Product, UserProfile } from '../types'
import { getProductVariantStock } from '../utils/inventory'

interface ToastMessage {
  id: string
  text: string
  tone?: 'default' | 'gold' | 'error'
}

interface StoreContextValue {
  products: Product[]
  categories: CategoryInfo[]
  loadingProducts: boolean
  cart: CartItem[]
  wishlist: string[]
  myOrders: Order[]
  currentUser: UserProfile | null
  cartOpen: boolean
  searchOpen: boolean
  toasts: ToastMessage[]

  setCartOpen: (open: boolean) => void
  setSearchOpen: (open: boolean) => void
  notify: (text: string, tone?: ToastMessage['tone']) => void
  reloadCatalog: () => Promise<void>
  reloadMyOrders: () => Promise<void>

  addToCart: (productId: string, size: string, color: string, image: string, quantity?: number) => boolean
  updateCartQty: (key: string, quantity: number) => void
  removeFromCart: (key: string) => void
  restoreItemsToCart: (items: { productId: string; size: string; color: string; image: string; quantity: number }[]) => void
  clearCart: () => void
  cartCount: number
  cartSubtotal: number

  toggleWishlist: (productId: string) => Promise<void>

  login: (email: string, password: string) => Promise<UserProfile>
  register: (payload: { fullName: string; email: string; phone: string; password: string }) => Promise<UserProfile>
  forgotPassword: (email: string) => Promise<{ message: string }>
  resetPassword: (email: string, code: string, newPassword: string) => Promise<string>
  logout: () => void
  updateProfile: (patch: Partial<Pick<UserProfile, 'fullName' | 'phone' | 'address' | 'city'>>) => Promise<void>

  validateDiscount: (code: string, subtotal: number) => Promise<{ discount: DiscountCode | null; amount: number; error?: string }>
  placeOrder: (input: {
    customerName: string
    customerEmail: string
    customerPhone: string
    address: string
    city: string
    paymentMethod: Order['paymentMethod']
    promoCode?: string
    deliverySlot?: string
    giftWrap?: boolean
    cardLast4?: string
  }) => Promise<Order>
  verifyOrderPayment: (orderId: string, paymentToken?: string) => Promise<Order>
  cancelPendingOrder: (orderId: string, paymentToken?: string) => Promise<Order>
}

const StoreContext = createContext<StoreContextValue | null>(null)

function loadCart(): CartItem[] {
  try {
    const raw = localStorage.getItem('noire.cart.v2')
    return raw ? (JSON.parse(raw) as CartItem[]) : []
  } catch {
    return []
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<CategoryInfo[]>([])
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [cart, setCart] = useState<CartItem[]>(loadCart)
  const [wishlist, setWishlist] = useState<string[]>([])
  const [myOrders, setMyOrders] = useState<Order[]>([])
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null)

  const [cartOpen, setCartOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  useEffect(() => {
    localStorage.setItem('noire.cart.v2', JSON.stringify(cart))
  }, [cart])

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'default') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3600)
  }, [])

  const reloadCatalog = useCallback(async () => {
    try {
      setLoadingProducts(true)
      const [prods, cats] = await Promise.all([
        apiRequest<Product[]>('/api/products'),
        apiRequest<CategoryInfo[]>('/api/categories'),
      ])
      setProducts(prods)
      setCategories(cats)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể tải dữ liệu cửa hàng.', 'error')
    } finally {
      setLoadingProducts(false)
    }
  }, [notify])

  const reloadMyOrders = useCallback(async () => {
    if (!getToken()) {
      setMyOrders([])
      return
    }
    try {
      const data = await apiRequest<Order[]>('/api/orders/mine')
      setMyOrders(data)
    } catch {
      setMyOrders([])
    }
  }, [])

  const reloadWishlist = useCallback(async () => {
    if (!getToken()) {
      setWishlist([])
      return
    }
    try {
      const ids = await apiRequest<string[]>('/api/wishlist')
      setWishlist(ids)
    } catch {
      setWishlist([])
    }
  }, [])

  useEffect(() => {
    void reloadCatalog()
    if (getToken()) {
      apiRequest<{ user: UserProfile }>('/api/auth/me')
        .then(({ user }) => {
          setCurrentUser(user)
          void reloadWishlist()
          void reloadMyOrders()
        })
        .catch(() => {
          setToken(null)
          setCurrentUser(null)
        })
    }
  }, [reloadCatalog, reloadMyOrders, reloadWishlist])

  // Auto-prune orphaned cart items (e.g., deleted by Admin) once catalog finishes loading
  useEffect(() => {
    if (loadingProducts || products.length === 0) return
    const validIds = new Set(products.map((p) => p.id))
    setCart((prev) => {
      const next = prev.filter((item) => validIds.has(item.productId))
      return next.length === prev.length ? prev : next
    })
  }, [loadingProducts, products])

  function addToCart(productId: string, size: string, color: string, image: string, quantity = 1): boolean {
    const prod = products.find((p) => p.id === productId)
    if (!prod) return false
    const variantStock = getProductVariantStock(prod, color, size)
    if (variantStock <= 0) {
      notify(`"${prod.name}" (${color} · cỡ ${size}) hiện tạm hết hàng.`, 'error')
      return false
    }
    const safeQty = Math.max(1, Math.floor(quantity))
    const key = `${productId}__${size}__${color}`
    const existingQty = cart.find((i) => i.key === key)?.quantity ?? 0
    if (existingQty + safeQty > variantStock) {
      notify(
        `"${prod.name}" (${color} · cỡ ${size}) chỉ còn ${variantStock} sản phẩm trong kho (giỏ hàng đã có ${existingQty}).`,
        'error',
      )
      return false
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.key === key)
      if (existing) {
        return prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity + safeQty } : i))
      }
      return [...prev, { key, productId, size, color, image: image || '', quantity: safeQty }]
    })
    notify(`Đã thêm "${prod.name}" (${color} · ${size}) vào túi.`, 'gold')
    setCartOpen(true)
    return true
  }

  function updateCartQty(key: string, quantity: number) {
    const safeQty = Math.floor(quantity)
    if (safeQty <= 0) {
      setCart((prev) => prev.filter((i) => i.key !== key))
      return
    }
    const target = cart.find((i) => i.key === key)
    if (!target) return
    const prod = products.find((p) => p.id === target.productId)
    if (prod) {
      const variantStock = getProductVariantStock(prod, target.color, target.size)
      if (safeQty > variantStock) {
        notify(`"${prod.name}" (${target.color} · cỡ ${target.size}) chỉ còn tối đa ${variantStock} sản phẩm trong kho.`, 'error')
        return
      }
    }
    setCart((prev) => prev.map((i) => (i.key === key ? { ...i, quantity: safeQty } : i)))
  }

  function removeFromCart(key: string) {
    setCart((prev) => prev.filter((i) => i.key !== key))
  }

  function restoreItemsToCart(items: { productId: string; size: string; color: string; image: string; quantity: number }[]) {
    setCart((prev) => {
      const next = [...prev]
      for (const it of items) {
        const key = `${it.productId}__${it.size}__${it.color}`
        const idx = next.findIndex((x) => x.key === key)
        if (idx >= 0) {
          next[idx] = { ...next[idx], quantity: next[idx].quantity + it.quantity }
        } else {
          next.push({ key, productId: it.productId, size: it.size, color: it.color, image: it.image || '', quantity: it.quantity })
        }
      }
      return next
    })
  }

  function clearCart() {
    setCart([])
  }

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0)
  const cartSubtotal = cart.reduce((sum, item) => {
    const p = products.find((x) => x.id === item.productId)
    return sum + (p ? p.price * item.quantity : 0)
  }, 0)

  async function toggleWishlist(productId: string) {
    if (!currentUser) {
      notify('Vui lòng đăng nhập để lưu sản phẩm yêu thích vào tài khoản.', 'error')
      return
    }
    try {
      const res = await apiRequest<{ wished: boolean }>(`/api/wishlist/${productId}`, { method: 'POST' })
      setWishlist((prev) => (res.wished ? [productId, ...prev.filter((id) => id !== productId)] : prev.filter((id) => id !== productId)))
      const prod = products.find((p) => p.id === productId)
      notify(res.wished ? `Đã lưu "${prod?.name ?? ''}" vào danh sách yêu thích.` : 'Đã bỏ khỏi danh sách yêu thích.', res.wished ? 'gold' : 'default')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi cập nhật yêu thích.', 'error')
    }
  }

  async function login(email: string, password: string): Promise<UserProfile> {
    const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    setToken(res.token)
    setCurrentUser(res.user)
    void reloadWishlist()
    void reloadMyOrders()
    notify(`Chào mừng trở lại, ${res.user.fullName}.`, 'gold')
    return res.user
  }

  async function register(payload: { fullName: string; email: string; phone: string; password: string }): Promise<UserProfile> {
    const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    setToken(res.token)
    setCurrentUser(res.user)
    setWishlist([])
    setMyOrders([])
    notify('Tạo tài khoản NOIRÉ thành công.', 'gold')
    return res.user
  }

  async function forgotPassword(email: string): Promise<{ message: string }> {
    const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
    notify(res.message, 'gold')
    return res
  }

  async function resetPassword(email: string, code: string, newPassword: string): Promise<string> {
    const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, code, newPassword }),
    })
    notify(res.message, 'gold')
    return res.message
  }

  function logout() {
    setToken(null)
    sessionStorage.removeItem('noire.pending_qr_order')
    setCurrentUser(null)
    setWishlist([])
    setMyOrders([])
    notify('Bạn đã đăng xuất khỏi tài khoản.')
  }

  async function updateProfile(patch: Partial<Pick<UserProfile, 'fullName' | 'phone' | 'address' | 'city'>>) {
    const res = await apiRequest<{ user: UserProfile }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(patch),
    })
    setCurrentUser(res.user)
    notify('Đã lưu thông tin hồ sơ.', 'gold')
  }

  const validateDiscount = useCallback(async (code: string, subtotal: number) => {
    return apiRequest<{ discount: DiscountCode | null; amount: number; error?: string }>('/api/discounts/validate', {
      method: 'POST',
      body: JSON.stringify({ code, subtotal }),
    })
  }, [])

  async function placeOrder(input: {
    customerName: string
    customerEmail: string
    customerPhone: string
    address: string
    city: string
    paymentMethod: Order['paymentMethod']
    promoCode?: string
    deliverySlot?: string
    giftWrap?: boolean
    cardLast4?: string
  }): Promise<Order> {
    const order = await apiRequest<Order>('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        ...input,
        items: cart.map((i) => ({ productId: i.productId, size: i.size, color: i.color, quantity: i.quantity })),
      }),
    })
    setCart([])
    await Promise.all([reloadCatalog(), reloadMyOrders()])
    notify(
      input.paymentMethod === 'BankTransfer'
        ? `Đã tạo đơn ${order.code}. Vui lòng hoàn tất bước thanh toán QR.`
        : `Đặt hàng thành công! Mã đơn ${order.code}.`,
      'gold',
    )
    return order
  }

  async function verifyOrderPayment(orderId: string, paymentToken?: string): Promise<Order> {
    const headers: Record<string, string> = {}
    if (paymentToken) headers['X-Payment-Token'] = paymentToken
    const updated = await apiRequest<Order>(`/api/orders/${orderId}/verify-payment`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    })
    await reloadMyOrders()
    notify(`Xác nhận thanh toán thành công! Mã giao dịch ${updated.transactionId ?? ''}.`, 'gold')
    return updated
  }

  async function cancelPendingOrder(orderId: string, paymentToken?: string): Promise<Order> {
    const headers: Record<string, string> = {}
    if (paymentToken) headers['X-Payment-Token'] = paymentToken
    const updated = await apiRequest<Order>(`/api/orders/${orderId}/cancel-pending`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    })
    await Promise.all([reloadCatalog(), reloadMyOrders()])
    return updated
  }

  return (
    <StoreContext.Provider
      value={{
        products,
        categories,
        loadingProducts,
        cart,
        wishlist,
        myOrders,
        currentUser,
        cartOpen,
        searchOpen,
        toasts,
        setCartOpen,
        setSearchOpen,
        notify,
        reloadCatalog,
        reloadMyOrders,
        addToCart,
        updateCartQty,
        removeFromCart,
        restoreItemsToCart,
        clearCart,
        cartCount,
        cartSubtotal,
        toggleWishlist,
        login,
        register,
        forgotPassword,
        resetPassword,
        logout,
        updateProfile,
        validateDiscount,
        placeOrder,
        verifyOrderPayment,
        cancelPendingOrder,
      }}
    >
      {children}
    </StoreContext.Provider>
  )
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}
