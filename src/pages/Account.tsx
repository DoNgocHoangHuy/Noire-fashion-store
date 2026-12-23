import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { LogOut, Package, Shield, User } from 'lucide-react'
import { formatVnd } from '../api'
import { useStore } from '../context/StoreContext'

const ORDER_STATUS_LABEL = {
  Pending: 'Chờ xác nhận',
  Processing: 'Đang chuẩn bị',
  Shipping: 'Đang giao',
  Delivered: 'Hoàn thành',
  Cancelled: 'Đã huỷ',
} as const

export function Account() {
  const { currentUser, myOrders, login, register, forgotPassword, logout, updateProfile } = useStore()
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'forgot'>('login')
  const [email, setEmail] = useState('admin@noire-atelier.vn')
  const [password, setPassword] = useState('Admin@2026')
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [authError, setAuthError] = useState('')
  const [busy, setBusy] = useState(false)

  const [profileForm, setProfileForm] = useState({
    fullName: currentUser?.fullName ?? '',
    phone: currentUser?.phone ?? '',
    address: currentUser?.address ?? '',
    city: currentUser?.city ?? 'TP. Hồ Chí Minh',
  })

  useEffect(() => {
    if (currentUser) {
      setProfileForm({
        fullName: currentUser.fullName,
        phone: currentUser.phone,
        address: currentUser.address,
        city: currentUser.city,
      })
    }
  }, [currentUser])

  async function handleAuthSubmit(e: FormEvent) {
    e.preventDefault()
    setAuthError('')
    setBusy(true)
    try {
      if (authTab === 'login') {
        await login(email, password)
      } else if (authTab === 'register') {
        await register({ fullName, email, phone, password })
      } else {
        await forgotPassword(email)
        setAuthTab('login')
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Thao tác thất bại.')
    } finally {
      setBusy(false)
    }
  }

  async function quickDemoLogin(demoEmail: string, demoPass: string) {
    setAuthError('')
    setBusy(true)
    try {
      await login(demoEmail, demoPass)
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Đăng nhập thất bại.')
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault()
    await updateProfile(profileForm)
  }

  if (!currentUser) {
    return (
      <div className="page-offset" style={{ paddingBottom: 88 }}>
        <div className="container" style={{ maxWidth: 520 }}>
          <div className="sub-hero" style={{ textAlign: 'center', borderBottom: 0, paddingBottom: 16 }}>
            <span className="eyebrow">Atelier Membership · JWT Auth</span>
            <h1>Tài khoản thành viên</h1>
          </div>

          <div className="panel-box">
            <div style={{ display: 'flex', gap: 18, borderBottom: '1px solid var(--line)', marginBottom: 24 }}>
              {([
                ['login', 'Đăng nhập'],
                ['register', 'Đăng ký'],
                ['forgot', 'Quên mật khẩu'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => { setAuthTab(key); setAuthError('') }}
                  style={{
                    border: 0,
                    background: 'transparent',
                    padding: '10px 0',
                    cursor: 'pointer',
                    fontSize: 12,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    fontWeight: authTab === key ? 600 : 400,
                    borderBottom: authTab === key ? '2px solid var(--champagne)' : '2px solid transparent',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <form onSubmit={(e) => void handleAuthSubmit(e)}>
              {authError && (
                <div style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(185,28,28,0.08)', color: '#991b1b', fontSize: 13, marginBottom: 16 }}>
                  {authError}
                </div>
              )}

              {authTab === 'register' && (
                <>
                  <div className="field-lux">
                    <label>Họ và tên *</label>
                    <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Nguyễn Minh Tuấn" />
                  </div>
                  <div className="field-lux">
                    <label>Số điện thoại *</label>
                    <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0909 123 456" />
                  </div>
                </>
              )}

              <div className="field-lux">
                <label>Email *</label>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>

              {authTab !== 'forgot' && (
                <div className="field-lux">
                  <label>Mật khẩu *</label>
                  <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
              )}

              <button type="submit" className="btn-lux full" disabled={busy}>
                {busy ? 'Đang xác thực…' : authTab === 'login' ? 'Đăng nhập' : authTab === 'register' ? 'Tạo tài khoản' : 'Gửi hướng dẫn khôi phục'}
              </button>

              {authTab === 'login' && (
                <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--line)', display: 'grid', gap: 10 }}>
                  <div className="eyebrow" style={{ color: 'var(--stone)' }}>Tài khoản có sẵn trong SQLite DB</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <button type="button" className="btn-lux outline sm" disabled={busy} onClick={() => void quickDemoLogin('admin@noire-atelier.vn', 'Admin@2026')}>
                      Admin (Toàn quyền)
                    </button>
                    <button type="button" className="btn-lux outline sm" disabled={busy} onClick={() => void quickDemoLogin('nam.nguyen@gmail.com', 'Noire@2026')}>
                      Khách hàng VIP
                    </button>
                  </div>
                </div>
              )}
            </form>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="page-offset" style={{ paddingBottom: 88 }}>
      <div className="container">
        <div className="sub-hero" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <span className="eyebrow">{currentUser.tier} · {currentUser.role}</span>
            <h1>Xin chào, {currentUser.fullName}</h1>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            {(currentUser.role === 'Admin' || currentUser.role === 'Staff') && (
              <Link to="/admin" className="btn-lux champagne sm">
                <Shield size={14} /> Mở trang Admin
              </Link>
            )}
            <button type="button" className="btn-lux outline sm" onClick={logout}>
              <LogOut size={14} /> Đăng xuất
            </button>
          </div>
        </div>

        <div className="two-col">
          <div className="panel-box">
            <h3 className="serif" style={{ fontSize: 26, margin: '0 0 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
              <Package size={20} color="#B49A70" /> Lịch sử đơn hàng ({myOrders.length})
            </h3>
            {myOrders.length === 0 ? (
              <p className="muted">Bạn chưa có đơn hàng nào. Hãy khám phá bộ sưu tập NOIRÉ ngay!</p>
            ) : (
              <div style={{ display: 'grid', gap: 14 }}>
                {myOrders.map((ord) => (
                  <div key={ord.id} style={{ borderRadius: 12, border: '1px solid var(--line)', padding: 18, background: 'var(--ivory-soft)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
                      <div>
                        <strong>{ord.code}</strong>
                        <span className="muted" style={{ fontSize: 12, marginLeft: 10 }}>
                          {new Date(ord.createdAt).toLocaleDateString('vi-VN')}
                        </span>
                      </div>
                      <span className={`status-pill${ord.status === 'Delivered' ? ' green' : ord.status === 'Cancelled' ? ' red' : ' gold'}`}>
                        {ORDER_STATUS_LABEL[ord.status]}
                      </span>
                    </div>
                    <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
                      {ord.items.map((it, i) => (
                        <div key={i} style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>{it.name} ({it.size} · {it.color}) × {it.quantity}</span>
                          <span className="num">{formatVnd(it.price * it.quantity)}</span>
                        </div>
                      ))}
                    </div>
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                      <span>Tổng thanh toán</span>
                      <span className="num">{formatVnd(ord.total)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form className="panel-box" onSubmit={(e) => void handleSaveProfile(e)}>
            <h3 className="serif" style={{ fontSize: 26, margin: '0 0 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
              <User size={20} color="#B49A70" /> Hồ sơ cá nhân
            </h3>
            <div className="field-lux">
              <label>Họ và tên</label>
              <input value={profileForm.fullName} onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })} />
            </div>
            <div className="field-lux">
              <label>Email</label>
              <input value={currentUser.email} disabled />
            </div>
            <div className="field-lux">
              <label>Số điện thoại</label>
              <input value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} />
            </div>
            <div className="field-lux">
              <label>Địa chỉ giao hàng mặc định</label>
              <input value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} />
            </div>
            <div className="field-lux">
              <label>Thành phố</label>
              <input value={profileForm.city} onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })} />
            </div>
            <button type="submit" className="btn-lux full">Lưu thay đổi</button>
          </form>
        </div>
      </div>
    </div>
  )
}
