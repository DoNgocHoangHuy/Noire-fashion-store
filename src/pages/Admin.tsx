import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowUpRight, Boxes, Check, ChevronDown, Eye, FolderTree, LayoutDashboard, LogOut, Mail, MessageSquare, Package,
  Plus, RefreshCw, RotateCcw, Search, ShoppingCart, Tag, Trash2, Upload, UserCog, Users, X,
} from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { apiRequest, formatVnd, uploadProductImage } from '../api'
import { MediaPlaceholder } from '../components/MediaBox'
import { OrderTimeline } from '../components/OrderTimeline'
import { useStore } from '../context/StoreContext'
import type {
  AdminDashboardStats, CategorySlug, ContactInquiry, DiscountCode, EmailLogEntry, Order, OrderStatus, Product, ReturnRequest, UserProfile, UserRole,
} from '../types'
import { useFocusTrap } from '../utils/useFocusTrap'

type AdminTab = 'dashboard' | 'products' | 'categories' | 'orders' | 'returns' | 'customers' | 'discounts' | 'inventory' | 'messages' | 'emails' | 'users'

const PRIMARY_TABS: { id: AdminTab; label: string; subtitle: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Tổng quan', subtitle: 'Doanh thu, đơn hàng và tình hình kho tại chi nhánh Quảng Ngãi', icon: LayoutDashboard },
  { id: 'orders', label: 'Đơn hàng', subtitle: 'Theo dõi thanh toán, giao nhận và hoàn kho khi huỷ đơn', icon: ShoppingCart },
  { id: 'returns', label: 'Đổi trả', subtitle: 'Duyệt yêu cầu đổi size và trả hàng hoàn tiền từ khách hàng', icon: RotateCcw },
  { id: 'products', label: 'Sản phẩm', subtitle: 'Danh mục thiết kế, giá bán, kích cỡ và biến thể màu', icon: Package },
  { id: 'inventory', label: 'Tồn kho', subtitle: 'Theo dõi số lượng tồn và nhập xuất nhanh', icon: Boxes },
  { id: 'categories', label: 'Danh mục', subtitle: 'Cấu trúc 6 nhóm quần áo nam hiện hành', icon: FolderTree },
]

const SYSTEM_TABS: { id: AdminTab; label: string; subtitle: string; icon: typeof LayoutDashboard }[] = [
  { id: 'customers', label: 'Khách hàng', subtitle: 'Hạng thẻ thành viên và chi tiêu tích luỹ (tính từ đơn đã giao)', icon: Users },
  { id: 'discounts', label: 'Mã giảm giá', subtitle: 'Quản lý mã ưu đãi phần trăm và giảm trực tiếp', icon: Tag },
  { id: 'messages', label: 'Tin nhắn', subtitle: 'Yêu cầu hỗ trợ và lịch hẹn thử đồ tại cửa hàng', icon: MessageSquare },
  { id: 'emails', label: 'Nhật ký Email', subtitle: 'Email khôi phục mật khẩu, xác nhận đơn và cập nhật giao hàng', icon: Mail },
  { id: 'users', label: 'Phân quyền', subtitle: 'Quản lý vai trò quản trị viên, nhân viên và khách hàng', icon: UserCog },
]

const ALL_TABS = [...PRIMARY_TABS, ...SYSTEM_TABS]

const STATUS_LABELS: Record<OrderStatus, string> = {
  Pending: 'Chờ xác nhận',
  Processing: 'Đang chuẩn bị',
  Shipping: 'Đang giao',
  Delivered: 'Hoàn thành',
  Cancelled: 'Đã huỷ',
}

function normalizeSearch(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
}

