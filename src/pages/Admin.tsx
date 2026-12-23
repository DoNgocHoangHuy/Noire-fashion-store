import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Boxes, FolderTree, LayoutDashboard, MessageSquare, Package, Plus, ShoppingCart, Tag, Trash2, Upload, UserCog, Users, X,
} from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { apiRequest, formatVnd, uploadProductImage } from '../api'
import { useStore } from '../context/StoreContext'
import type {
  AdminDashboardStats, CategorySlug, ContactInquiry, DiscountCode, Order, OrderStatus, Product, UserProfile, UserRole,
} from '../types'

type AdminTab = 'dashboard' | 'products' | 'categories' | 'orders' | 'customers' | 'discounts' | 'inventory' | 'messages' | 'users'

const ADMIN_TABS: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'products', label: 'Sản phẩm', icon: Package },
  { id: 'categories', label: 'Danh mục', icon: FolderTree },
  { id: 'orders', label: 'Đơn hàng', icon: ShoppingCart },
  { id: 'customers', label: 'Khách hàng', icon: Users },
  { id: 'discounts', label: 'Mã giảm giá', icon: Tag },
  { id: 'inventory', label: 'Tồn kho', icon: Boxes },
  { id: 'messages', label: 'Tin nhắn', icon: MessageSquare },
  { id: 'users', label: 'Phân quyền', icon: UserCog },
]

