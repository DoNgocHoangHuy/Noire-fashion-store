import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Boxes, FolderTree, LayoutDashboard, Package, Plus, ShoppingCart, Tag, Trash2, Upload, UserCog, Users, X,
} from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { apiRequest, formatVnd, uploadProductImage } from '../api'
import { useStore } from '../context/StoreContext'
import type {
  AdminDashboardStats, CategorySlug, DiscountCode, Order, OrderStatus, Product, UserProfile, UserRole,
} from '../types'

type AdminTab = 'dashboard' | 'products' | 'categories' | 'orders' | 'customers' | 'discounts' | 'inventory' | 'users'

const ADMIN_TABS: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'categories', label: 'Categories', icon: FolderTree },
  { id: 'orders', label: 'Orders', icon: ShoppingCart },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'discounts', label: 'Discounts', icon: Tag },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'users', label: 'Users', icon: UserCog },
]

export function Admin() {
  const { currentUser, products, categories, reloadCatalog, notify, login } = useStore()
  const [tab, setTab] = useState<AdminTab>('dashboard')
  const [stats, setStats] = useState<AdminDashboardStats | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [customers, setCustomers] = useState<UserProfile[]>([])
  const [discounts, setDiscounts] = useState<DiscountCode[]>([])
  const [users, setUsers] = useState<UserProfile[]>([])
  const [editingProd, setEditingProd] = useState<Product | null>(null)
  const [isCreatingProd, setIsCreatingProd] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [newDiscount, setNewDiscount] = useState({ code: '', type: 'percent' as 'percent' | 'fixed', value: '15', minOrder: '3000000', description: '' })

  const isAdmin = currentUser && (currentUser.role === 'Admin' || currentUser.role === 'Staff')

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return
    try {
      const [s, o, c, d, u] = await Promise.all([
        apiRequest<AdminDashboardStats>('/api/admin/dashboard'),
        apiRequest<Order[]>('/api/admin/orders'),
        apiRequest<UserProfile[]>('/api/admin/customers'),
        apiRequest<DiscountCode[]>('/api/admin/discounts'),
        apiRequest<UserProfile[]>('/api/admin/users'),
      ])
      setStats(s)
      setOrders(o)
      setCustomers(c)
      setDiscounts(d)
      setUsers(u)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể tải dữ liệu Admin.', 'error')
    }
  }, [isAdmin, notify])

  useEffect(() => {
    void loadAdminData()
  }, [loadAdminData])

  if (!isAdmin) {
    return (
      <div className="page-offset" style={{ paddingBottom: 88 }}>
        <div className="container" style={{ maxWidth: 520 }}>
          <div className="panel-box" style={{ textAlign: 'center', padding: '52px 32px' }}>
            <span className="eyebrow">JWT Role-Protected Area</span>
            <h1 className="serif" style={{ fontSize: 36, margin: '8px 0 12px' }}>Cổng quản trị NOIRÉ</h1>
            <p className="muted" style={{ marginBottom: 24 }}>
              Khu vực này được bảo vệ bởi JWT &amp; phân quyền <strong>Admin / Staff</strong> phía Backend.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-lux"
                onClick={() => void login('admin@noire-atelier.vn', 'Admin@2026')}
              >
                Đăng nhập nhanh Admin
              </button>
              <Link to="/account" className="btn-lux outline">Trang tài khoản</Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  function openNewProduct() {
    setIsCreatingProd(true)
    setEditingProd({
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
      sizes: ['S', 'M', 'L', 'XL'],
      material: '100% Virgin Wool Ý',
      origin: 'Chế tác thủ công NOIRÉ Atelier',
      care: 'Giặt khô chuyên nghiệp.',
      description: 'Thiết kế tinh giản mới thuộc bộ sưu tập NOIRÉ Men’s Atelier.',
      stock: 15,
      isNew: true,
      soldCount: 0,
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
      notify('Đã tải ảnh lên server thật (/uploads)!', 'gold')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Tải ảnh thất bại.', 'error')
    } finally {
      setUploading(false)
    }
  }

  async function saveProduct(e: FormEvent) {
    e.preventDefault()
    if (!editingProd) return
    try {
      if (isCreatingProd) {
        await apiRequest('/api/admin/products', { method: 'POST', body: JSON.stringify(editingProd) })
      } else {
        await apiRequest(`/api/admin/products/${editingProd.id}`, { method: 'PUT', body: JSON.stringify(editingProd) })
      }
      setEditingProd(null)
      notify('Đã lưu sản phẩm vào SQLite database.', 'gold')
      await Promise.all([reloadCatalog(), loadAdminData()])
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi lưu sản phẩm.', 'error')
    }
  }

  async function handleDeleteProduct(id: string) {
    await apiRequest(`/api/admin/products/${id}`, { method: 'DELETE' })
    notify('Đã xoá sản phẩm khỏi database.')
    await Promise.all([reloadCatalog(), loadAdminData()])
  }

  async function handleAdjustStock(id: string, delta: number) {
    await apiRequest(`/api/admin/products/${id}/stock`, { method: 'PATCH', body: JSON.stringify({ delta }) })
    await Promise.all([reloadCatalog(), loadAdminData()])
  }

  async function handleOrderStatus(id: string, status: OrderStatus) {
    await apiRequest(`/api/admin/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })
    notify('Đã cập nhật trạng thái đơn hàng.', 'gold')
    await loadAdminData()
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

  async function handleDeleteDiscount(id: string) {
    await apiRequest(`/api/admin/discounts/${id}`, { method: 'DELETE' })
    await loadAdminData()
  }

  async function handleRoleChange(userId: string, role: UserRole) {
    await apiRequest(`/api/admin/users/${userId}/role`, { method: 'PATCH', body: JSON.stringify({ role }) })
    notify('Đã cập nhật phân quyền người dùng.', 'gold')
    await loadAdminData()
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar" aria-label="Menu quản trị">
        <div style={{ padding: '0 14px 18px', borderBottom: '1px solid rgba(255,255,255,0.1)', marginBottom: 10 }}>
          <div className="eyebrow" style={{ color: 'var(--champagne)' }}>SQLite Live Backend</div>
          <div className="serif" style={{ fontSize: 24, marginTop: 4 }}>Quản trị Atelier</div>
        </div>
        {ADMIN_TABS.map((t) => {
          const IconComp = t.icon
          return (
            <button key={t.id} type="button" className={`admin-nav-btn${tab === t.id ? ' active' : ''}`} onClick={() => setTab(t.id)}>
              <IconComp size={16} />
              <span>{t.label}</span>
            </button>
          )
        })}
      </aside>

      <section className="admin-main">
        {tab === 'dashboard' && stats && (
          <>
            <div style={{ marginBottom: 24 }}>
              <span className="eyebrow">Atelier Overview · Real-time SQL Metrics</span>
              <h1 className="serif" style={{ fontSize: 38, margin: '4px 0 0', fontWeight: 500 }}>
                Bảng điều khiển doanh thu &amp; đơn hàng
              </h1>
            </div>

            <div className="admin-kpi-grid">
              <div className="admin-kpi"><span>Doanh thu đơn hiện hành</span><strong className="num">{formatVnd(stats.totalRevenue)}</strong></div>
              <div className="admin-kpi"><span>Tổng đơn hàng</span><strong className="num">{stats.orderCount}</strong></div>
              <div className="admin-kpi"><span>Tổng sản phẩm đã bán</span><strong className="num">{stats.totalUnitsSold}</strong></div>
              <div className="admin-kpi"><span>Cảnh báo tồn kho thấp</span><strong className="num" style={{ color: stats.lowStockCount > 0 ? '#991b1b' : 'inherit' }}>{stats.lowStockCount}</strong></div>
            </div>

            <div className="panel-box">
              <div style={{ marginBottom: 16 }}>
                <span className="eyebrow">Revenue Trend</span>
                <h3 className="serif" style={{ fontSize: 24, margin: '4px 0 0' }}>Doanh thu 6 tháng gần nhất</h3>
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
                <span className="eyebrow">Catalog Management</span>
                <h1 className="serif" style={{ fontSize: 36, margin: '4px 0 0', fontWeight: 500 }}>Quản lý sản phẩm ({products.length})</h1>
              </div>
              <button type="button" className="btn-lux sm" onClick={openNewProduct}>
                <Plus size={14} /> Thêm sản phẩm
              </button>
            </div>
            <div className="table-card">
              <table className="lux-table">
                <thead>
                  <tr><th>Sản phẩm</th><th>SKU</th><th>Màu sắc</th><th>Giá bán</th><th>Tồn kho</th><th>Thao tác</th></tr>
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
                      <td>
                        <div style={{ display: 'flex', gap: 5 }}>
                          {p.colors.map((c) => <span key={c.name} className="color-dot" title={c.name} style={{ width: 14, height: 14, background: c.hex }} />)}
                        </div>
                      </td>
                      <td className="num"><strong>{formatVnd(p.price)}</strong></td>
                      <td className="num">{p.stock}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button type="button" className="btn-lux outline sm" onClick={() => { setIsCreatingProd(false); setEditingProd(p) }}>Sửa</button>
                          <button type="button" className="btn-lux outline sm" onClick={() => void handleDeleteProduct(p.id)} aria-label="Xoá"><Trash2 size={13} /></button>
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
              <span className="eyebrow">Taxonomy</span>
              <h1 className="serif" style={{ fontSize: 36, margin: '4px 0 0', fontWeight: 500 }}>Danh mục sản phẩm</h1>
            </div>
            <div className="table-card">
              <table className="lux-table">
                <thead><tr><th>Danh mục</th><th>Slug</th><th>Mô tả định vị</th><th>Số lượng SP</th></tr></thead>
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
              <span className="eyebrow">Order Operations</span>
              <h1 className="serif" style={{ fontSize: 36, margin: '4px 0 0', fontWeight: 500 }}>Quản lý đơn hàng ({orders.length})</h1>
            </div>
            <div className="table-card">
              <table className="lux-table">
                <thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Thanh toán</th><th>Tổng tiền</th><th>Trạng thái</th></tr></thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td><strong>{o.code}</strong><div className="muted" style={{ fontSize: 11 }}>{o.transactionId ?? ''}</div></td>
                      <td><strong>{o.customerName}</strong><div className="muted" style={{ fontSize: 12 }}>{o.customerPhone} · {o.city}</div></td>
                      <td>
                        <span className={`status-pill${o.paymentStatus === 'Paid' ? ' green' : ' gold'}`}>
                          {o.paymentStatus === 'Paid' ? 'Đã TT' : o.paymentMethod === 'BankTransfer' ? 'Chờ QR' : 'COD'}
                        </span>
                      </td>
                      <td className="num"><strong>{formatVnd(o.total)}</strong></td>
                      <td>
                        <select className="select-lux" value={o.status} onChange={(e) => void handleOrderStatus(o.id, e.target.value as OrderStatus)}>
                          <option value="Pending">Chờ xác nhận</option>
                          <option value="Processing">Đang chuẩn bị</option>
                          <option value="Shipping">Đang giao</option>
                          <option value="Delivered">Hoàn thành</option>
                          <option value="Cancelled">Đã huỷ</option>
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
              <span className="eyebrow">Clienteling</span>
              <h1 className="serif" style={{ fontSize: 36, margin: '4px 0 0', fontWeight: 500 }}>Danh sách khách hàng</h1>
            </div>
            <div className="table-card">
              <table className="lux-table">
                <thead><tr><th>Khách hàng</th><th>Liên hệ</th><th>Thành phố</th><th>Hạng thẻ</th><th>Chi tiêu tích luỹ</th></tr></thead>
                <tbody>
                  {customers.map((u) => (
                    <tr key={u.id}>
                      <td><strong>{u.fullName}</strong></td>
                      <td>{u.email}<div className="muted" style={{ fontSize: 12 }}>{u.phone}</div></td>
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
              <span className="eyebrow">Promotions</span>
              <h1 className="serif" style={{ fontSize: 36, margin: '4px 0 0', fontWeight: 500 }}>Mã giảm giá</h1>
            </div>
            <form className="panel-box" style={{ marginBottom: 22 }} onSubmit={(e) => void handleCreateDiscount(e)}>
              <div className="form-2">
                <div className="field-lux">
                  <label>Mã Code *</label>
                  <input required placeholder="VD: WINTER15" value={newDiscount.code} onChange={(e) => setNewDiscount({ ...newDiscount, code: e.target.value })} />
                </div>
                <div className="field-lux">
                  <label>Loại ưu đãi</label>
                  <select value={newDiscount.type} onChange={(e) => setNewDiscount({ ...newDiscount, type: e.target.value as 'percent' | 'fixed' })}>
                    <option value="percent">Phần trăm (%)</option>
                    <option value="fixed">Số tiền cố định (₫)</option>
                  </select>
                </div>
                <div className="field-lux">
                  <label>Giá trị giảm</label>
                  <input type="number" required value={newDiscount.value} onChange={(e) => setNewDiscount({ ...newDiscount, value: e.target.value })} />
                </div>
                <div className="field-lux">
                  <label>Đơn tối thiểu (₫)</label>
                  <input type="number" required value={newDiscount.minOrder} onChange={(e) => setNewDiscount({ ...newDiscount, minOrder: e.target.value })} />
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
                      <td><button type="button" className="btn-lux outline sm" onClick={() => void handleDeleteDiscount(d.id)}><Trash2 size={13} /></button></td>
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
              <span className="eyebrow">Atelier Stock</span>
              <h1 className="serif" style={{ fontSize: 36, margin: '4px 0 0', fontWeight: 500 }}>Quản lý tồn kho</h1>
            </div>
            <div className="table-card">
              <table className="lux-table">
                <thead><tr><th>SKU</th><th>Sản phẩm</th><th>Đã bán</th><th>Tồn hiện tại</th><th>Tình trạng</th><th>Điều chỉnh nhanh</th></tr></thead>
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

        {tab === 'users' && (
          <>
            <div style={{ marginBottom: 24 }}>
              <span className="eyebrow">Access Control</span>
              <h1 className="serif" style={{ fontSize: 36, margin: '4px 0 0', fontWeight: 500 }}>Tài khoản &amp; Phân quyền</h1>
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
                        <select className="select-lux" value={u.role} onChange={(e) => void handleRoleChange(u.id, e.target.value as UserRole)}>
                          <option value="Admin">Admin</option>
                          <option value="Staff">Staff</option>
                          <option value="Customer">Customer</option>
                        </select>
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
          <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void saveProduct(e)}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 className="serif" style={{ fontSize: 28, margin: 0 }}>{isCreatingProd ? 'Thêm sản phẩm mới' : 'Chỉnh sửa sản phẩm'}</h3>
              <button type="button" className="icon-action" onClick={() => setEditingProd(null)}><X size={20} /></button>
            </div>
            <div className="field-lux">
              <label>Tên sản phẩm *</label>
              <input required value={editingProd.name} onChange={(e) => setEditingProd({ ...editingProd, name: e.target.value })} />
            </div>
            <div className="form-2">
              <div className="field-lux">
                <label>SKU *</label>
                <input required value={editingProd.sku} onChange={(e) => setEditingProd({ ...editingProd, sku: e.target.value })} />
              </div>
              <div className="field-lux">
                <label>Danh mục</label>
                <select value={editingProd.category} onChange={(e) => setEditingProd({ ...editingProd, category: e.target.value as CategorySlug })}>
                  {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                </select>
              </div>
            </div>
            <div className="form-2">
              <div className="field-lux">
                <label>Giá bán (₫)</label>
                <input type="number" required value={editingProd.price} onChange={(e) => setEditingProd({ ...editingProd, price: Number(e.target.value) })} />
              </div>
              <div className="field-lux">
                <label>Tồn kho</label>
                <input type="number" required value={editingProd.stock} onChange={(e) => setEditingProd({ ...editingProd, stock: Number(e.target.value) })} />
              </div>
            </div>

            <div className="field-lux">
              <label>Phiên bản màu &amp; Upload ảnh thật (Multer)</label>
              <div style={{ display: 'grid', gap: 10 }}>
                {editingProd.colors.map((c, idx) => (
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '44px 1fr auto', gap: 10, alignItems: 'center', padding: 10, borderRadius: 10, background: 'var(--ivory-soft)' }}>
                    <img src={c.image} alt={c.name} style={{ width: 44, height: 56, objectFit: 'cover', borderRadius: 6 }} />
                    <div style={{ display: 'grid', gap: 6 }}>
                      <input value={c.name} onChange={(e) => setEditingProd({ ...editingProd, colors: editingProd.colors.map((x, i) => i === idx ? { ...x, name: e.target.value } : x) })} placeholder="Tên màu" />
                      <input value={c.image} onChange={(e) => setEditingProd({ ...editingProd, colors: editingProd.colors.map((x, i) => i === idx ? { ...x, image: e.target.value, gallery: [e.target.value] } : x) })} placeholder="/images/..." />
                    </div>
                    <label className="btn-lux outline sm" style={{ cursor: 'pointer' }}>
                      <Upload size={13} /> {uploading ? '…' : 'Ảnh'}
                      <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => void handleFileUpload(e.target.files?.[0], idx)} />
                    </label>
                  </div>
                ))}
              </div>
            </div>

            <div className="field-lux">
              <label>Mô tả</label>
              <textarea rows={3} value={editingProd.description} onChange={(e) => setEditingProd({ ...editingProd, description: e.target.value })} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn-lux outline sm" onClick={() => setEditingProd(null)}>Huỷ</button>
              <button type="submit" className="btn-lux sm">Lưu vào Database</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