export function Admin() {
  const { currentUser, products, categories, reloadCatalog, logout, notify } = useStore()
  const [tab, setTab] = useState<AdminTab>('dashboard')
  const [stats, setStats] = useState<AdminDashboardStats | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [customers, setCustomers] = useState<UserProfile[]>([])
  const [discounts, setDiscounts] = useState<DiscountCode[]>([])
  const [users, setUsers] = useState<UserProfile[]>([])
  const [inquiries, setInquiries] = useState<ContactInquiry[]>([])
  const [returnRequests, setReturnRequests] = useState<ReturnRequest[]>([])
  const [returnNotes, setReturnNotes] = useState<Record<string, string>>({})
  const [emailLogs, setEmailLogs] = useState<EmailLogEntry[]>([])
  const [smtpConfigured, setSmtpConfigured] = useState(false)
  const [expandedInvId, setExpandedInvId] = useState<string | null>(null)

  const [query, setQuery] = useState('')
  const [prodCatFilter, setProdCatFilter] = useState<string>('all')
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all')
  const [inspectOrder, setInspectOrder] = useState<Order | null>(null)
  const [shipCarrierInput, setShipCarrierInput] = useState('')
  const [trackingCodeInput, setTrackingCodeInput] = useState('')
  const [savingShipping, setSavingShipping] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const [editingProd, setEditingProd] = useState<Product | null>(null)
  const [sizesInput, setSizesInput] = useState('')
  const [isCreatingProd, setIsCreatingProd] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [newDiscount, setNewDiscount] = useState({ code: '', type: 'percent' as 'percent' | 'fixed', value: '15', minOrder: '3000000', description: '' })
  const inspectModalRef = useRef<HTMLDivElement>(null)
  const editModalRef = useRef<HTMLFormElement>(null)
  useFocusTrap(inspectModalRef, Boolean(inspectOrder))
  useFocusTrap(editModalRef, Boolean(editingProd))

  const isStaffOrAdmin = Boolean(currentUser && (currentUser.role === 'Admin' || currentUser.role === 'Staff'))
  const isStrictAdmin = currentUser?.role === 'Admin'

  const loadAdminData = useCallback(async () => {
    if (!isStaffOrAdmin) return
    setRefreshing(true)
    try {
      const [s, o, c, d, u, inq, rets, eml] = await Promise.all([
        apiRequest<AdminDashboardStats>('/api/admin/dashboard'),
        apiRequest<Order[]>('/api/admin/orders'),
        apiRequest<UserProfile[]>('/api/admin/customers'),
        apiRequest<DiscountCode[]>('/api/admin/discounts'),
        apiRequest<UserProfile[]>('/api/admin/users'),
        apiRequest<ContactInquiry[]>('/api/admin/inquiries'),
        apiRequest<ReturnRequest[]>('/api/admin/returns').catch(() => []),
        apiRequest<{ smtpConfigured: boolean; logs: EmailLogEntry[] }>('/api/admin/emails').catch(() => ({ smtpConfigured: false, logs: [] })),
      ])
      setStats(s)
      setOrders(o)
      setCustomers(c)
      setDiscounts(d)
      setUsers(u)
      setInquiries(inq)
      setReturnRequests(rets)
      setSmtpConfigured(Boolean(eml.smtpConfigured))
      setEmailLogs(eml.logs || [])
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể tải dữ liệu quản trị.', 'error')
    } finally {
      setRefreshing(false)
    }
  }, [isStaffOrAdmin, notify])

  useEffect(() => {
    void loadAdminData()
  }, [loadAdminData])

  useEffect(() => {
    if (!editingProd && !inspectOrder) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditingProd(null)
        setInspectOrder(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editingProd, inspectOrder])

  const rankedCategories = useMemo(() => {
    const list = categories.map((c) => {
      const items = products.filter((p) => p.category === c.slug)
      const sold = items.reduce((s, p) => s + p.soldCount, 0)
      return { slug: c.slug, name: c.name, count: items.length, sold }
    })
    list.sort((a, b) => b.sold - a.sold)
    return list
  }, [categories, products])

  const maxCategorySold = Math.max(1, rankedCategories[0]?.sold ?? 1)
  const normQ = normalizeSearch(query.trim())

  const filteredProducts = useMemo(
    () =>
      products.filter((p) => {
        if (prodCatFilter !== 'all' && p.category !== prodCatFilter) return false
        if (!normQ) return true
        return normalizeSearch(`${p.name} ${p.sku} ${p.categoryLabel}`).includes(normQ)
      }),
    [products, prodCatFilter, normQ],
  )

  const filteredOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false
        if (!normQ) return true
        return normalizeSearch(`${o.code} ${o.customerName} ${o.customerPhone} ${o.city}`).includes(normQ)
      }),
    [orders, orderStatusFilter, normQ],
  )

  const filteredCustomers = useMemo(
    () =>
      customers.filter((c) => !normQ || normalizeSearch(`${c.fullName} ${c.email} ${c.phone} ${c.city}`).includes(normQ)),
    [customers, normQ],
  )

  const filteredDiscounts = useMemo(
    () =>
      discounts.filter((d) => !normQ || normalizeSearch(`${d.code} ${d.description}`).includes(normQ)),
    [discounts, normQ],
  )

  const filteredInquiries = useMemo(
    () =>
      inquiries.filter((m) => !normQ || normalizeSearch(`${m.name} ${m.email} ${m.phone} ${m.topic} ${m.message}`).includes(normQ)),
    [inquiries, normQ],
  )

  const filteredUsers = useMemo(
    () =>
      users.filter((u) => !normQ || normalizeSearch(`${u.fullName} ${u.email} ${u.role}`).includes(normQ)),
    [users, normQ],
  )

  const lowStockList = useMemo(
    () => [...products].sort((a, b) => a.stock - b.stock).slice(0, 5),
    [products],
  )

  if (!isStaffOrAdmin) {
    return (
      <div className="adm-workspace" style={{ display: 'grid', placeItems: 'center' }}>
        <div className="adm-glass" style={{ maxWidth: 440, width: '100%', textAlign: 'center', padding: '44px 32px' }}>
          <h1 className="serif" style={{ fontSize: 28, margin: '0 0 10px', fontWeight: 500 }}>Cổng quản trị NOIRÉ</h1>
          <p className="adm-muted" style={{ marginBottom: 24, fontSize: 14 }}>
            Vui lòng đăng nhập bằng tài khoản quản trị viên hoặc nhân viên được cấp quyền để tiếp tục.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
            <Link to="/account?redirect=/admin" className="adm-btn primary">Đăng nhập</Link>
            <Link to="/" className="adm-btn">Về cửa hàng</Link>
          </div>
        </div>
      </div>
    )
  }

  function openNewProduct() {
    setIsCreatingProd(true)
    const defaultSizes = ['46', '48', '50', '52']
    const draft: Product = {
      id: '',
      slug: '',
      sku: `NR-${Date.now().toString().slice(-4)}`,
      name: '',
      subtitle: 'Atelier Edition',
      category: 'suits',
      categoryLabel: 'Suit & Vest',
      price: 6500000,
      images: [],
      colors: [
        {
          name: 'Đen Obsidian',
          hex: '#15171E',
          image: '',
          hoverImage: '',
          gallery: [],
          sizeStocks: Object.fromEntries(defaultSizes.map((sz) => [sz, 4])),
        },
      ],
      sizes: defaultSizes,
      material: '100% Virgin Wool Ý',
      origin: 'NOIRÉ Men’s Atelier',
      care: 'Giặt khô chuyên nghiệp.',
      description: 'Thiết kế tinh giản thuộc bộ sưu tập NOIRÉ Men’s Atelier.',
      stock: 16,
      isNew: true,
      bestSeller: false,
      soldCount: 0,
    }
    setSizesInput(draft.sizes.join(', '))
    setEditingProd(draft)
  }

  function openEditProduct(p: Product) {
    setIsCreatingProd(false)
    setSizesInput(p.sizes.join(', '))
    setEditingProd({
      ...p,
      colors: p.colors.map((c) => ({
        ...c,
        sizeStocks: {
          ...Object.fromEntries(p.sizes.map((sz) => [sz, 0])),
          ...(c.sizeStocks || {}),
        },
      })),
    })
  }

  async function handleFileUpload(file: File | undefined, colorIdx: number) {
    if (!file || !editingProd) return
    setUploading(true)
    try {
      const url = await uploadProductImage(file)
      const nextColors = editingProd.colors.map((c, idx) =>
        idx === colorIdx ? { ...c, image: url, hoverImage: url, gallery: [url, ...c.gallery.slice(1)] } : c,
      )
      setEditingProd({ ...editingProd, colors: nextColors })
      notify('Đã tải ảnh sản phẩm thành công.', 'gold')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Tải ảnh thất bại.', 'error')
    } finally {
      setUploading(false)
    }
  }

  async function saveProduct(e: FormEvent) {
    e.preventDefault()
    if (!editingProd) return
    const parsedSizes = Array.from(new Set(sizesInput.split(',').map((s) => s.trim()).filter(Boolean)))
    const finalSizes = parsedSizes.length ? parsedSizes : editingProd.sizes
    const normalizedColors = editingProd.colors.map((c) => {
      const nextStocks: Record<string, number> = {}
      for (const sz of finalSizes) {
        nextStocks[sz] = Math.max(0, Math.trunc(Number(c.sizeStocks?.[sz] ?? 0) || 0))
      }
      return { ...c, sizeStocks: nextStocks }
    })
    const totalFromVariants = normalizedColors.reduce(
      (sum, c) => sum + finalSizes.reduce((s, sz) => s + (c.sizeStocks?.[sz] ?? 0), 0),
      0,
    )
    const payload = { ...editingProd, sizes: finalSizes, colors: normalizedColors, stock: totalFromVariants }
    try {
      if (isCreatingProd) {
        await apiRequest('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) })
      } else {
        await apiRequest(`/api/admin/products/${editingProd.id}`, { method: 'PUT', body: JSON.stringify(payload) })
      }
      setEditingProd(null)
      notify('Đã lưu thông tin sản phẩm & tồn kho theo màu/size.', 'gold')
      await Promise.all([reloadCatalog(), loadAdminData()])
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi lưu sản phẩm.', 'error')
    }
  }

  async function handleDeleteProduct(p: Product) {
    if (!window.confirm(`Bạn có chắc muốn xoá sản phẩm "${p.name}" (${p.sku})?`)) return
    try {
      await apiRequest(`/api/admin/products/${p.id}`, { method: 'DELETE' })
      notify(`Đã xoá "${p.name}".`)
      await Promise.all([reloadCatalog(), loadAdminData()])
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể xoá sản phẩm.', 'error')
    }
  }

  async function handleAdjustStock(id: string, delta: number, variant?: { color: string; size: string }) {
    try {
      const body = variant ? { color: variant.color, size: variant.size, delta } : { delta }
      await apiRequest(`/api/admin/products/${id}/stock`, { method: 'PATCH', body: JSON.stringify(body) })
      await Promise.all([reloadCatalog(), loadAdminData()])
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể cập nhật tồn kho.', 'error')
    }
  }

  async function handleOrderStatus(id: string, status: OrderStatus) {
    if (status === 'Cancelled' && !window.confirm('Bạn có chắc muốn huỷ đơn hàng này? Hệ thống sẽ tự hoàn tồn kho và cập nhật lại thống kê.')) {
      return
    }
    try {
      const updated = await apiRequest<Order>(`/api/admin/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })
      if (inspectOrder?.id === id) setInspectOrder(updated)
      notify(status === 'Cancelled' ? 'Đã huỷ đơn và hoàn lại tồn kho.' : 'Đã cập nhật trạng thái đơn hàng.', 'gold')
      await Promise.all([reloadCatalog(), loadAdminData()])
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái đơn hàng.', 'error')
    }
  }

  async function handleOrderPaymentStatus(id: string, paymentStatus: 'Paid' | 'Refunded') {
    try {
      const updated = await apiRequest<Order>(`/api/admin/orders/${id}/payment-status`, {
        method: 'PATCH',
        body: JSON.stringify({ paymentStatus }),
      })
      if (inspectOrder?.id === id) setInspectOrder(updated)
      notify(paymentStatus === 'Paid' ? 'Đã xác nhận thanh toán thành công.' : 'Đã cập nhật trạng thái hoàn tiền.', 'gold')
      await loadAdminData()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể cập nhật thanh toán.', 'error')
    }
  }

  function openOrderInspect(ord: Order) {
    setInspectOrder(ord)
    setShipCarrierInput(ord.shippingCarrier || 'Giao Hàng Nhanh (GHN)')
    setTrackingCodeInput(ord.trackingCode || '')
  }

  async function handleSaveOrderShipping(e: FormEvent) {
    e.preventDefault()
    if (!inspectOrder) return
    setSavingShipping(true)
    try {
      const updated = await apiRequest<Order>(`/api/admin/orders/${inspectOrder.id}/shipping`, {
        method: 'PATCH',
        body: JSON.stringify({
          shippingCarrier: shipCarrierInput,
          trackingCode: trackingCodeInput,
        }),
      })
      setInspectOrder(updated)
      notify('Đã lưu mã vận đơn và gửi thông báo cho khách hàng.', 'gold')
      await loadAdminData()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể lưu thông tin vận đơn.', 'error')
    } finally {
      setSavingShipping(false)
    }
  }

  async function handleCreateDiscount(e: FormEvent) {
    e.preventDefault()
    try {
      await apiRequest('/api/admin/discounts', {
        method: 'POST',
        body: JSON.stringify({
          code: newDiscount.code,
          type: newDiscount.type,
          value: Number(newDiscount.value),
          minOrder: Number(newDiscount.minOrder),
          description: newDiscount.description,
        }),
      })
      setNewDiscount({ code: '', type: 'percent', value: '15', minOrder: '3000000', description: '' })
      notify('Đã tạo mã giảm giá mới.', 'gold')
      await loadAdminData()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi tạo mã.', 'error')
    }
  }

  async function handleToggleDiscount(id: string) {
    try {
      await apiRequest(`/api/admin/discounts/${id}/toggle`, { method: 'PATCH' })
      await loadAdminData()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể cập nhật mã giảm giá.', 'error')
    }
  }

  async function handleDeleteDiscount(d: DiscountCode) {
    if (!window.confirm(`Bạn có chắc muốn xoá mã giảm giá "${d.code}"?`)) return
    try {
      await apiRequest(`/api/admin/discounts/${d.id}`, { method: 'DELETE' })
      notify(`Đã xoá mã ${d.code}.`)
      await loadAdminData()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể xoá mã giảm giá.', 'error')
    }
  }

  async function handleRoleChange(userId: string, role: UserRole) {
    try {
      await apiRequest(`/api/admin/users/${userId}/role`, { method: 'PATCH', body: JSON.stringify({ role }) })
      notify('Đã cập nhật phân quyền người dùng.', 'gold')
      await loadAdminData()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không có quyền thay đổi vai trò.', 'error')
    }
  }

  async function handleInquiryStatus(id: string, status: 'New' | 'Replied') {
    try {
      await apiRequest(`/api/admin/inquiries/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) })
      await loadAdminData()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái tin nhắn.', 'error')
    }
  }

  async function handleReturnDecision(reqItem: ReturnRequest, status: ReturnRequest['status']) {
    const adminNote = (returnNotes[reqItem.id] ?? reqItem.adminNote ?? '').trim()
    try {
      await apiRequest(`/api/admin/returns/${reqItem.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, adminNote }),
      })
      notify(`Đã cập nhật yêu cầu đổi trả đơn ${reqItem.orderCode}.`, 'gold')
      await loadAdminData()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể cập nhật yêu cầu đổi trả.', 'error')
    }
  }

  const unreadInquiries = inquiries.filter((i) => i.status !== 'Replied').length
  const pendingReturns = returnRequests.filter((r) => r.status === 'Pending').length
  const activeTabMeta = ALL_TABS.find((t) => t.id === tab) ?? ALL_TABS[0]
  const pendingOrdersCount = orders.filter((o) => o.status === 'Pending' || o.status === 'Processing').length

  function renderNavButton(t: (typeof ALL_TABS)[number]) {
    const IconComp = t.icon
    const isActive = tab === t.id
    return (
      <button
        key={t.id}
        type="button"
        className={`adm-nav-btn${isActive ? ' active' : ''}`}
        onClick={() => setTab(t.id)}
      >
        <IconComp size={16} strokeWidth={1.6} />
        <span>{t.label}</span>
        {t.id === 'messages' && unreadInquiries > 0 && (
          <span className="adm-nav-count">{unreadInquiries}</span>
        )}
        {t.id === 'returns' && pendingReturns > 0 && (
          <span className="adm-nav-count">{pendingReturns}</span>
        )}
      </button>
    )
  }

  return (
    <div className="adm-workspace">
      <div className="adm-shell">
        {/* Quiet Daylight Frosted Glass Sidebar */}
        <aside className="adm-sidebar" aria-label="Menu quản trị">
          <div className="adm-brand-block">
            <Link to="/" style={{ display: 'inline-flex', alignItems: 'baseline', gap: 8 }}>
              <span className="serif" style={{ fontSize: 20, fontWeight: 600, letterSpacing: '0.18em', color: '#161513' }}>NOIRÉ</span>
              <span style={{ fontSize: 12, color: '#6d6962' }}>Quản trị</span>
            </Link>
            <span className="adm-muted" style={{ fontSize: 12 }}>Chi nhánh TP. Quảng Ngãi</span>
          </div>

          <div className="adm-nav-list">
            <div className="adm-nav-group-label">Vận hành</div>
            {PRIMARY_TABS.map(renderNavButton)}
            <div className="adm-nav-group-label">Hệ thống</div>
            {SYSTEM_TABS.map(renderNavButton)}
          </div>

          <div className="adm-sidebar-foot">
            <div style={{ fontSize: 12.5, lineHeight: 1.4 }}>
              <strong style={{ display: 'block', fontWeight: 500, color: '#161513' }}>{currentUser?.fullName}</strong>
              <span className="adm-muted" style={{ fontSize: 12 }}>{currentUser?.role}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 6 }}>
              <Link to="/" className="adm-btn sm" style={{ justifyContent: 'space-between' }}>
                <span>Cửa hàng</span>
                <ArrowUpRight size={14} strokeWidth={1.6} />
              </Link>
              <button type="button" className="adm-btn sm danger" onClick={logout} title="Đăng xuất" aria-label="Đăng xuất">
                <LogOut size={14} strokeWidth={1.6} />
              </button>
            </div>
          </div>
        </aside>

        {/* Main Frosted Glass Canvas */}
        <section className="adm-main">
          <div className="adm-topbar">
            <div style={{ minWidth: 0 }}>
              <h1 className="serif" style={{ fontSize: 22, margin: 0, fontWeight: 500, color: '#161513', lineHeight: 1.25 }}>
                {activeTabMeta.label}
              </h1>
              <div className="adm-muted" style={{ fontSize: 13 }}>{activeTabMeta.subtitle}</div>
            </div>

            <div className="adm-topbar-actions">
              <div className="adm-search-wrap">
                <Search
                  size={15}
                  strokeWidth={1.6}
                  style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#78736b' }}
                />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm kiếm"
                  aria-label="Tìm nhanh trong quản trị"
                />
              </div>

              <button
                type="button"
                className="adm-btn"
                style={{ width: 36, padding: 0 }}
                onClick={() => void Promise.all([reloadCatalog(), loadAdminData()])}
                title="Làm mới dữ liệu"
                aria-label="Làm mới dữ liệu"
              >
                <RefreshCw size={15} strokeWidth={1.6} style={{ transform: refreshing ? 'rotate(180deg)' : 'none', transition: 'transform 450ms' }} />
              </button>

              <button type="button" className="adm-btn primary" onClick={openNewProduct}>
                <Plus size={15} strokeWidth={1.8} /> Thêm sản phẩm
              </button>

              <Link to="/" className="adm-btn adm-mobile-only" title="Về cửa hàng">
                Cửa hàng <ArrowUpRight size={14} strokeWidth={1.6} />
              </Link>
              <button type="button" className="adm-btn danger adm-mobile-only" onClick={logout} title="Đăng xuất" aria-label="Đăng xuất">
                <LogOut size={14} strokeWidth={1.6} />
              </button>
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              style={{ display: 'grid', gap: 16 }}
            >
              {/* ==================== DASHBOARD ==================== */}
              {tab === 'dashboard' && stats && (
                <>
                  <div className="adm-kpi-grid">
                    <div className="adm-kpi-card">
                      <span className="adm-kpi-label">Doanh thu</span>
                      <div className="adm-kpi-val num">{formatVnd(stats.totalRevenue)}</div>
                      <span className="adm-kpi-sub">Đơn hợp lệ không tính đơn huỷ</span>
                    </div>

                    <div className="adm-kpi-card">
                      <span className="adm-kpi-label">Tổng đơn hàng</span>
                      <div className="adm-kpi-val num">{stats.orderCount}</div>
                      <span className="adm-kpi-sub">{pendingOrdersCount} đơn đang chờ xử lý</span>
                    </div>

                    <div className="adm-kpi-card">
                      <span className="adm-kpi-label">Sản phẩm đã bán</span>
                      <div className="adm-kpi-val num">{stats.totalUnitsSold.toLocaleString('vi-VN')}</div>
                      <span className="adm-kpi-sub">Trên {products.length} mẫu đang bán</span>
                    </div>

                    <div className="adm-kpi-card">
                      <span className="adm-kpi-label">Tồn kho thấp</span>
                      <div className="adm-kpi-val num" style={{ color: stats.lowStockCount > 0 ? '#991b1b' : '#166534' }}>
                        {stats.lowStockCount}
                      </div>
                      <span className="adm-kpi-sub">Mẫu còn từ 10 sản phẩm trở xuống</span>
                    </div>
                  </div>

                  {/* Primary Chart + Quiet Ranked Category List */}
                  <div className="adm-charts-grid">
                    <div className="adm-glass">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 20 }}>
                        <div>
                          <h2 className="serif" style={{ fontSize: 17, margin: 0, fontWeight: 500, color: '#161513' }}>
                            Doanh thu 6 tháng gần nhất
                          </h2>
                          <span className="adm-muted" style={{ fontSize: 12.5 }}>Tổng hợp từ đơn hàng đã ghi nhận</span>
                        </div>
                        <span className="adm-muted num" style={{ fontSize: 12.5 }}>Đơn vị: VNĐ</span>
                      </div>
                      <div style={{ width: '100%', height: 264 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={stats.monthlySeries}>
                            <defs>
                              <linearGradient id="daylightChampagne" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#8e7246" stopOpacity={0.22} />
                                <stop offset="100%" stopColor="#8e7246" stopOpacity={0.01} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(17,17,17,0.08)" />
                            <XAxis dataKey="month" stroke="#6d6962" axisLine={false} tickLine={false} fontSize={12} />
                            <YAxis
                              tickFormatter={(v: number) => `${Math.round(v / 1e6)}tr`}
                              stroke="#6d6962"
                              axisLine={false}
                              tickLine={false}
                              width={48}
                              fontSize={12}
                            />
                            <Tooltip
                              contentStyle={{
                                background: 'rgba(255,255,255,0.94)',
                                backdropFilter: 'blur(12px)',
                                border: '1px solid rgba(17,17,17,0.1)',
                                borderRadius: 10,
                                color: '#161513',
                                fontSize: 13,
                              }}
                              formatter={(v) => [formatVnd(Number(v)), 'Doanh thu']}
                            />
                            <Area
                              type="monotone"
                              dataKey="revenue"
                              stroke="#161513"
                              strokeWidth={2}
                              fill="url(#daylightChampagne)"
                              activeDot={{ r: 5, fill: '#8e7246', stroke: '#ffffff', strokeWidth: 2 }}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="adm-glass">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                        <h2 className="serif" style={{ fontSize: 17, margin: 0, fontWeight: 500, color: '#161513' }}>
                          Sức bán theo danh mục
                        </h2>
                        <span className="adm-muted" style={{ fontSize: 12.5 }}>Lượt bán</span>
                      </div>

                      <div className="adm-rank-list">
                        {rankedCategories.map((c, idx) => (
                          <div key={c.slug} className="adm-rank-row">
                            <div className="adm-rank-head">
                              <span>
                                <strong style={{ fontWeight: 500 }}>{c.name}</strong>
                                <span className="adm-muted" style={{ fontSize: 12, marginLeft: 8 }}>{c.count} mẫu</span>
                              </span>
                              <span className="num" style={{ fontWeight: idx === 0 ? 600 : 500, color: idx === 0 ? '#785f36' : '#161513' }}>
                                {c.sold.toLocaleString('vi-VN')}
                              </span>
                            </div>
                            <div className="adm-rank-track">
                              <div
                                className={`adm-rank-fill${idx === 0 ? ' lead' : ''}`}
                                style={{ width: `${Math.round((c.sold / maxCategorySold) * 100)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Split: Recent Orders + Quick Restock */}
                  <div className="adm-split-grid">
                    <div className="adm-glass" style={{ display: 'grid', gap: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3 className="serif" style={{ fontSize: 17, margin: 0, fontWeight: 500 }}>Đơn hàng gần đây</h3>
                        <button type="button" className="adm-btn sm" onClick={() => setTab('orders')}>Xem tất cả</button>
                      </div>
                      <div style={{ display: 'grid', gap: 8 }}>
                        {orders.slice(0, 5).map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            className="adm-list-row"
                            style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                            onClick={() => setInspectOrder(o)}
                          >
                            <div>
                              <strong className="num" style={{ fontWeight: 500 }}>{o.code}</strong>
                              <span className="adm-muted" style={{ fontSize: 13, marginLeft: 10 }}>{o.customerName}</span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                              <span className={`adm-badge${o.status === 'Delivered' ? ' green' : o.status === 'Cancelled' ? ' red' : ' gold'}`}>
                                {STATUS_LABELS[o.status]}
                              </span>
                              <span className="num" style={{ fontWeight: 500, minWidth: 96, textAlign: 'right' }}>{formatVnd(o.total)}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="adm-glass" style={{ display: 'grid', gap: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3 className="serif" style={{ fontSize: 17, margin: 0, fontWeight: 500 }}>Sắp hết hàng</h3>
                        <button type="button" className="adm-btn sm" onClick={() => setTab('inventory')}>Kho hàng</button>
                      </div>
                      <div style={{ display: 'grid', gap: 8 }}>
                        {lowStockList.map((p) => (
                          <div key={p.id} className="adm-list-row">
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {p.name}
                              </div>
                              <div className="adm-muted num" style={{ fontSize: 12 }}>
                                Còn <strong style={{ color: p.stock <= 10 ? '#991b1b' : '#161513' }}>{p.stock}</strong> · {p.sku}
                              </div>
                            </div>
                            <button type="button" className="adm-btn sm" onClick={() => void handleAdjustStock(p.id, 5)}>
                              +5
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* ==================== PRODUCTS ==================== */}
              {tab === 'products' && (
                <>
                  <div className="adm-filter-row">
                    <button
                      type="button"
                      className={`adm-pill-filter${prodCatFilter === 'all' ? ' active' : ''}`}
                      onClick={() => setProdCatFilter('all')}
                    >
                      Tất cả ({products.length})
                    </button>
                    {categories.map((c) => (
                      <button
                        key={c.slug}
                        type="button"
                        className={`adm-pill-filter${prodCatFilter === c.slug ? ' active' : ''}`}
                        onClick={() => setProdCatFilter(c.slug)}
                      >
                        {c.name} ({products.filter((p) => p.category === c.slug).length})
                      </button>
                    ))}
                  </div>

                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead>
                        <tr><th>Sản phẩm</th><th>SKU</th><th>Kích cỡ</th><th>Màu sắc</th><th>Giá bán</th><th>Tồn kho</th><th>Thao tác</th></tr>
                      </thead>
                      <tbody>
                        {filteredProducts.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                {p.colors[0]?.image || p.images[0] ? (
                                  <img src={p.colors[0]?.image || p.images[0]} alt={p.name} style={{ width: 38, height: 48, objectFit: 'cover', borderRadius: 6 }} />
                                ) : (
                                  <MediaPlaceholder compact style={{ width: 38, height: 48 }} />
                                )}
                                <div>
                                  <strong style={{ fontWeight: 500 }}>{p.name}</strong>
                                  <div className="adm-muted" style={{ fontSize: 12 }}>{p.categoryLabel}</div>
                                </div>
                              </div>
                            </td>
                            <td className="num adm-muted">{p.sku}</td>
                            <td style={{ fontSize: 12.5 }}>{p.sizes.join(', ')}</td>
                            <td>
                              <div style={{ display: 'flex', gap: 5 }}>
                                {p.colors.map((c) => (
                                  <span
                                    key={c.name}
                                    title={c.name}
                                    style={{ width: 14, height: 14, borderRadius: '50%', background: c.hex, border: '1px solid rgba(17,17,17,0.2)' }}
                                  />
                                ))}
                              </div>
                            </td>
                            <td className="num" style={{ fontWeight: 500 }}>{formatVnd(p.price)}</td>
                            <td className="num">
                              <span className={`adm-badge${p.stock <= 10 ? ' red' : ' green'}`}>{p.stock}</span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button type="button" className="adm-btn sm" onClick={() => openEditProduct(p)}>Sửa</button>
                                <button type="button" className="adm-btn sm danger" onClick={() => void handleDeleteProduct(p)} aria-label={`Xoá ${p.name}`}>
                                  <Trash2 size={14} strokeWidth={1.6} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* ==================== CATEGORIES ==================== */}
              {tab === 'categories' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
                  {categories.map((c) => {
                    const count = products.filter((p) => p.category === c.slug).length
                    const sold = products.filter((p) => p.category === c.slug).reduce((s, p) => s + p.soldCount, 0)
                    return (
                      <div key={c.slug} className="adm-glass" style={{ padding: 0, overflow: 'hidden' }}>
                        <div style={{ height: 148, position: 'relative' }}>
                          {c.image ? (
                            <img src={c.image} alt={c.name} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top' }} />
                          ) : (
                            <MediaPlaceholder />
                          )}
                        </div>
                        <div style={{ padding: 18, display: 'grid', gap: 6 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                            <strong className="serif" style={{ fontSize: 18, fontWeight: 500 }}>{c.name}</strong>
                            <span className="adm-muted num" style={{ fontSize: 12.5 }}>{count} mẫu</span>
                          </div>
                          <span className="adm-muted" style={{ fontSize: 13 }}>{c.tagline}</span>
                          <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 10, marginTop: 6, borderTop: '1px solid rgba(17,17,17,0.07)', fontSize: 12.5 }}>
                            <span className="adm-muted">{c.slug}</span>
                            <strong className="num" style={{ color: '#785f36', fontWeight: 500 }}>{sold} lượt bán</strong>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* ==================== ORDERS ==================== */}
              {tab === 'orders' && (
                <>
                  <div className="adm-filter-row">
                    {(['all', 'Pending', 'Processing', 'Shipping', 'Delivered', 'Cancelled'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        className={`adm-pill-filter${orderStatusFilter === st ? ' active' : ''}`}
                        onClick={() => setOrderStatusFilter(st)}
                      >
                        {st === 'all' ? `Tất cả (${orders.length})` : `${STATUS_LABELS[st]} (${orders.filter((o) => o.status === st).length})`}
                      </button>
                    ))}
                  </div>

                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead>
                        <tr><th>Mã đơn</th><th>Khách hàng</th><th>Thanh toán</th><th>Tổng tiền</th><th>Trạng thái</th><th>Chi tiết</th></tr>
                      </thead>
                      <tbody>
                        {filteredOrders.map((o) => (
                          <tr key={o.id}>
                            <td>
                              <strong className="num" style={{ fontWeight: 500 }}>{o.code}</strong>
                              <div className="adm-muted num" style={{ fontSize: 12 }}>{new Date(o.createdAt).toLocaleDateString('vi-VN')}</div>
                            </td>
                            <td>
                              <strong style={{ fontWeight: 500 }}>{o.customerName}</strong>
                              <div className="adm-muted" style={{ fontSize: 12 }}>{o.customerPhone} · {o.city}</div>
                            </td>
                            <td>
                              <span className={`adm-badge${o.paymentStatus === 'Paid' ? ' green' : o.paymentStatus === 'Cancelled' || o.paymentStatus === 'Refunded' ? ' red' : ' gold'}`}>
                                {o.paymentStatus === 'Paid'
                                  ? 'Đã thanh toán'
                                  : o.paymentStatus === 'Refunded'
                                    ? 'Đã hoàn tiền'
                                    : o.paymentStatus === 'Cancelled'
                                      ? 'Đã huỷ'
                                      : o.paymentMethod === 'BankTransfer'
                                        ? 'Chờ QR'
                                        : 'COD'}
                              </span>
                            </td>
                            <td className="num" style={{ fontWeight: 500 }}>{formatVnd(o.total)}</td>
                            <td>
                              <select
                                className="adm-select"
                                aria-label={`Trạng thái đơn ${o.code}`}
                                value={o.status}
                                onChange={(e) => void handleOrderStatus(o.id, e.target.value as OrderStatus)}
                              >
                                <option value="Pending">Chờ xác nhận</option>
                                <option value="Processing">Đang chuẩn bị</option>
                                <option value="Shipping">Đang giao</option>
                                <option value="Delivered">Hoàn thành</option>
                                <option value="Cancelled">Đã huỷ (Hoàn kho)</option>
                              </select>
                            </td>
                            <td>
                              <button type="button" className="adm-btn sm" onClick={() => openOrderInspect(o)}>
                                <Eye size={14} strokeWidth={1.6} /> Xem
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* ==================== RETURN REQUESTS ==================== */}
              {tab === 'returns' && (
                returnRequests.length === 0 ? (
                  <div className="adm-glass" style={{ textAlign: 'center', padding: 48 }}>
                    <p className="adm-muted" style={{ margin: 0 }}>Chưa có yêu cầu đổi / trả hàng nào từ khách hàng.</p>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: 14 }}>
                    {returnRequests.map((r) => (
                      <div key={r.id} className="adm-glass" style={{ padding: 20, display: 'grid', gap: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <strong className="num" style={{ fontSize: 15 }}>{r.orderCode}</strong>
                            <span className="adm-badge gold">{r.type === 'refund' ? 'Trả hàng & hoàn tiền' : 'Đổi size / sản phẩm'}</span>
                            <span className={`adm-badge${r.status === 'Approved' || r.status === 'Completed' ? ' green' : r.status === 'Rejected' ? ' red' : ' gold'}`}>
                              {r.status === 'Pending' ? 'Chờ duyệt' : r.status === 'Approved' ? 'Đã duyệt' : r.status === 'Rejected' ? 'Từ chối' : 'Hoàn tất'}
                            </span>
                          </div>
                          <span className="adm-muted num" style={{ fontSize: 12 }}>{new Date(r.createdAt).toLocaleString('vi-VN')}</span>
                        </div>

                        <div style={{ fontSize: 13.5, lineHeight: 1.65 }}>
                          <div><strong>{r.customerName}</strong> <span className="adm-muted">({r.customerEmail})</span></div>
                          <p style={{ margin: '6px 0 0', color: '#2d2b28' }}>{r.reason}</p>
                        </div>

                        {r.photos.length > 0 && (
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            {r.photos.map((url, idx) => (
                              <a key={url + idx} href={url} target="_blank" rel="noreferrer" style={{ display: 'block' }}>
                                <img src={url} alt={`Ảnh đổi trả ${idx + 1}`} style={{ width: 68, height: 68, objectFit: 'cover', borderRadius: 8, border: '1px solid rgba(17,17,17,0.12)' }} />
                              </a>
                            ))}
                          </div>
                        )}

                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', paddingTop: 8, borderTop: '1px solid rgba(17,17,17,0.07)' }}>
                          <input
                            value={returnNotes[r.id] ?? r.adminNote ?? ''}
                            onChange={(e) => setReturnNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                            placeholder="Ghi chú phản hồi gửi khách hàng (VD: Hướng dẫn gửi lại hàng về 128 Quang Trung)…"
                            style={{ flex: 1, minWidth: 220, height: 36, padding: '0 12px', borderRadius: 8, border: '1px solid rgba(17,17,17,0.14)', background: '#fff' }}
                          />
                          <button type="button" className="adm-btn sm primary" onClick={() => void handleReturnDecision(r, 'Approved')}>
                            <Check size={13} /> Duyệt
                          </button>
                          <button type="button" className="adm-btn sm" onClick={() => void handleReturnDecision(r, 'Completed')}>
                            Hoàn tất
                          </button>
                          <button type="button" className="adm-btn sm danger" onClick={() => void handleReturnDecision(r, 'Rejected')}>
                            Từ chối
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}

              {/* ==================== CUSTOMERS ==================== */}
              {tab === 'customers' && (
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead><tr><th>Khách hàng</th><th>Liên hệ</th><th>Thành phố</th><th>Hạng thẻ</th><th>Chi tiêu tích luỹ</th></tr></thead>
                    <tbody>
                      {filteredCustomers.map((u) => (
                        <tr key={u.id}>
                          <td><strong style={{ fontWeight: 500 }}>{u.fullName}</strong></td>
                          <td>{u.email}<div className="adm-muted" style={{ fontSize: 12 }}>{u.phone}</div></td>
                          <td>{u.city}</td>
                          <td><span className="adm-badge gold">{u.tier}</span></td>
                          <td className="num" style={{ fontWeight: 500 }}>{formatVnd(u.totalSpent)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* ==================== DISCOUNTS ==================== */}
              {tab === 'discounts' && (
                <>
                  <form className="adm-glass" onSubmit={(e) => void handleCreateDiscount(e)}>
                    <h3 className="serif" style={{ fontSize: 17, margin: '0 0 16px', fontWeight: 500 }}>Tạo mã ưu đãi mới</h3>
                    <div className="form-2">
                      <div className="adm-field">
                        <label htmlFor="disc-code">Mã giảm giá</label>
                        <input id="disc-code" required placeholder="NOIRE15" value={newDiscount.code} onChange={(e) => setNewDiscount({ ...newDiscount, code: e.target.value })} />
                      </div>
                      <div className="adm-field">
                        <label htmlFor="disc-type">Loại ưu đãi</label>
                        <select id="disc-type" value={newDiscount.type} onChange={(e) => setNewDiscount({ ...newDiscount, type: e.target.value as 'percent' | 'fixed' })}>
                          <option value="percent">Phần trăm (%)</option>
                          <option value="fixed">Số tiền cố định (₫)</option>
                        </select>
                      </div>
                      <div className="adm-field">
                        <label htmlFor="disc-val">Giá trị giảm</label>
                        <input
                          id="disc-val"
                          type="number"
                          min={1}
                          max={newDiscount.type === 'percent' ? 100 : undefined}
                          required
                          value={newDiscount.value}
                          onChange={(e) => setNewDiscount({ ...newDiscount, value: e.target.value })}
                        />
                      </div>
                      <div className="adm-field">
                        <label htmlFor="disc-min">Đơn tối thiểu (₫)</label>
                        <input id="disc-min" type="number" min={0} required value={newDiscount.minOrder} onChange={(e) => setNewDiscount({ ...newDiscount, minOrder: e.target.value })} />
                      </div>
                    </div>
                    <button type="submit" className="adm-btn primary"><Plus size={15} strokeWidth={1.8} /> Tạo mã giảm giá</button>
                  </form>

                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead><tr><th>Mã</th><th>Ưu đãi</th><th>Đơn tối thiểu</th><th>Lượt dùng</th><th>Trạng thái</th><th /></tr></thead>
                      <tbody>
                        {filteredDiscounts.map((d) => (
                          <tr key={d.id}>
                            <td><strong className="num" style={{ fontWeight: 600 }}>{d.code}</strong></td>
                            <td className="num">{d.type === 'percent' ? `${d.value}%` : formatVnd(d.value)}</td>
                            <td className="num">{formatVnd(d.minOrder)}</td>
                            <td className="num">{d.usedCount}</td>
                            <td>
                              <button type="button" className="adm-btn sm" onClick={() => void handleToggleDiscount(d.id)}>
                                {d.active ? 'Đang bật' : 'Tạm tắt'}
                              </button>
                            </td>
                            <td>
                              <button type="button" className="adm-btn sm danger" onClick={() => void handleDeleteDiscount(d)} aria-label={`Xoá mã ${d.code}`}>
                                <Trash2 size={14} strokeWidth={1.6} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* ==================== INVENTORY ==================== */}
              {tab === 'inventory' && (
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead><tr><th>SKU</th><th>Sản phẩm</th><th>Đã bán</th><th>Tổng tồn kho</th><th>Trạng thái</th><th>Điều chỉnh nhanh</th></tr></thead>
                    <tbody>
                      {filteredProducts.map((p) => {
                        const pct = Math.min(100, Math.round((p.stock / 40) * 100))
                        const barColor = p.stock <= 8 ? '#991b1b' : p.stock <= 16 ? '#8e7246' : '#166534'
                        const isExpanded = expandedInvId === p.id
                        const outVariantsCount = p.colors.reduce(
                          (acc, c) => acc + p.sizes.filter((sz) => (c.sizeStocks?.[sz] ?? 0) === 0).length,
                          0,
                        )
                        return (
                          <Fragment key={p.id}>
                            <tr>
                              <td className="num adm-muted">{p.sku}</td>
                              <td>
                                <strong style={{ fontWeight: 500, display: 'block' }}>{p.name}</strong>
                                <button
                                  type="button"
                                  onClick={() => setExpandedInvId(isExpanded ? null : p.id)}
                                  style={{
                                    border: 0,
                                    background: 'transparent',
                                    padding: '4px 0 0',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    fontSize: 12,
                                    color: '#785f36',
                                    fontWeight: 500,
                                  }}
                                >
                                  <ChevronDown
                                    size={13}
                                    style={{ transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 160ms' }}
                                  />
                                  {isExpanded ? 'Ẩn chi tiết màu & size' : `Chi tiết ${p.colors.length} màu × ${p.sizes.length} size`}
                                  {outVariantsCount > 0 && (
                                    <span style={{ color: '#991b1b', marginLeft: 4 }}>({outVariantsCount} hết hàng)</span>
                                  )}
                                </button>
                              </td>
                              <td className="num">{p.soldCount}</td>
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                  <span className="num" style={{ minWidth: 26, fontWeight: 500 }}>{p.stock}</span>
                                  <div className="adm-stock-bar">
                                    <div className="adm-stock-fill" style={{ width: `${pct}%`, background: barColor }} />
                                  </div>
                                </div>
                              </td>
                              <td>
                                <span className={`adm-badge${p.stock <= 8 ? ' red' : p.stock <= 16 ? ' gold' : ' green'}`}>
                                  {p.stock <= 8 ? 'Sắp hết hàng' : p.stock <= 16 ? 'Trung bình' : 'Ổn định'}
                                </span>
                              </td>
                              <td>
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <button type="button" className="adm-btn sm" onClick={() => void handleAdjustStock(p.id, -1)}>-1</button>
                                  <button type="button" className="adm-btn sm" onClick={() => void handleAdjustStock(p.id, 5)}>+5</button>
                                  <button type="button" className="adm-btn sm" onClick={() => void handleAdjustStock(p.id, 10)}>+10</button>
                                </div>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr>
                                <td colSpan={6} style={{ background: 'rgba(17,17,17,0.025)', padding: '14px 18px' }}>
                                  <div style={{ display: 'grid', gap: 10 }}>
                                    {p.colors.map((c) => (
                                      <div
                                        key={c.name}
                                        style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'space-between',
                                          flexWrap: 'wrap',
                                          gap: 10,
                                          padding: '10px 12px',
                                          borderRadius: 10,
                                          background: '#ffffff',
                                          border: '1px solid rgba(17,17,17,0.08)',
                                        }}
                                      >
                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 160 }}>
                                          <span style={{ width: 14, height: 14, borderRadius: '50%', background: c.hex, border: '1px solid rgba(17,17,17,0.2)', flexShrink: 0 }} />
                                          <strong style={{ fontSize: 13, fontWeight: 500 }}>{c.name}</strong>
                                        </div>
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                          {p.sizes.map((sz) => {
                                            const qty = c.sizeStocks?.[sz] ?? 0
                                            return (
                                              <div
                                                key={sz}
                                                style={{
                                                  display: 'inline-flex',
                                                  alignItems: 'center',
                                                  gap: 6,
                                                  padding: '4px 8px',
                                                  borderRadius: 8,
                                                  background: qty === 0 ? 'rgba(185,28,28,0.08)' : 'rgba(17,17,17,0.04)',
                                                  border: `1px solid ${qty === 0 ? 'rgba(185,28,28,0.24)' : 'rgba(17,17,17,0.08)'}`,
                                                  fontSize: 12.5,
                                                }}
                                              >
                                                <span style={{ fontWeight: 600 }}>{sz}:</span>
                                                <span className="num" style={{ minWidth: 18, textAlign: 'center', color: qty === 0 ? '#991b1b' : '#161513', fontWeight: 600 }}>
                                                  {qty}
                                                </span>
                                                <button
                                                  type="button"
                                                  className="adm-btn sm"
                                                  style={{ padding: '1px 6px', minHeight: 22 }}
                                                  disabled={qty <= 0}
                                                  aria-label={`Giảm tồn ${c.name} cỡ ${sz}`}
                                                  onClick={() => void handleAdjustStock(p.id, -1, { color: c.name, size: sz })}
                                                >
                                                  -
                                                </button>
                                                <button
                                                  type="button"
                                                  className="adm-btn sm"
                                                  style={{ padding: '1px 6px', minHeight: 22 }}
                                                  aria-label={`Tăng tồn ${c.name} cỡ ${sz}`}
                                                  onClick={() => void handleAdjustStock(p.id, 1, { color: c.name, size: sz })}
                                                >
                                                  +
                                                </button>
                                              </div>
                                            )
                                          })}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* ==================== MESSAGES ==================== */}
              {tab === 'messages' && (
                filteredInquiries.length === 0 ? (
                  <div className="adm-glass" style={{ textAlign: 'center', padding: 48 }}>
                    <p className="adm-muted" style={{ margin: 0 }}>Chưa có tin nhắn hoặc lịch hẹn phù hợp.</p>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: 12 }}>
                    {filteredInquiries.map((m) => (
                      <div
                        key={m.id}
                        className="adm-glass"
                        style={{
                          padding: 18,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 16,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ display: 'grid', gap: 6, flex: 1, minWidth: 260 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <span className={`adm-badge${m.status === 'Replied' ? ' green' : ' gold'}`}>
                              {m.status === 'Replied' ? 'Đã xử lý' : 'Chưa đọc'}
                            </span>
                            <strong style={{ fontWeight: 500 }}>{m.topic}</strong>
                            <span className="adm-muted num" style={{ fontSize: 12 }}>{new Date(m.createdAt).toLocaleString('vi-VN')}</span>
                          </div>
                          <p style={{ margin: '2px 0', fontSize: 14, color: '#3f3d38', lineHeight: 1.65 }}>{m.message}</p>
                          <div className="adm-muted" style={{ fontSize: 12.5 }}>
                            <strong style={{ color: '#161513', fontWeight: 500 }}>{m.name}</strong> · {m.email}{m.phone ? ` · ${m.phone}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          className={`adm-btn sm${m.status === 'Replied' ? '' : ' primary'}`}
                          onClick={() => void handleInquiryStatus(m.id, m.status === 'Replied' ? 'New' : 'Replied')}
                        >
                          <Check size={14} strokeWidth={1.6} /> {m.status === 'Replied' ? 'Chưa đọc' : 'Đã xử lý'}
                        </button>
                      </div>
                    ))}
                  </div>
                )
              )}

              {/* ==================== EMAIL LOGS ==================== */}
              {tab === 'emails' && (
                <>
                  <div className="adm-glass" style={{ padding: '14px 18px', fontSize: 13.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <strong>Trạng thái gửi Email: </strong>
                      {smtpConfigured ? (
                        <span style={{ color: '#166534' }}>Đã kết nối SMTP thực tế</span>
                      ) : (
                        <span style={{ color: '#8e7246' }}>Chế độ Sandbox (ghi nhật ký an toàn — điền <code>SMTP_HOST</code>, <code>SMTP_USER</code>, <code>SMTP_PASS</code> trong <code>.env</code> để gửi thật)</span>
                      )}
                    </div>
                    <span className="adm-badge gold">{emailLogs.length} email gần nhất</span>
                  </div>

                  {emailLogs.length === 0 ? (
                    <div className="adm-glass" style={{ textAlign: 'center', padding: 48 }}>
                      <p className="adm-muted" style={{ margin: 0 }}>Chưa có email tự động nào được ghi nhận.</p>
                    </div>
                  ) : (
                    <div className="adm-table-wrap">
                      <table className="adm-table">
                        <thead><tr><th>Thời gian</th><th>Loại</th><th>Người nhận</th><th>Tiêu đề &amp; Tóm tắt</th><th>Trạng thái</th></tr></thead>
                        <tbody>
                          {emailLogs.map((log) => (
                            <tr key={log.id}>
                              <td className="num adm-muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                                {new Date(log.createdAt).toLocaleString('vi-VN')}
                              </td>
                              <td>
                                <span className="adm-badge gold">
                                  {log.kind === 'password_reset'
                                    ? 'Đặt lại MK'
                                    : log.kind === 'order_confirmation'
                                      ? 'Xác nhận đơn'
                                      : log.kind === 'order_status'
                                        ? 'Cập nhật đơn'
                                        : log.kind === 'restock_alert'
                                          ? 'Báo có hàng'
                                          : log.kind === 'return_status'
                                            ? 'Đổi trả'
                                            : log.kind}
                                </span>
                              </td>
                              <td style={{ fontSize: 13 }}>{log.toEmail}</td>
                              <td>
                                <strong style={{ fontWeight: 500, fontSize: 13, display: 'block' }}>{log.subject}</strong>
                                <span className="adm-muted" style={{ fontSize: 12 }}>{log.previewText}</span>
                                {log.errorMessage && (
                                  <div style={{ color: '#991b1b', fontSize: 12, marginTop: 2 }}>Lỗi: {log.errorMessage}</div>
                                )}
                              </td>
                              <td>
                                <span className={`adm-badge${log.status === 'sent' ? ' green' : log.status === 'failed' ? ' red' : ' gold'}`}>
                                  {log.status === 'sent' ? 'Đã gửi SMTP' : log.status === 'failed' ? 'Thất bại' : 'Sandbox'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}

              {/* ==================== USERS & ROLES ==================== */}
              {tab === 'users' && (
                <>
                  {!isStrictAdmin && (
                    <div className="adm-glass" style={{ padding: '14px 18px', fontSize: 13.5 }}>
                      Chỉ tài khoản <strong>Admin</strong> mới có quyền thay đổi vai trò thành viên.
                    </div>
                  )}
                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead><tr><th>Người dùng</th><th>Email</th><th>Ngày tham gia</th><th>Vai trò</th></tr></thead>
                      <tbody>
                        {filteredUsers.map((u) => (
                          <tr key={u.id}>
                            <td><strong style={{ fontWeight: 500 }}>{u.fullName}</strong></td>
                            <td>{u.email}</td>
                            <td className="num adm-muted">{u.joinedAt}</td>
                            <td>
                              {isStrictAdmin ? (
                                <select
                                  className="adm-select"
                                  aria-label={`Vai trò của ${u.fullName}`}
                                  value={u.role}
                                  disabled={u.id === currentUser?.id}
                                  onChange={(e) => void handleRoleChange(u.id, e.target.value as UserRole)}
                                >
                                  <option value="Admin">Admin</option>
                                  <option value="Staff">Staff</option>
                                  <option value="Customer">Customer</option>
                                </select>
                              ) : (
                                <span className="adm-badge gold">{u.role}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </section>
      </div>

      {/* Frosted Daylight Glass Order Detail Modal */}
      {inspectOrder && (
        <div className="drawer-backdrop modal-center" onClick={() => setInspectOrder(null)}>
          <div ref={inspectModalRef} role="dialog" aria-modal="true" className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <div>
                <div className="adm-muted" style={{ fontSize: 12.5 }}>Chi tiết đơn hàng</div>
                <h3 className="serif" style={{ fontSize: 24, margin: '2px 0 0', fontWeight: 500 }}>{inspectOrder.code}</h3>
              </div>
              <button type="button" className="adm-btn sm" onClick={() => setInspectOrder(null)} aria-label="Đóng">
                <X size={16} strokeWidth={1.6} />
              </button>
            </div>

            <div style={{ display: 'grid', gap: 8, padding: 14, borderRadius: 10, background: 'rgba(17,17,17,0.04)', marginBottom: 16, fontSize: 13.5 }}>
              <div><span className="adm-muted">Khách hàng:</span> <strong>{inspectOrder.customerName}</strong> ({inspectOrder.customerPhone})</div>
              <div><span className="adm-muted">Email:</span> {inspectOrder.customerEmail}</div>
              <div><span className="adm-muted">Địa chỉ:</span> {inspectOrder.address}, {inspectOrder.city}</div>
              <div><span className="adm-muted">Thanh toán:</span> {inspectOrder.paymentMethod} · <strong>{inspectOrder.paymentStatus}</strong>{inspectOrder.transactionId ? ` (${inspectOrder.transactionId})` : ''}</div>
              {inspectOrder.deliverySlot && <div><span className="adm-muted">Khung giờ giao:</span> {inspectOrder.deliverySlot}</div>}
            </div>

            <div style={{ display: 'grid', gap: 8, marginBottom: 16 }}>
              {inspectOrder.items.map((it, idx) => (
                <div key={idx} className="adm-list-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {it.image ? (
                      <img src={it.image} alt={it.name} style={{ width: 38, height: 48, objectFit: 'cover', borderRadius: 6 }} />
                    ) : (
                      <MediaPlaceholder compact style={{ width: 38, height: 48 }} />
                    )}
                    <div>
                      <strong style={{ fontWeight: 500 }}>{it.name}</strong>
                      <div className="adm-muted" style={{ fontSize: 12 }}>Cỡ {it.size} · {it.color} × {it.quantity}</div>
                    </div>
                  </div>
                  <span className="num" style={{ fontWeight: 500 }}>{formatVnd(it.price * it.quantity)}</span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 14, borderTop: '1px solid rgba(17,17,17,0.08)', fontSize: 16, fontWeight: 600 }}>
              <span>Tổng thanh toán</span>
              <span className="num">{formatVnd(inspectOrder.total)}</span>
            </div>

            {inspectOrder.status !== 'Cancelled' && (
              <form
                onSubmit={(e) => void handleSaveOrderShipping(e)}
                style={{
                  marginTop: 16,
                  padding: 14,
                  borderRadius: 10,
                  background: 'rgba(17,17,17,0.03)',
                  border: '1px solid rgba(17,17,17,0.08)',
                  display: 'grid',
                  gap: 10,
                }}
              >
                <strong style={{ fontSize: 13 }}>Đơn vị vận chuyển &amp; Mã vận đơn</strong>
                <div className="form-2">
                  <div className="adm-field" style={{ marginBottom: 0 }}>
                    <label htmlFor="adm-ship-carrier">Đơn vị giao nhận</label>
                    <select id="adm-ship-carrier" value={shipCarrierInput} onChange={(e) => setShipCarrierInput(e.target.value)}>
                      <option value="Giao Hàng Nhanh (GHN)">Giao Hàng Nhanh (GHN)</option>
                      <option value="Giao Hàng Tiết Kiệm (GHTK)">Giao Hàng Tiết Kiệm (GHTK)</option>
                      <option value="Viettel Post">Viettel Post</option>
                      <option value="Giao nhanh nội thành Quảng Ngãi">Giao nhanh nội thành Quảng Ngãi</option>
                    </select>
                  </div>
                  <div className="adm-field" style={{ marginBottom: 0 }}>
                    <label htmlFor="adm-track-code">Mã vận đơn</label>
                    <input
                      id="adm-track-code"
                      value={trackingCodeInput}
                      onChange={(e) => setTrackingCodeInput(e.target.value)}
                      placeholder="VD: GHN-QN-889911"
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="adm-btn sm primary" disabled={savingShipping}>
                    {savingShipping ? 'Đang lưu…' : 'Lưu mã vận đơn'}
                  </button>
                </div>
              </form>
            )}

            {inspectOrder.events && inspectOrder.events.length > 0 && (
              <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid rgba(17,17,17,0.08)' }}>
                <div className="adm-muted" style={{ fontSize: 12, marginBottom: 10 }}>Lịch sử trạng thái đơn hàng</div>
                <OrderTimeline order={inspectOrder} />
              </div>
            )}

            {inspectOrder.status !== 'Cancelled' && inspectOrder.paymentStatus !== 'Paid' && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
                <button
                  type="button"
                  className="adm-btn primary"
                  onClick={() => void handleOrderPaymentStatus(inspectOrder.id, 'Paid')}
                >
                  <Check size={14} strokeWidth={1.8} /> Xác nhận đã nhận thanh toán
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Frosted Daylight Glass Product Edit Modal */}
      {editingProd && (
        <div className="drawer-backdrop modal-center" onClick={() => setEditingProd(null)}>
          <form ref={editModalRef} role="dialog" aria-modal="true" className="adm-modal" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void saveProduct(e)}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h3 className="serif" style={{ fontSize: 22, margin: 0, fontWeight: 500 }}>
                {isCreatingProd ? 'Thêm sản phẩm mới' : 'Chỉnh sửa sản phẩm'}
              </h3>
              <button type="button" className="adm-btn sm" onClick={() => setEditingProd(null)} aria-label="Đóng">
                <X size={16} strokeWidth={1.6} />
              </button>
            </div>

            <div className="adm-field">
              <label htmlFor="ed-name">Tên sản phẩm</label>
              <input id="ed-name" required value={editingProd.name} onChange={(e) => setEditingProd({ ...editingProd, name: e.target.value })} />
            </div>
            <div className="form-2">
              <div className="adm-field">
                <label htmlFor="ed-sub">Tên phụ / Phiên bản</label>
                <input id="ed-sub" value={editingProd.subtitle} onChange={(e) => setEditingProd({ ...editingProd, subtitle: e.target.value })} />
              </div>
              <div className="adm-field">
                <label htmlFor="ed-origin">Xuất xứ / Chế tác</label>
                <input id="ed-origin" value={editingProd.origin} onChange={(e) => setEditingProd({ ...editingProd, origin: e.target.value })} />
              </div>
            </div>
            <div className="form-2">
              <div className="adm-field">
                <label htmlFor="ed-sku">Mã SKU</label>
                <input id="ed-sku" required value={editingProd.sku} onChange={(e) => setEditingProd({ ...editingProd, sku: e.target.value })} />
              </div>
              <div className="adm-field">
                <label htmlFor="ed-cat">Danh mục</label>
                <select id="ed-cat" value={editingProd.category} onChange={(e) => setEditingProd({ ...editingProd, category: e.target.value as CategorySlug })}>
                  {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                </select>
              </div>
            </div>
            <div className="form-2">
              <div className="adm-field">
                <label htmlFor="ed-price">Giá bán (₫)</label>
                <input id="ed-price" type="number" min={1000} required value={editingProd.price} onChange={(e) => setEditingProd({ ...editingProd, price: Number(e.target.value) })} />
              </div>
              <div className="adm-field">
                <label htmlFor="ed-compare">Giá gốc (tuỳ chọn, ₫)</label>
                <input
                  id="ed-compare"
                  type="number"
                  min={0}
                  value={editingProd.compareAtPrice ?? ''}
                  onChange={(e) => setEditingProd({ ...editingProd, compareAtPrice: e.target.value ? Number(e.target.value) : undefined })}
                  placeholder="Để trống nếu không giảm"
                />
              </div>
            </div>
            <div className="form-2">
              <div className="adm-field">
                <label htmlFor="ed-stock">Tổng tồn kho (tự cộng theo màu × size)</label>
                <input
                  id="ed-stock"
                  type="number"
                  readOnly
                  value={(() => {
                    const liveSizes = Array.from(new Set(sizesInput.split(',').map((s) => s.trim()).filter(Boolean)))
                    const activeSizes = liveSizes.length ? liveSizes : editingProd.sizes
                    return editingProd.colors.reduce(
                      (sum, c) => sum + activeSizes.reduce((s, sz) => s + Math.max(0, Math.trunc(Number(c.sizeStocks?.[sz] ?? 0) || 0)), 0),
                      0,
                    )
                  })()}
                  style={{ opacity: 0.78 }}
                />
              </div>
              <div className="adm-field">
                <label htmlFor="ed-sizes">Kích cỡ (cách nhau dấu phẩy)</label>
                <input id="ed-sizes" value={sizesInput} onChange={(e) => setSizesInput(e.target.value)} placeholder="S, M, L, XL hoặc 29, 30, 31" />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', marginBottom: 14, fontSize: 13 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="checkbox" checked={Boolean(editingProd.isNew)} onChange={(e) => setEditingProd({ ...editingProd, isNew: e.target.checked })} />
                Gắn nhãn &ldquo;Mới&rdquo; (Bộ sưu tập mới)
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="checkbox" checked={Boolean(editingProd.bestSeller)} onChange={(e) => setEditingProd({ ...editingProd, bestSeller: e.target.checked })} />
                Đề xuất Bán chạy
              </label>
            </div>
            <div className="form-2">
              <div className="adm-field">
                <label htmlFor="ed-mat">Chất liệu</label>
                <input id="ed-mat" value={editingProd.material} onChange={(e) => setEditingProd({ ...editingProd, material: e.target.value })} />
              </div>
              <div className="adm-field">
                <label htmlFor="ed-care">Hướng dẫn bảo quản</label>
                <input id="ed-care" value={editingProd.care} onChange={(e) => setEditingProd({ ...editingProd, care: e.target.value })} />
              </div>
            </div>

            <div className="adm-field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label>Phiên bản màu sắc, hình ảnh &amp; tồn kho từng cỡ</label>
                <button
                  type="button"
                  className="adm-btn sm"
                  onClick={() => {
                    const liveSizes = Array.from(new Set(sizesInput.split(',').map((s) => s.trim()).filter(Boolean)))
                    const activeSizes = liveSizes.length ? liveSizes : editingProd.sizes
                    setEditingProd({
                      ...editingProd,
                      colors: [
                        ...editingProd.colors,
                        {
                          name: 'Màu mới',
                          hex: '#1c1c1c',
                          image: '',
                          hoverImage: '',
                          gallery: [],
                          sizeStocks: Object.fromEntries(activeSizes.map((sz) => [sz, 3])),
                        },
                      ],
                    })
                  }}
                >
                  <Plus size={13} /> Thêm màu
                </button>
              </div>
              <div style={{ display: 'grid', gap: 10 }}>
                {editingProd.colors.map((c, idx) => {
                  const liveSizes = Array.from(new Set(sizesInput.split(',').map((s) => s.trim()).filter(Boolean)))
                  const activeSizes = liveSizes.length ? liveSizes : editingProd.sizes
                  return (
                    <div
                      key={idx}
                      style={{
                        display: 'grid',
                        gap: 8,
                        padding: 10,
                        borderRadius: 10,
                        background: 'rgba(17,17,17,0.03)',
                        border: '1px solid rgba(17,17,17,0.08)',
                      }}
                    >
                      <div style={{ display: 'grid', gridTemplateColumns: '42px 1fr auto auto', gap: 8, alignItems: 'center' }}>
                        {c.image ? (
                          <img src={c.image} alt={c.name} style={{ width: 42, height: 52, objectFit: 'cover', borderRadius: 6 }} />
                        ) : (
                          <MediaPlaceholder compact style={{ width: 42, height: 52 }} />
                        )}
                        <div style={{ display: 'grid', gap: 6, minWidth: 0 }}>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <input value={c.name} onChange={(e) => setEditingProd({ ...editingProd, colors: editingProd.colors.map((x, i) => i === idx ? { ...x, name: e.target.value } : x) })} placeholder="Tên màu" style={{ flex: 1, height: 34 }} />
                            <input type="color" value={c.hex} onChange={(e) => setEditingProd({ ...editingProd, colors: editingProd.colors.map((x, i) => i === idx ? { ...x, hex: e.target.value } : x) })} style={{ width: 40, height: 34, padding: 2 }} aria-label="Mã màu" />
                          </div>
                          <input
                            value={c.image}
                            onChange={(e) => {
                              const val = e.target.value
                              setEditingProd({
                                ...editingProd,
                                colors: editingProd.colors.map((x, i) =>
                                  i === idx ? { ...x, image: val, hoverImage: val, gallery: val.trim() ? [val.trim()] : [] } : x,
                                ),
                              })
                            }}
                            placeholder="Đường dẫn ảnh (/images/... hoặc để trống)"
                            style={{ height: 34 }}
                          />
                        </div>
                        <label className="adm-btn sm" style={{ cursor: 'pointer' }}>
                          <Upload size={13} strokeWidth={1.6} /> {uploading ? '…' : 'Ảnh'}
                          <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => void handleFileUpload(e.target.files?.[0], idx)} />
                        </label>
                        {editingProd.colors.length > 1 && (
                          <button
                            type="button"
                            className="adm-btn sm danger"
                            onClick={() => setEditingProd({ ...editingProd, colors: editingProd.colors.filter((_, i) => i !== idx) })}
                            aria-label="Xoá màu"
                          >
                            <Trash2 size={13} strokeWidth={1.6} />
                          </button>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 6, borderTop: '1px dashed rgba(17,17,17,0.1)' }}>
                        {activeSizes.map((sz) => (
                          <label
                            key={sz}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#444' }}
                          >
                            <span style={{ fontWeight: 600 }}>Cỡ {sz}</span>
                            <input
                              type="number"
                              min={0}
                              value={c.sizeStocks?.[sz] ?? 0}
                              onChange={(e) => {
                                const val = Math.max(0, Math.trunc(Number(e.target.value) || 0))
                                setEditingProd({
                                  ...editingProd,
                                  colors: editingProd.colors.map((x, i) =>
                                    i === idx ? { ...x, sizeStocks: { ...(x.sizeStocks || {}), [sz]: val } } : x,
                                  ),
                                })
                              }}
                              style={{ width: 60, height: 30, padding: '0 8px' }}
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="adm-field">
              <label htmlFor="ed-desc">Mô tả</label>
              <textarea id="ed-desc" rows={3} value={editingProd.description} onChange={(e) => setEditingProd({ ...editingProd, description: e.target.value })} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <button type="button" className="adm-btn" onClick={() => setEditingProd(null)}>Huỷ</button>
              <button type="submit" className="adm-btn primary">Lưu sản phẩm</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
