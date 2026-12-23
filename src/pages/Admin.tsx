import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle, ArrowUpRight, Boxes, Check, DollarSign, Eye, FolderTree, LayoutDashboard, LogOut, MessageSquare, Package,
  Plus, RefreshCw, Search, ShoppingBag, ShoppingCart, Tag, Trash2, Upload, UserCog, Users, X,
} from 'lucide-react'
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { apiRequest, formatVnd, uploadProductImage } from '../api'
import { useStore } from '../context/StoreContext'
import type {
  AdminDashboardStats, CategorySlug, ContactInquiry, DiscountCode, Order, OrderStatus, Product, UserProfile, UserRole,
} from '../types'

type AdminTab = 'dashboard' | 'products' | 'categories' | 'orders' | 'customers' | 'discounts' | 'inventory' | 'messages' | 'users'

const ADMIN_TABS: { id: AdminTab; label: string; subtitle: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Tổng quan', subtitle: 'Doanh thu thực tế, đơn hàng & phân bổ danh mục', icon: LayoutDashboard },
  { id: 'products', label: 'Sản phẩm', subtitle: 'Quản lý kho thiết kế, giá bán, kích cỡ và biến thể màu', icon: Package },
  { id: 'categories', label: 'Danh mục', subtitle: 'Cấu trúc 6 nhóm quần áo nam tại cửa hàng', icon: FolderTree },
  { id: 'orders', label: 'Đơn hàng', subtitle: 'Theo dõi thanh toán, giao nhận và hoàn kho khi huỷ đơn', icon: ShoppingCart },
  { id: 'customers', label: 'Khách hàng', subtitle: 'Hạng thẻ thành viên và chi tiêu tích luỹ', icon: Users },
  { id: 'discounts', label: 'Mã giảm giá', subtitle: 'Thiết lập ưu đãi phần trăm hoặc giảm trực tiếp', icon: Tag },
  { id: 'inventory', label: 'Tồn kho', subtitle: 'Cảnh báo sắp hết hàng và nhập xuất nhanh', icon: Boxes },
  { id: 'messages', label: 'Tin nhắn', subtitle: 'Yêu cầu hỗ trợ và lịch hẹn thử đồ tại Quảng Ngãi', icon: MessageSquare },
  { id: 'users', label: 'Phân quyền', subtitle: 'Quản lý vai trò Admin, Staff và Customer', icon: UserCog },
]

const STATUS_LABELS: Record<OrderStatus, string> = {
  Pending: 'Chờ xác nhận',
  Processing: 'Đang chuẩn bị',
  Shipping: 'Đang giao',
  Delivered: 'Hoàn thành',
  Cancelled: 'Đã huỷ',
}