export function Admin() {
  const { currentUser, products, categories, reloadCatalog, notify } = useStore()
  const [tab, setTab] = useState<AdminTab>('dashboard')
  const [stats, setStats] = useState<AdminDashboardStats | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [customers, setCustomers] = useState<UserProfile[]>([])
  const [discounts, setDiscounts] = useState<DiscountCode[]>([])
  const [users, setUsers] = useState<UserProfile[]>([])
  const [inquiries, setInquiries] = useState<ContactInquiry[]>([])
  const [editingProd, setEditingProd] = useState<Product | null>(null)
  const [sizesInput, setSizesInput] = useState('')
  const [isCreatingProd, setIsCreatingProd] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [newDiscount, setNewDiscount] = useState({ code: '', type: 'percent' as 'percent' | 'fixed', value: '15', minOrder: '3000000', description: '' })

  const isStaffOrAdmin = Boolean(currentUser && (currentUser.role === 'Admin' || currentUser.role === 'Staff'))
  const isStrictAdmin = currentUser?.role === 'Admin'

  const loadAdminData = useCallback(async () => {
    if (!isStaffOrAdmin) return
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
    }
  }, [isStaffOrAdmin, notify])

  useEffect(() => {
    void loadAdminData()
  }, [loadAdminData])

  // Escape key closes product modal
  useEffect(() => {
    if (!editingProd) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingProd(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editingProd])

  if (!isStaffOrAdmin) {
    return (
      <div className="page-offset" style={{ paddingBottom: 88 }}>
        <div className="container" style={{ maxWidth: 500 }}>
          <div className="panel-box" style={{ textAlign: 'center', padding: '52px 32px' }}>
            <span className="eyebrow">Khu vực giới hạn</span>
            <h1 className="serif" style={{ fontSize: 32, margin: '8px 0 12px' }}>Cổng quản trị NOIRÉ</h1>
            <p className="muted" style={{ marginBottom: 24 }}>
              Vui lòng đăng nhập bằng tài khoản Quản trị viên hoặc Nhân viên được cấp quyền để tiếp tục.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Link to="/account" className="btn-lux">Đăng nhập tài khoản</Link>
              <Link to="/" className="btn-lux outline">Về trang chủ</Link>
            </div>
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

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar" aria-label="Menu quản trị">
        <div style={{ padding: '0 14px 18px', borderBottom: '1px solid rgba(255,255,255,0.1)', marginBottom: 10 }}>
          <div className="eyebrow" style={{ color: 'var(--champagne)' }}>{currentUser?.role}</div>
          <div className="serif" style={{ fontSize: 22, marginTop: 4 }}>Quản trị NOIRÉ</div>
        </div>
        {ADMIN_TABS.map((t) => {
          const IconComp = t.icon
          return (
            <button key={t.id} type="button" className={`admin-nav-btn${tab === t.id ? ' active' : ''}`} onClick={() => setTab(t.id)}>
              <IconComp size={16} />
              <span>{t.label}</span>
              {t.id === 'messages' && unreadInquiries > 0 && (
                <span className="count-dot" style={{ marginLeft: 'auto' }}>{unreadInquiries}</span>
              )}
            </button>
          )
        })}
      </aside>

      <section className="admin-main">
        {tab === 'dashboard' && stats && (
          <>
            <div style={{ marginBottom: 24 }}>
              <span className="eyebrow">Tổng quan hoạt động</span>
              <h1 className="serif" style={{ fontSize: 34, margin: '4px 0 0', fontWeight: 500 }}>
                Doanh thu &amp; Đơn hàng thực tế
              </h1>
            </div>

            <div className="admin-kpi-grid">
              <div className="admin-kpi"><span>Doanh thu (trừ đơn huỷ)</span><strong className="num">{formatVnd(stats.totalRevenue)}</strong></div>
              <div className="admin-kpi"><span>Tổng đơn hàng</span><strong className="num">{stats.orderCount}</strong></div>
              <div className="admin-kpi"><span>Sản phẩm đã bán</span><strong className="num">{stats.totalUnitsSold}</strong></div>
              <div className="admin-kpi"><span>Tồn kho thấp (≤ 10)</span><strong className="num" style={{ color: stats.lowStockCount > 0 ? '#991b1b' : 'inherit' }}>{stats.lowStockCount}</strong></div>
            </div>

            <div className="panel-box">
              <div style={{ marginBottom: 16 }}>
                <span className="eyebrow">Số liệu thực tế theo tháng</span>
                <h3 className="serif" style={{ fontSize: 22, margin: '4px 0 0' }}>Doanh thu 6 tháng gần nhất</h3>
              </div>
              <div style={{ width: '100%', height: 280 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={stats.monthlySeries}>
                    <defs>
                      <linearGradient id="champagneFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#B49A70" stopOpacity={0.42} />
                        <stop offset="100%" stopColor="#B49A70" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ece8df" />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v: number) => `${Math.round(v / 1e6)}tr`} axisLine={false} tickLine={false} width={54} />
                    <Tooltip formatter={(v) => formatVnd(Number(v))} />
                    <Area type="monotone" dataKey="revenue" name="Doanh thu" stroke="#111111" strokeWidth={2} fill="url(#champagneFill)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        )}

        {tab === 'products' && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
              <div>
                <span className="eyebrow">Danh mục hàng hoá</span>
                <h1 className="serif" style={{ fontSize: 34, margin: '4px 0 0', fontWeight: 500 }}>Quản lý sản phẩm ({products.length})</h1>
              </div>
              <button type="button" className="btn-lux sm" onClick={openNewProduct}>
                <Plus size={14} /> Thêm sản phẩm
              </button>
            </div>
            <div className="table-card">
              <table className="lux-table">
                <thead>
                  <tr><th>Sản phẩm</th><th>SKU</th><th>Kích cỡ</th><th>Giá bán</th><th>Tồn kho</th><th>Thao tác</th></tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <img src={p.colors[0]?.image ?? p.images[0]} alt={p.name} style={{ width: 42, height: 54, objectFit: 'cover', borderRadius: 6 }} />
                          <div>
                            <strong>{p.name}</strong>
                            <div className="muted" style={{ fontSize: 12 }}>{p.categoryLabel}</div>
                          </div>
                        </div>
                      </td>
                      <td className="num">{p.sku}</td>
                      <td style={{ fontSize: 12.5 }}>{p.sizes.join(', ')}</td>
                      <td className="num"><strong>{formatVnd(p.price)}</strong></td>
                      <td className="num">{p.stock}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button type="button" className="btn-lux outline sm" onClick={() => openEditProduct(p)}>Sửa</button>
                          <button type="button" className="btn-lux outline sm" onClick={() => void handleDeleteProduct(p)} aria-label={`Xoá ${p.name}`}><Trash2 size={13} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'categories' && (
          <>
            <div style={{ marginBottom: 24 }}>
              <span className="eyebrow">Phân loại</span>
              <h1 className="serif" style={{ fontSize: 34, margin: '4px 0 0', fontWeight: 500 }}>Danh mục sản phẩm</h1>
            </div>
            <div className="table-card">
              <table className="lux-table">
                <thead><tr><th>Danh mục</th><th>Đường dẫn</th><th>Mô tả</th><th>Số sản phẩm</th></tr></thead>
                <tbody>
                  {categories.map((c) => (
                    <tr key={c.slug}>
                      <td><strong>{c.name}</strong></td>
                      <td className="muted">{c.slug}</td>
                      <td>{c.tagline}</td>
                      <td className="num">{products.filter((p) => p.category === c.slug).length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'orders' && (
          <>
            <div style={{ marginBottom: 24 }}>
              <span className="eyebrow">Vận hành</span>
              <h1 className="serif" style={{ fontSize: 34, margin: '4px 0 0', fontWeight: 500 }}>Quản lý đơn hàng ({orders.length})</h1>
            </div>
            <div className="table-card">
              <table className="lux-table">
                <thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Thanh toán</th><th>Tổng tiền</th><th>Trạng thái</th></tr></thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td><strong>{o.code}</strong><div className="muted" style={{ fontSize: 12 }}>{o.transactionId ?? ''}</div></td>
                      <td><strong>{o.customerName}</strong><div className="muted" style={{ fontSize: 12.5 }}>{o.customerPhone} · {o.city}</div></td>
                      <td>
                        <span className={`status-pill${o.paymentStatus === 'Paid' ? ' green' : ' gold'}`}>
                          {o.paymentStatus === 'Paid' ? 'Đã TT' : o.paymentMethod === 'BankTransfer' ? 'Chờ QR' : 'COD'}
                        </span>
                      </td>
                      <td className="num"><strong>{formatVnd(o.total)}</strong></td>
                      <td>
                        <select className="select-lux" aria-label={`Trạng thái đơn ${o.code}`} value={o.status} onChange={(e) => void handleOrderStatus(o.id, e.target.value as OrderStatus)}>
                          <option value="Pending">Chờ xác nhận</option>
                          <option value="Processing">Đang chuẩn bị</option>
                          <option value="Shipping">Đang giao</option>
                          <option value="Delivered">Hoàn thành</option>
                          <option value="Cancelled">Đã huỷ (Hoàn kho)</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'customers' && (
          <>
            <div style={{ marginBottom: 24 }}>
              <span className="eyebrow">Khách hàng</span>
              <h1 className="serif" style={{ fontSize: 34, margin: '4px 0 0', fontWeight: 500 }}>Danh sách thành viên</h1>
            </div>
            <div className="table-card">
              <table className="lux-table">
                <thead><tr><th>Khách hàng</th><th>Liên hệ</th><th>Thành phố</th><th>Hạng thẻ</th><th>Chi tiêu tích luỹ</th></tr></thead>
                <tbody>
                  {customers.map((u) => (
                    <tr key={u.id}>
                      <td><strong>{u.fullName}</strong></td>
                      <td>{u.email}<div className="muted" style={{ fontSize: 12.5 }}>{u.phone}</div></td>
                      <td>{u.city}</td>
                      <td><span className="status-pill gold">{u.tier}</span></td>
                      <td className="num"><strong>{formatVnd(u.totalSpent)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'discounts' && (
          <>
            <div style={{ marginBottom: 24 }}>
              <span className="eyebrow">Khuyến mãi</span>
              <h1 className="serif" style={{ fontSize: 34, margin: '4px 0 0', fontWeight: 500 }}>Mã giảm giá</h1>
            </div>
            <form className="panel-box" style={{ marginBottom: 22 }} onSubmit={(e) => void handleCreateDiscount(e)}>
              <div className="form-2">
                <div className="field-lux">
                  <label htmlFor="disc-code">Mã giảm giá *</label>
                  <input id="disc-code" required placeholder="VD: WINTER15" value={newDiscount.code} onChange={(e) => setNewDiscount({ ...newDiscount, code: e.target.value })} />
                </div>
                <div className="field-lux">
                  <label htmlFor="disc-type">Loại ưu đãi</label>
                  <select id="disc-type" value={newDiscount.type} onChange={(e) => setNewDiscount({ ...newDiscount, type: e.target.value as 'percent' | 'fixed' })}>
                    <option value="percent">Phần trăm (%)</option>
                    <option value="fixed">Số tiền cố định (₫)</option>
                  </select>
                </div>
                <div className="field-lux">
                  <label htmlFor="disc-val">Giá trị giảm</label>
                  <input id="disc-val" type="number" required value={newDiscount.value} onChange={(e) => setNewDiscount({ ...newDiscount, value: e.target.value })} />
                </div>
                <div className="field-lux">
                  <label htmlFor="disc-min">Đơn tối thiểu (₫)</label>
                  <input id="disc-min" type="number" required value={newDiscount.minOrder} onChange={(e) => setNewDiscount({ ...newDiscount, minOrder: e.target.value })} />
                </div>
              </div>
              <button type="submit" className="btn-lux sm"><Plus size={14} /> Tạo mã giảm giá</button>
            </form>
            <div className="table-card">
              <table className="lux-table">
                <thead><tr><th>Mã</th><th>Ưu đãi</th><th>Đơn tối thiểu</th><th>Lượt dùng</th><th>Trạng thái</th><th /></tr></thead>
                <tbody>
                  {discounts.map((d) => (
                    <tr key={d.id}>
                      <td><strong>{d.code}</strong></td>
                      <td className="num">{d.type === 'percent' ? `${d.value}%` : formatVnd(d.value)}</td>
                      <td className="num">{formatVnd(d.minOrder)}</td>
                      <td className="num">{d.usedCount}</td>
                      <td><button type="button" className="btn-lux outline sm" onClick={() => void handleToggleDiscount(d.id)}>{d.active ? 'Đang bật' : 'Tạm tắt'}</button></td>
                      <td><button type="button" className="btn-lux outline sm" onClick={() => void handleDeleteDiscount(d)} aria-label={`Xoá mã ${d.code}`}><Trash2 size={13} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'inventory' && (
          <>
            <div style={{ marginBottom: 24 }}>
              <span className="eyebrow">Kho hàng</span>
              <h1 className="serif" style={{ fontSize: 34, margin: '4px 0 0', fontWeight: 500 }}>Quản lý tồn kho</h1>
            </div>
            <div className="table-card">
              <table className="lux-table">
                <thead><tr><th>SKU</th><th>Sản phẩm</th><th>Đã bán</th><th>Tồn hiện tại</th><th>Tình trạng</th><th>Điều chỉnh</th></tr></thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td className="num">{p.sku}</td>
                      <td><strong>{p.name}</strong></td>
                      <td className="num">{p.soldCount}</td>
                      <td className="num"><strong>{p.stock}</strong></td>
                      <td><span className={`status-pill${p.stock <= 8 ? ' red' : ' green'}`}>{p.stock <= 8 ? 'Sắp hết hàng' : 'Ổn định'}</span></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="size-chip" onClick={() => void handleAdjustStock(p.id, -1)}>-1</button>
                          <button type="button" className="size-chip" onClick={() => void handleAdjustStock(p.id, 5)}>+5</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'messages' && (
          <>
            <div style={{ marginBottom: 24 }}>
              <span className="eyebrow">Hỗ trợ khách hàng</span>
              <h1 className="serif" style={{ fontSize: 34, margin: '4px 0 0', fontWeight: 500 }}>Tin nhắn liên hệ ({inquiries.length})</h1>
            </div>
            {inquiries.length === 0 ? (
              <div className="panel-box" style={{ textAlign: 'center', padding: 48 }}>
                <p className="muted" style={{ margin: 0 }}>Chưa có yêu cầu liên hệ nào từ khách hàng.</p>
              </div>
            ) : (
              <div className="table-card">
                <table className="lux-table">
                  <thead><tr><th>Khách hàng</th><th>Chủ đề &amp; Nội dung</th><th>Thời gian</th><th>Trạng thái</th></tr></thead>
                  <tbody>
                    {inquiries.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <strong>{m.name}</strong>
                          <div className="muted" style={{ fontSize: 12.5 }}>{m.email}</div>
                          {m.phone && <div className="muted" style={{ fontSize: 12.5 }}>{m.phone}</div>}
                        </td>
                        <td>
                          <strong>{m.topic}</strong>
                          <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>{m.message}</div>
                        </td>
                        <td className="num" style={{ fontSize: 12.5 }}>{new Date(m.createdAt).toLocaleString('vi-VN')}</td>
                        <td>
                          <button
                            type="button"
                            className="btn-lux outline sm"
                            onClick={() => void handleInquiryStatus(m.id, m.status === 'Replied' ? 'New' : 'Replied')}
                          >
                            {m.status === 'Replied' ? 'Đã phản hồi' : 'Đánh dấu đã xử lý'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {tab === 'users' && (
          <>
            <div style={{ marginBottom: 24 }}>
              <span className="eyebrow">Bảo mật &amp; Vai trò</span>
              <h1 className="serif" style={{ fontSize: 34, margin: '4px 0 0', fontWeight: 500 }}>Tài khoản &amp; Phân quyền</h1>
              {!isStrictAdmin && (
                <p className="muted" style={{ marginTop: 8 }}>Chỉ tài khoản Admin mới có quyền thay đổi vai trò thành viên.</p>
              )}
            </div>
            <div className="table-card">
              <table className="lux-table">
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
                            className="select-lux"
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
                          <span className="status-pill gold">{u.role}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {editingProd && (
        <div className="drawer-backdrop modal-center" onClick={() => setEditingProd(null)}>
          <form role="dialog" aria-modal="true" className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void saveProduct(e)}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 className="serif" style={{ fontSize: 26, margin: 0 }}>{isCreatingProd ? 'Thêm sản phẩm mới' : 'Chỉnh sửa sản phẩm'}</h3>
              <button type="button" className="icon-action" onClick={() => setEditingProd(null)} aria-label="Đóng"><X size={20} /></button>
            </div>
            <div className="field-lux">
              <label htmlFor="ed-name">Tên sản phẩm *</label>
              <input id="ed-name" required value={editingProd.name} onChange={(e) => setEditingProd({ ...editingProd, name: e.target.value })} />
            </div>
            <div className="form-2">
              <div className="field-lux">
                <label htmlFor="ed-sku">SKU *</label>
                <input id="ed-sku" required value={editingProd.sku} onChange={(e) => setEditingProd({ ...editingProd, sku: e.target.value })} />
              </div>
              <div className="field-lux">
                <label htmlFor="ed-cat">Danh mục</label>
                <select id="ed-cat" value={editingProd.category} onChange={(e) => setEditingProd({ ...editingProd, category: e.target.value as CategorySlug })}>
                  {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                </select>
              </div>
            </div>
            <div className="form-2">
              <div className="field-lux">
                <label htmlFor="ed-price">Giá bán (₫) *</label>
                <input id="ed-price" type="number" required value={editingProd.price} onChange={(e) => setEditingProd({ ...editingProd, price: Number(e.target.value) })} />
              </div>
              <div className="field-lux">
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
              <div className="field-lux">
                <label htmlFor="ed-stock">Tồn kho *</label>
                <input id="ed-stock" type="number" required value={editingProd.stock} onChange={(e) => setEditingProd({ ...editingProd, stock: Number(e.target.value) })} />
              </div>
              <div className="field-lux">
                <label htmlFor="ed-sizes">Kích cỡ (cách nhau dấu phẩy)</label>
                <input id="ed-sizes" value={sizesInput} onChange={(e) => setSizesInput(e.target.value)} placeholder="S, M, L, XL hoặc 29, 30, 31" />
              </div>
            </div>
            <div className="form-2">
              <div className="field-lux">
                <label htmlFor="ed-mat">Chất liệu</label>
                <input id="ed-mat" value={editingProd.material} onChange={(e) => setEditingProd({ ...editingProd, material: e.target.value })} />
              </div>
              <div className="field-lux">
                <label htmlFor="ed-care">Hướng dẫn bảo quản</label>
                <input id="ed-care" value={editingProd.care} onChange={(e) => setEditingProd({ ...editingProd, care: e.target.value })} />
              </div>
            </div>

            <div className="field-lux">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label>Phiên bản màu sắc &amp; Hình ảnh</label>
                <button
                  type="button"
                  className="btn-lux outline sm"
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
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '44px 1fr auto auto', gap: 8, alignItems: 'center', padding: 10, borderRadius: 10, background: 'var(--ivory-soft)' }}>
                    <img src={c.image} alt={c.name} style={{ width: 44, height: 56, objectFit: 'cover', borderRadius: 6 }} />
                    <div style={{ display: 'grid', gap: 6 }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input value={c.name} onChange={(e) => setEditingProd({ ...editingProd, colors: editingProd.colors.map((x, i) => i === idx ? { ...x, name: e.target.value } : x) })} placeholder="Tên màu" style={{ flex: 1 }} />
                        <input type="color" value={c.hex} onChange={(e) => setEditingProd({ ...editingProd, colors: editingProd.colors.map((x, i) => i === idx ? { ...x, hex: e.target.value } : x) })} style={{ width: 44, padding: 2 }} aria-label="Mã màu" />
                      </div>
                      <input value={c.image} onChange={(e) => setEditingProd({ ...editingProd, colors: editingProd.colors.map((x, i) => i === idx ? { ...x, image: e.target.value, gallery: [e.target.value] } : x) })} placeholder="/images/..." />
                    </div>
                    <label className="btn-lux outline sm" style={{ cursor: 'pointer', padding: '0 12px' }}>
                      <Upload size={13} /> {uploading ? '…' : 'Ảnh'}
                      <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => void handleFileUpload(e.target.files?.[0], idx)} />
                    </label>
                    {editingProd.colors.length > 1 && (
                      <button
                        type="button"
                        className="btn-lux outline sm"
                        style={{ padding: '0 10px' }}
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

            <div className="field-lux">
              <label htmlFor="ed-desc">Mô tả</label>
              <textarea id="ed-desc" rows={3} value={editingProd.description} onChange={(e) => setEditingProd({ ...editingProd, description: e.target.value })} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn-lux outline sm" onClick={() => setEditingProd(null)}>Huỷ</button>
              <button type="submit" className="btn-lux sm">Lưu sản phẩm</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