const DONUT_COLORS = ['#d8be92', '#b49a70', '#8b734b', '#64748b', '#94a3b8', '#e5d5b7']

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

  const [query, setQuery] = useState('')
  const [prodCatFilter, setProdCatFilter] = useState<string>('all')
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all')
  const [inspectOrder, setInspectOrder] = useState<Order | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const [editingProd, setEditingProd] = useState<Product | null>(null)
  const [sizesInput, setSizesInput] = useState('')
  const [isCreatingProd, setIsCreatingProd] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [newDiscount, setNewDiscount] = useState({ code: '', type: 'percent' as 'percent' | 'fixed', value: '15', minOrder: '3000000', description: '' })

  const isStaffOrAdmin = Boolean(currentUser && (currentUser.role === 'Admin' || currentUser.role === 'Staff'))
  const isStrictAdmin = currentUser?.role === 'Admin'

  const loadAdminData = useCallback(async () => {
    if (!isStaffOrAdmin) return
    setRefreshing(true)
    try {
      const [s, o, c, d, u, inq] = await Promise.all([
        apiRequest<AdminDashboardStats>('/api/admin/dashboard'),
        apiRequest<Order[]>('/api/admin/orders'),
        apiRequest<UserProfile[]>('/api/admin/customers'),
        apiRequest<DiscountCode[]>('/api/admin/discounts'),
        apiRequest<UserProfile[]>('/api/admin/users'),
        apiRequest<ContactInquiry[]>('/api/admin/inquiries'),
      ])
      setStats(s)
      setOrders(o)
      setCustomers(c)
      setDiscounts(d)
      setUsers(u)
      setInquiries(inq)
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

  const categoryBreakdown = useMemo(
    () =>
      categories.map((c) => {
        const list = products.filter((p) => p.category === c.slug)
        return {
          name: c.name,
          count: list.length,
          sold: list.reduce((s, p) => s + p.soldCount, 0),
        }
      }),
    [categories, products],
  )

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

  const lowStockList = useMemo(
    () => [...products].sort((a, b) => a.stock - b.stock).slice(0, 6),
    [products],
  )

  if (!isStaffOrAdmin) {
    return (
      <div className="adm-workspace" style={{ display: 'grid', placeItems: 'center' }}>
        <div className="adm-glass" style={{ maxWidth: 480, width: '100%', textAlign: 'center', padding: '48px 32px' }}>
          <span className="eyebrow" style={{ color: '#d8be92' }}>Khu vực giới hạn</span>
          <h1 className="serif" style={{ fontSize: 32, margin: '8px 0 12px', color: '#fff' }}>Cổng quản trị NOIRÉ</h1>
          <p className="adm-muted" style={{ marginBottom: 26 }}>
            Vui lòng đăng nhập bằng tài khoản Quản trị viên hoặc Nhân viên được cấp quyền để truy cập bảng điều khiển.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/account" className="adm-btn gold">Đăng nhập tài khoản</Link>
            <Link to="/" className="adm-btn">Về trang chủ</Link>
          </div>
        </div>
      </div>
    )
  }

  function openNewProduct() {
    setIsCreatingProd(true)
    const draft: Product = {
      id: '',
      slug: '',
      sku: `NR-${Date.now().toString().slice(-4)}`,
      name: '',
      subtitle: 'Atelier Edition',
      category: 'suits',
      categoryLabel: 'Suit & Vest',
      price: 6500000,
      images: ['/images/blazer-black.jpg'],
      colors: [
        { name: 'Đen Obsidian', hex: '#15171E', image: '/images/blazer-black.jpg', hoverImage: '/images/blazer-black.jpg', gallery: ['/images/blazer-black.jpg'] },
      ],
      sizes: ['46', '48', '50', '52'],
      material: '100% Virgin Wool Ý',
      origin: 'NOIRÉ Men’s Atelier',
      care: 'Giặt khô chuyên nghiệp.',
      description: 'Thiết kế tinh giản thuộc bộ sưu tập NOIRÉ Men’s Atelier.',
      stock: 15,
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
    setEditingProd({ ...p, colors: p.colors.map((c) => ({ ...c })) })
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
    const parsedSizes = sizesInput.split(',').map((s) => s.trim()).filter(Boolean)
    const payload = { ...editingProd, sizes: parsedSizes.length ? parsedSizes : editingProd.sizes }
    try {
      if (isCreatingProd) {
        await apiRequest('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) })
      } else {
        await apiRequest(`/api/admin/products/${editingProd.id}`, { method: 'PUT', body: JSON.stringify(payload) })
      }
      setEditingProd(null)
      notify('Đã lưu thông tin sản phẩm.', 'gold')
      await Promise.all([reloadCatalog(), loadAdminData()])
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi lưu sản phẩm.', 'error')
    }
  }

  async function handleDeleteProduct(p: Product) {
    if (!window.confirm(`Bạn có chắc muốn xoá sản phẩm "${p.name}" (${p.sku})? Hành động này không thể hoàn tác.`)) return
    await apiRequest(`/api/admin/products/${p.id}`, { method: 'DELETE' })
    notify(`Đã xoá "${p.name}".`)
    await Promise.all([reloadCatalog(), loadAdminData()])
  }

  async function handleAdjustStock(id: string, delta: number) {
    await apiRequest(`/api/admin/products/${id}/stock`, { method: 'PATCH', body: JSON.stringify({ delta }) })
    await Promise.all([reloadCatalog(), loadAdminData()])
  }

  async function handleOrderStatus(id: string, status: OrderStatus) {
    await apiRequest(`/api/admin/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })
    notify(status === 'Cancelled' ? 'Đã huỷ đơn và hoàn lại tồn kho.' : 'Đã cập nhật trạng thái đơn hàng.', 'gold')
    await Promise.all([reloadCatalog(), loadAdminData()])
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
    await apiRequest(`/api/admin/discounts/${id}/toggle`, { method: 'PATCH' })
    await loadAdminData()
  }

  async function handleDeleteDiscount(d: DiscountCode) {
    if (!window.confirm(`Bạn có chắc muốn xoá mã giảm giá "${d.code}"?`)) return
    await apiRequest(`/api/admin/discounts/${d.id}`, { method: 'DELETE' })
    notify(`Đã xoá mã ${d.code}.`)
    await loadAdminData()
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
    await apiRequest(`/api/admin/inquiries/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) })
    await loadAdminData()
  }

  const unreadInquiries = inquiries.filter((i) => i.status !== 'Replied').length
  const activeTabMeta = ADMIN_TABS.find((t) => t.id === tab) ?? ADMIN_TABS[0]

  return (
    <div className="adm-workspace">
      <div className="adm-shell">
        {/* Full-Height Docked Frosted Glass Sidebar */}
        <aside className="adm-sidebar" aria-label="Menu quản trị">
          <div className="adm-brand-block">
            <Link to="/" style={{ display: 'inline-flex', alignItems: 'baseline', gap: 10 }}>
              <span className="serif" style={{ fontSize: 22, fontWeight: 600, letterSpacing: '0.2em', color: '#fff' }}>NOIRÉ</span>
              <span style={{ fontSize: 11, letterSpacing: '0.16em', color: '#d8be92', textTransform: 'uppercase' }}>Admin</span>
            </Link>
            <span className="adm-live-pill">
              <span className="adm-live-dot" />
              Quảng Ngãi · {currentUser?.role}
            </span>
          </div>

          <div className="adm-nav-list">
            {ADMIN_TABS.map((t) => {
              const IconComp = t.icon
              const isActive = tab === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`adm-nav-btn${isActive ? ' active' : ''}`}
                  onClick={() => setTab(t.id)}
                >
                  {isActive && (
                    <motion.span
                      layoutId="adm-active-pill"
                      className="adm-nav-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )}
                  <IconComp size={16} />
                  <span>{t.label}</span>
                  {t.id === 'messages' && unreadInquiries > 0 && (
                    <span
                      className="count-dot"
                      style={{
                        marginLeft: 'auto',
                        background: isActive ? '#111111' : '#c5a773',
                        color: isActive ? '#f4f1ea' : '#111111',
                      }}
                    >
                      {unreadInquiries}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div className="adm-sidebar-foot">
            <div style={{ fontSize: 12.5 }}>
              <strong style={{ display: 'block', color: '#fff' }}>{currentUser?.fullName}</strong>
              <span className="adm-muted" style={{ fontSize: 12 }}>{currentUser?.email}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8 }}>
              <Link to="/" className="adm-btn sm" style={{ justifyContent: 'space-between' }}>
                <span>Về cửa hàng</span>
                <ArrowUpRight size={14} />
              </Link>
              <button type="button" className="adm-btn sm danger" onClick={logout} title="Đăng xuất" aria-label="Đăng xuất">
                <LogOut size={14} />
              </button>
            </div>
          </div>
        </aside>

        {/* Main Frosted Glass Canvas */}
        <section className="adm-main">
          {/* Single-Row Glass Top Command Bar */}
          <div className="adm-topbar">
            <div style={{ minWidth: 0 }}>
              <h1 className="serif" style={{ fontSize: 24, margin: 0, fontWeight: 600, color: '#fff', lineHeight: 1.2 }}>
                {activeTabMeta.label}
              </h1>
              <div className="adm-muted" style={{ fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {activeTabMeta.subtitle}
              </div>
            </div>

            <div className="adm-topbar-actions">
              <div className="adm-search-wrap">
                <Search
                  size={15}
                  style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'rgba(244,241,234,0.5)' }}
                />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm sản phẩm, mã đơn, khách..."
                  aria-label="Tìm nhanh trong quản trị"
                />
              </div>

              <button
                type="button"
                className="adm-btn"
                style={{ width: 40, padding: 0 }}
                onClick={() => void Promise.all([reloadCatalog(), loadAdminData()])}
                title="Làm mới dữ liệu"
                aria-label="Làm mới dữ liệu"
              >
                <RefreshCw size={15} style={{ transform: refreshing ? 'rotate(180deg)' : 'none', transition: 'transform 500ms' }} />
              </button>

              <button type="button" className="adm-btn gold" onClick={openNewProduct}>
                <Plus size={15} /> Thêm sản phẩm
              </button>
            </div>
          </div>

          {/* Animated Tab Content */}
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              style={{ display: 'grid', gap: 20 }}
            >
              {/* ==================== DASHBOARD ==================== */}
              {tab === 'dashboard' && stats && (
                <>
                  <div className="adm-kpi-grid">
                    <div className="adm-kpi-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="adm-muted" style={{ fontSize: 12.5 }}>Doanh thu thực tế</span>
                        <span className="adm-kpi-icon"><DollarSign size={18} /></span>
                      </div>
                      <div className="adm-kpi-val num">{formatVnd(stats.totalRevenue)}</div>
                      <span className="adm-muted" style={{ fontSize: 12 }}>Tính từ các đơn hợp lệ (trừ đơn huỷ)</span>
                    </div>

                    <div className="adm-kpi-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="adm-muted" style={{ fontSize: 12.5 }}>Tổng đơn hàng</span>
                        <span className="adm-kpi-icon"><ShoppingBag size={18} /></span>
                      </div>
                      <div className="adm-kpi-val num">{stats.orderCount}</div>
                      <span className="adm-muted" style={{ fontSize: 12 }}>
                        {orders.filter((o) => o.status === 'Pending' || o.status === 'Processing').length} đơn đang xử lý
                      </span>
                    </div>

                    <div className="adm-kpi-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="adm-muted" style={{ fontSize: 12.5 }}>Sản phẩm đã bán</span>
                        <span className="adm-kpi-icon"><Package size={18} /></span>
                      </div>
                      <div className="adm-kpi-val num">{stats.totalUnitsSold.toLocaleString('vi-VN')}</div>
                      <span className="adm-muted" style={{ fontSize: 12 }}>Trên tổng {products.length} mẫu đang kinh doanh</span>
                    </div>

                    <div className="adm-kpi-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="adm-muted" style={{ fontSize: 12.5 }}>Cảnh báo tồn kho thấp</span>
                        <span
                          className="adm-kpi-icon"
                          style={
                            stats.lowStockCount > 0
                              ? { background: 'rgba(239,68,68,0.16)', borderColor: 'rgba(248,113,113,0.45)', color: '#fca5a5' }
                              : undefined
                          }
                        >
                          <AlertTriangle size={18} />
                        </span>
                      </div>
                      <div className="adm-kpi-val num" style={{ color: stats.lowStockCount > 0 ? '#fca5a5' : '#86efac' }}>
                        {stats.lowStockCount}
                      </div>
                      <span className="adm-muted" style={{ fontSize: 12 }}>Mẫu có số lượng tồn ≤ 10 sản phẩm</span>
                    </div>
                  </div>

                  {/* Interactive Charts Row */}
                  <div className="adm-charts-grid">
                    <div className="adm-glass">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
                        <div>
                          <span className="eyebrow" style={{ color: '#d8be92' }}>Biểu đồ doanh thu</span>
                          <h2 className="serif" style={{ fontSize: 22, margin: '4px 0 0', color: '#fff', fontWeight: 500 }}>
                            Xu hướng 6 tháng gần nhất
                          </h2>
                        </div>
                        <span className="adm-badge gold">Số liệu thực</span>
                      </div>
                      <div style={{ width: '100%', height: 270 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={stats.monthlySeries}>
                            <defs>
                              <linearGradient id="admChampagneArea" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#d8be92" stopOpacity={0.5} />
                                <stop offset="100%" stopColor="#d8be92" stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.08)" />
                            <XAxis dataKey="month" stroke="rgba(244,241,234,0.55)" axisLine={false} tickLine={false} fontSize={12} />
                            <YAxis
                              tickFormatter={(v: number) => `${Math.round(v / 1e6)}tr`}
                              stroke="rgba(244,241,234,0.55)"
                              axisLine={false}
                              tickLine={false}
                              width={52}
                              fontSize={12}
                            />
                            <Tooltip
                              contentStyle={{
                                background: 'rgba(18,18,22,0.92)',
                                border: '1px solid rgba(197,167,115,0.4)',
                                borderRadius: 12,
                                color: '#fff',
                              }}
                              formatter={(v) => [formatVnd(Number(v)), 'Doanh thu']}
                            />
                            <Area
                              type="monotone"
                              dataKey="revenue"
                              stroke="#d8be92"
                              strokeWidth={2.5}
                              fill="url(#admChampagneArea)"
                              activeDot={{ r: 6, fill: '#d8be92', stroke: '#111111', strokeWidth: 2 }}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="adm-glass" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <div>
                        <span className="eyebrow" style={{ color: '#d8be92' }}>Cơ cấu sản phẩm</span>
                        <h2 className="serif" style={{ fontSize: 22, margin: '4px 0 0', color: '#fff', fontWeight: 500 }}>
                          Phân bổ theo danh mục
                        </h2>
                      </div>
                      <div style={{ width: '100%', height: 195 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={categoryBreakdown}
                              dataKey="sold"
                              nameKey="name"
                              innerRadius={52}
                              outerRadius={80}
                              paddingAngle={3}
                            >
                              {categoryBreakdown.map((entry, idx) => (
                                <Cell key={entry.name} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} stroke="none" />
                              ))}
                            </Pie>
                            <Tooltip
                              contentStyle={{
                                background: 'rgba(18,18,22,0.92)',
                                border: '1px solid rgba(197,167,115,0.4)',
                                borderRadius: 12,
                                color: '#fff',
                              }}
                              formatter={(v) => [`${v} sản phẩm đã bán`, 'Lượt bán']}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12.5 }}>
                        {categoryBreakdown.map((c, idx) => (
                          <div key={c.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, overflow: 'hidden' }}>
                              <span style={{ width: 9, height: 9, borderRadius: '50%', background: DONUT_COLORS[idx % DONUT_COLORS.length], flexShrink: 0 }} />
                              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</span>
                            </span>
                            <strong className="num" style={{ color: '#d8be92' }}>{c.count}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Split: Recent Orders + Quick Restock */}
                  <div className="adm-split-grid">
                    <div className="adm-glass" style={{ display: 'grid', gap: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3 className="serif" style={{ fontSize: 20, margin: 0, color: '#fff' }}>Đơn hàng gần đây</h3>
                        <button type="button" className="adm-btn sm" onClick={() => setTab('orders')}>Xem tất cả</button>
                      </div>
                      <div style={{ display: 'grid', gap: 10 }}>
                        {orders.slice(0, 5).map((o) => (
                          <div
                            key={o.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 12,
                              padding: '12px 14px',
                              borderRadius: 12,
                              background: 'rgba(255,255,255,0.04)',
                              border: '1px solid rgba(255,255,255,0.06)',
                              cursor: 'pointer',
                            }}
                            onClick={() => setInspectOrder(o)}
                          >
                            <div>
                              <strong className="num">{o.code}</strong>
                              <span className="adm-muted" style={{ fontSize: 12.5, marginLeft: 10 }}>{o.customerName}</span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                              <span className={`adm-badge${o.status === 'Delivered' ? ' green' : o.status === 'Cancelled' ? ' red' : ' gold'}`}>
                                {STATUS_LABELS[o.status]}
                              </span>
                              <strong className="num">{formatVnd(o.total)}</strong>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="adm-glass" style={{ display: 'grid', gap: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3 className="serif" style={{ fontSize: 20, margin: 0, color: '#fff' }}>Nhập nhanh tồn thấp</h3>
                        <button type="button" className="adm-btn sm" onClick={() => setTab('inventory')}>Kho hàng</button>
                      </div>
                      <div style={{ display: 'grid', gap: 10 }}>
                        {lowStockList.map((p) => (
                          <div
                            key={p.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 10,
                              padding: '10px 12px',
                              borderRadius: 12,
                              background: 'rgba(255,255,255,0.04)',
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
                              <div className="adm-muted" style={{ fontSize: 12 }}>Còn <strong style={{ color: p.stock <= 10 ? '#fca5a5' : '#d8be92' }}>{p.stock}</strong> · {p.sku}</div>
                            </div>
                            <button type="button" className="adm-btn sm gold" onClick={() => void handleAdjustStock(p.id, 5)}>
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
                        <tr><th>Sản phẩm</th><th>SKU</th><th>Kích cỡ</th><th>Màu</th><th>Giá bán</th><th>Tồn</th><th>Thao tác</th></tr>
                      </thead>
                      <tbody>
                        {filteredProducts.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                <img src={p.colors[0]?.image ?? p.images[0]} alt={p.name} style={{ width: 42, height: 54, objectFit: 'cover', borderRadius: 8 }} />
                                <div>
                                  <strong>{p.name}</strong>
                                  <div className="adm-muted" style={{ fontSize: 12 }}>{p.categoryLabel}</div>
                                </div>
                              </div>
                            </td>
                            <td className="num">{p.sku}</td>
                            <td style={{ fontSize: 12.5 }}>{p.sizes.join(', ')}</td>
                            <td>
                              <div style={{ display: 'flex', gap: 5 }}>
                                {p.colors.map((c) => (
                                  <span
                                    key={c.name}
                                    title={c.name}
                                    style={{ width: 15, height: 15, borderRadius: '50%', background: c.hex, border: '1.5px solid rgba(255,255,255,0.4)' }}
                                  />
                                ))}
                              </div>
                            </td>
                            <td className="num"><strong>{formatVnd(p.price)}</strong></td>
                            <td className="num">
                              <span className={`adm-badge${p.stock <= 10 ? ' red' : ' green'}`}>{p.stock}</span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button type="button" className="adm-btn sm" onClick={() => openEditProduct(p)}>Sửa</button>
                                <button type="button" className="adm-btn sm danger" onClick={() => void handleDeleteProduct(p)} aria-label={`Xoá ${p.name}`}>
                                  <Trash2 size={14} />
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
                <div className="adm-kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
                  {categories.map((c) => {
                    const count = products.filter((p) => p.category === c.slug).length
                    const sold = products.filter((p) => p.category === c.slug).reduce((s, p) => s + p.soldCount, 0)
                    return (
                      <div key={c.slug} className="adm-glass" style={{ padding: 0, overflow: 'hidden' }}>
                        <div style={{ height: 150, position: 'relative' }}>
                          <img src={c.image} alt={c.name} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top' }} />
                          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg, rgba(16,16,20,0.92), transparent)' }} />
                          <span className="adm-badge gold" style={{ position: 'absolute', top: 12, right: 12 }}>{count} mẫu</span>
                        </div>
                        <div style={{ padding: 18, display: 'grid', gap: 6 }}>
                          <strong className="serif" style={{ fontSize: 20, color: '#fff' }}>{c.name}</strong>
                          <span className="adm-muted" style={{ fontSize: 13 }}>{c.tagline}</span>
                          <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 10, marginTop: 6, borderTop: '1px solid rgba(255,255,255,0.08)', fontSize: 12.5 }}>
                            <span className="adm-muted">Slug: {c.slug}</span>
                            <strong className="num" style={{ color: '#d8be92' }}>{sold} lượt bán</strong>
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
                              <strong className="num">{o.code}</strong>
                              <div className="adm-muted" style={{ fontSize: 12 }}>{new Date(o.createdAt).toLocaleDateString('vi-VN')}</div>
                            </td>
                            <td>
                              <strong>{o.customerName}</strong>
                              <div className="adm-muted" style={{ fontSize: 12 }}>{o.customerPhone} · {o.city}</div>
                            </td>
                            <td>
                              <span className={`adm-badge${o.paymentStatus === 'Paid' ? ' green' : ' gold'}`}>
                                {o.paymentStatus === 'Paid' ? 'Đã TT' : o.paymentMethod === 'BankTransfer' ? 'Chờ QR' : 'COD'}
                              </span>
                            </td>
                            <td className="num"><strong>{formatVnd(o.total)}</strong></td>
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
                              <button type="button" className="adm-btn sm" onClick={() => setInspectOrder(o)}>
                                <Eye size={14} /> Xem
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* ==================== CUSTOMERS ==================== */}
              {tab === 'customers' && (
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead><tr><th>Khách hàng</th><th>Liên hệ</th><th>Thành phố</th><th>Hạng thẻ</th><th>Chi tiêu tích luỹ</th></tr></thead>
                    <tbody>
                      {filteredCustomers.map((u) => (
                        <tr key={u.id}>
                          <td><strong>{u.fullName}</strong></td>
                          <td>{u.email}<div className="adm-muted" style={{ fontSize: 12 }}>{u.phone}</div></td>
                          <td>{u.city}</td>
                          <td><span className="adm-badge gold">{u.tier}</span></td>
                          <td className="num"><strong style={{ color: '#d8be92' }}>{formatVnd(u.totalSpent)}</strong></td>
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
                    <h3 className="serif" style={{ fontSize: 20, margin: '0 0 16px', color: '#fff' }}>Tạo mã ưu đãi mới</h3>
                    <div className="form-2">
                      <div className="adm-field">
                        <label htmlFor="disc-code">Mã giảm giá *</label>
                        <input id="disc-code" required placeholder="VD: NOIRE15" value={newDiscount.code} onChange={(e) => setNewDiscount({ ...newDiscount, code: e.target.value })} />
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
                        <input id="disc-val" type="number" required value={newDiscount.value} onChange={(e) => setNewDiscount({ ...newDiscount, value: e.target.value })} />
                      </div>
                      <div className="adm-field">
                        <label htmlFor="disc-min">Đơn tối thiểu (₫)</label>
                        <input id="disc-min" type="number" required value={newDiscount.minOrder} onChange={(e) => setNewDiscount({ ...newDiscount, minOrder: e.target.value })} />
                      </div>
                    </div>
                    <button type="submit" className="adm-btn gold"><Plus size={15} /> Tạo mã giảm giá</button>
                  </form>

                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead><tr><th>Mã</th><th>Ưu đãi</th><th>Đơn tối thiểu</th><th>Lượt dùng</th><th>Trạng thái</th><th /></tr></thead>
                      <tbody>
                        {discounts.map((d) => (
                          <tr key={d.id}>
                            <td><strong className="num" style={{ color: '#d8be92' }}>{d.code}</strong></td>
                            <td className="num">{d.type === 'percent' ? `${d.value}%` : formatVnd(d.value)}</td>
                            <td className="num">{formatVnd(d.minOrder)}</td>
                            <td className="num">{d.usedCount}</td>
                            <td>
                              <button type="button" className={`adm-btn sm${d.active ? ' gold' : ''}`} onClick={() => void handleToggleDiscount(d.id)}>
                                {d.active ? 'Đang bật' : 'Tạm tắt'}
                              </button>
                            </td>
                            <td>
                              <button type="button" className="adm-btn sm danger" onClick={() => void handleDeleteDiscount(d)} aria-label={`Xoá mã ${d.code}`}>
                                <Trash2 size={14} />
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
                    <thead><tr><th>SKU</th><th>Sản phẩm</th><th>Đã bán</th><th>Mức tồn kho</th><th>Trạng thái</th><th>Điều chỉnh nhanh</th></tr></thead>
                    <tbody>
                      {filteredProducts.map((p) => {
                        const pct = Math.min(100, Math.round((p.stock / 40) * 100))
                        const barColor = p.stock <= 8 ? '#f87171' : p.stock <= 16 ? '#d8be92' : '#4ade80'
                        return (
                          <tr key={p.id}>
                            <td className="num">{p.sku}</td>
                            <td><strong>{p.name}</strong></td>
                            <td className="num">{p.soldCount}</td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <strong className="num" style={{ minWidth: 26 }}>{p.stock}</strong>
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
                                <button type="button" className="adm-btn sm gold" onClick={() => void handleAdjustStock(p.id, 5)}>+5</button>
                                <button type="button" className="adm-btn sm" onClick={() => void handleAdjustStock(p.id, 10)}>+10</button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* ==================== MESSAGES ==================== */}
              {tab === 'messages' && (
                inquiries.length === 0 ? (
                  <div className="adm-glass" style={{ textAlign: 'center', padding: 52 }}>
                    <MessageSquare size={32} color="#c5a773" style={{ margin: '0 auto 12px' }} />
                    <p className="adm-muted" style={{ margin: 0 }}>Chưa có tin nhắn hoặc lịch hẹn nào từ khách hàng.</p>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: 14 }}>
                    {inquiries.map((m) => (
                      <div
                        key={m.id}
                        className="adm-glass"
                        style={{
                          padding: 20,
                          borderColor: m.status === 'Replied' ? 'rgba(255,255,255,0.08)' : 'rgba(197,167,115,0.45)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 18,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ display: 'grid', gap: 6, flex: 1, minWidth: 260 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <span className={`adm-badge${m.status === 'Replied' ? ' green' : ' gold'}`}>
                              {m.status === 'Replied' ? 'Đã phản hồi' : 'Mới'}
                            </span>
                            <strong style={{ color: '#fff' }}>{m.topic}</strong>
                            <span className="adm-muted num" style={{ fontSize: 12 }}>{new Date(m.createdAt).toLocaleString('vi-VN')}</span>
                          </div>
                          <p style={{ margin: '4px 0', fontSize: 14, color: 'rgba(244,241,234,0.88)', lineHeight: 1.65 }}>{m.message}</p>
                          <div className="adm-muted" style={{ fontSize: 12.5 }}>
                            <strong style={{ color: '#d8be92' }}>{m.name}</strong> · {m.email}{m.phone ? ` · ${m.phone}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          className={`adm-btn sm${m.status === 'Replied' ? '' : ' gold'}`}
                          onClick={() => void handleInquiryStatus(m.id, m.status === 'Replied' ? 'New' : 'Replied')}
                        >
                          <Check size={14} /> {m.status === 'Replied' ? 'Đánh dấu chưa đọc' : 'Đánh dấu đã xử lý'}
                        </button>
                      </div>
                    ))}
                  </div>
                )
              )}

              {/* ==================== USERS & ROLES ==================== */}
              {tab === 'users' && (
                <>
                  {!isStrictAdmin && (
                    <div className="adm-glass" style={{ padding: '14px 20px', borderColor: 'rgba(197,167,115,0.4)', fontSize: 13.5 }}>
                      Chỉ tài khoản <strong>Admin</strong> mới có quyền thay đổi vai trò thành viên.
                    </div>
                  )}
                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead><tr><th>Người dùng</th><th>Email</th><th>Ngày tham gia</th><th>Vai trò</th></tr></thead>
                      <tbody>
                        {users.map((u) => (
                          <tr key={u.id}>
                            <td><strong>{u.fullName}</strong></td>
                            <td>{u.email}</td>
                            <td className="num">{u.joinedAt}</td>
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

      {/* Frosted Glass Order Detail Modal */}
      {inspectOrder && (
        <div className="drawer-backdrop modal-center" onClick={() => setInspectOrder(null)}>
          <div role="dialog" aria-modal="true" className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div>
                <span className="eyebrow" style={{ color: '#d8be92' }}>Chi tiết đơn hàng</span>
                <h3 className="serif" style={{ fontSize: 26, margin: '4px 0 0', color: '#fff' }}>{inspectOrder.code}</h3>
              </div>
              <button type="button" className="adm-btn sm" onClick={() => setInspectOrder(null)} aria-label="Đóng">
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'grid', gap: 10, padding: 16, borderRadius: 14, background: 'rgba(255,255,255,0.04)', marginBottom: 18, fontSize: 13.5 }}>
              <div><span className="adm-muted">Khách hàng:</span> <strong>{inspectOrder.customerName}</strong> ({inspectOrder.customerPhone})</div>
              <div><span className="adm-muted">Email:</span> {inspectOrder.customerEmail}</div>
              <div><span className="adm-muted">Địa chỉ:</span> {inspectOrder.address}, {inspectOrder.city}</div>
              <div><span className="adm-muted">Thanh toán:</span> {inspectOrder.paymentMethod} · <strong>{inspectOrder.paymentStatus}</strong>{inspectOrder.transactionId ? ` (${inspectOrder.transactionId})` : ''}</div>
              {inspectOrder.deliverySlot && <div><span className="adm-muted">Khung giờ giao:</span> {inspectOrder.deliverySlot}</div>}
            </div>

            <div style={{ display: 'grid', gap: 10, marginBottom: 18 }}>
              {inspectOrder.items.map((it, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <img src={it.image} alt={it.name} style={{ width: 40, height: 52, objectFit: 'cover', borderRadius: 6 }} />
                    <div>
                      <strong>{it.name}</strong>
                      <div className="adm-muted" style={{ fontSize: 12 }}>Cỡ {it.size} · {it.color} × {it.quantity}</div>
                    </div>
                  </div>
                  <strong className="num">{formatVnd(it.price * it.quantity)}</strong>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.1)', fontSize: 18, fontWeight: 600 }}>
              <span>Tổng thanh toán</span>
              <span className="num" style={{ color: '#d8be92' }}>{formatVnd(inspectOrder.total)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Frosted Glass Product Create/Edit Modal */}
      {editingProd && (
        <div className="drawer-backdrop modal-center" onClick={() => setEditingProd(null)}>
          <form role="dialog" aria-modal="true" className="adm-modal" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void saveProduct(e)}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 className="serif" style={{ fontSize: 26, margin: 0, color: '#fff' }}>
                {isCreatingProd ? 'Thêm sản phẩm mới' : 'Chỉnh sửa sản phẩm'}
              </h3>
              <button type="button" className="adm-btn sm" onClick={() => setEditingProd(null)} aria-label="Đóng">
                <X size={16} />
              </button>
            </div>

            <div className="adm-field">
              <label htmlFor="ed-name">Tên sản phẩm *</label>
              <input id="ed-name" required value={editingProd.name} onChange={(e) => setEditingProd({ ...editingProd, name: e.target.value })} />
            </div>
            <div className="form-2">
              <div className="adm-field">
                <label htmlFor="ed-sku">SKU *</label>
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
                <label htmlFor="ed-price">Giá bán (₫) *</label>
                <input id="ed-price" type="number" required value={editingProd.price} onChange={(e) => setEditingProd({ ...editingProd, price: Number(e.target.value) })} />
              </div>
              <div className="adm-field">
                <label htmlFor="ed-compare">Giá gốc (tuỳ chọn, ₫)</label>
                <input
                  id="ed-compare"
                  type="number"
                  value={editingProd.compareAtPrice ?? ''}
                  onChange={(e) => setEditingProd({ ...editingProd, compareAtPrice: e.target.value ? Number(e.target.value) : undefined })}
                  placeholder="Để trống nếu không giảm"
                />
              </div>
            </div>
            <div className="form-2">
              <div className="adm-field">
                <label htmlFor="ed-stock">Tồn kho *</label>
                <input id="ed-stock" type="number" required value={editingProd.stock} onChange={(e) => setEditingProd({ ...editingProd, stock: Number(e.target.value) })} />
              </div>
              <div className="adm-field">
                <label htmlFor="ed-sizes">Kích cỡ (phân cách dấu phẩy)</label>
                <input id="ed-sizes" value={sizesInput} onChange={(e) => setSizesInput(e.target.value)} placeholder="S, M, L, XL hoặc 29, 30, 31" />
              </div>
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
                <label>Phiên bản màu sắc &amp; Hình ảnh</label>
                <button
                  type="button"
                  className="adm-btn sm"
                  onClick={() =>
                    setEditingProd({
                      ...editingProd,
                      colors: [
                        ...editingProd.colors,
                        { name: 'Màu mới', hex: '#1c1c1c', image: '/images/blazer-black.jpg', hoverImage: '/images/blazer-black.jpg', gallery: ['/images/blazer-black.jpg'] },
                      ],
                    })
                  }
                >
                  <Plus size={13} /> Thêm màu
                </button>
              </div>
              <div style={{ display: 'grid', gap: 10 }}>
                {editingProd.colors.map((c, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '44px 1fr auto auto',
                      gap: 8,
                      alignItems: 'center',
                      padding: 10,
                      borderRadius: 12,
                      background: 'rgba(255,255,255,0.05)',
                      border: '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    <img src={c.image} alt={c.name} style={{ width: 44, height: 56, objectFit: 'cover', borderRadius: 6 }} />
                    <div style={{ display: 'grid', gap: 6 }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input value={c.name} onChange={(e) => setEditingProd({ ...editingProd, colors: editingProd.colors.map((x, i) => i === idx ? { ...x, name: e.target.value } : x) })} placeholder="Tên màu" style={{ flex: 1, height: 36 }} />
                        <input type="color" value={c.hex} onChange={(e) => setEditingProd({ ...editingProd, colors: editingProd.colors.map((x, i) => i === idx ? { ...x, hex: e.target.value } : x) })} style={{ width: 42, height: 36, padding: 2 }} aria-label="Mã màu" />
                      </div>
                      <input value={c.image} onChange={(e) => setEditingProd({ ...editingProd, colors: editingProd.colors.map((x, i) => i === idx ? { ...x, image: e.target.value, gallery: [e.target.value] } : x) })} placeholder="/images/..." style={{ height: 36 }} />
                    </div>
                    <label className="adm-btn sm" style={{ cursor: 'pointer' }}>
                      <Upload size={13} /> {uploading ? '…' : 'Ảnh'}
                      <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => void handleFileUpload(e.target.files?.[0], idx)} />
                    </label>
                    {editingProd.colors.length > 1 && (
                      <button
                        type="button"
                        className="adm-btn sm danger"
                        onClick={() => setEditingProd({ ...editingProd, colors: editingProd.colors.filter((_, i) => i !== idx) })}
                        aria-label="Xoá màu"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="adm-field">
              <label htmlFor="ed-desc">Mô tả</label>
              <textarea id="ed-desc" rows={3} value={editingProd.description} onChange={(e) => setEditingProd({ ...editingProd, description: e.target.value })} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="adm-btn" onClick={() => setEditingProd(null)}>Huỷ</button>
              <button type="submit" className="adm-btn gold">Lưu sản phẩm</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
