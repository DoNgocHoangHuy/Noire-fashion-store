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
  const { currentUser, myOrders, login, register, forgotPassword, resetPassword, logout, updateProfile } = useStore()
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'forgot'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request')
  const [resetCode, setResetCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [resetNotice, setResetNotice] = useState('')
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
      } else if (resetStep === 'request') {
        const res = await forgotPassword(email)
        setResetNotice(res.message)
        if (res.demoResetCode) setResetCode(res.demoResetCode)
        setResetStep('confirm')
      } else {
        await resetPassword(email, resetCode, newPassword)
        setAuthTab('login')
        setResetStep('request')
        setResetCode('')
        setNewPassword('')
        setResetNotice('')
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Thao tác thất bại.')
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
        <div className="container" style={{ maxWidth: 500 }}>
          <div className="sub-hero" style={{ textAlign: 'center', borderBottom: 0, paddingBottom: 16 }}>
            <span className="eyebrow">Thành viên NOIRÉ</span>
            <h1>Tài khoản của bạn</h1>
          </div>

          <div className="panel-box">
            <div style={{ display: 'flex', gap: 20, borderBottom: '1px solid var(--line)', marginBottom: 24 }}>
              {([
                ['login', 'Đăng nhập'],
                ['register', 'Đăng ký'],
                ['forgot', 'Quên mật khẩu'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => { setAuthTab(key); setAuthError(''); setResetStep('request'); setResetNotice('') }}
                  style={{
                    border: 0,
                    background: 'transparent',
                    padding: '10px 0',
                    cursor: 'pointer',
                    fontSize: 12.5,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    fontWeight: authTab === key ? 600 : 400,
                    color: authTab === key ? 'var(--charcoal)' : 'var(--stone)',
                    borderBottom: authTab === key ? '2px solid var(--champagne-dark)' : '2px solid transparent',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <form onSubmit={(e) => void handleAuthSubmit(e)}>
              {authError && (
                <div role="alert" style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(185,28,28,0.08)', color: '#991b1b', fontSize: 13, marginBottom: 16 }}>
                  {authError}
                </div>
              )}
              {resetNotice && authTab === 'forgot' && (
                <div style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--champagne-soft)', color: 'var(--charcoal)', fontSize: 13, marginBottom: 16 }}>
                  {resetNotice}
                </div>
              )}

              {authTab === 'register' && (
                <>
                  <div className="field-lux">
                    <label htmlFor="auth-name">Họ và tên *</label>
                    <input id="auth-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Nguyễn Minh Tuấn" />
                  </div>
                  <div className="field-lux">
                    <label htmlFor="auth-phone">Số điện thoại *</label>
                    <input id="auth-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0909123456" />
                  </div>
                </>
              )}

              <div className="field-lux">
                <label htmlFor="auth-email">Email *</label>
                <input id="auth-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ban@email.com" />
              </div>

              {authTab !== 'forgot' && (
                <div className="field-lux">
                  <label htmlFor="auth-password">Mật khẩu *</label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu (tối thiểu 6 ký tự)"
                  />
                </div>
              )}

              {authTab === 'forgot' && resetStep === 'confirm' && (
                <>
                  <div className="field-lux">
                    <label htmlFor="auth-reset-code">Mã khôi phục (6 ký tự) *</label>
                    <input id="auth-reset-code" required value={resetCode} onChange={(e) => setResetCode(e.target.value.toUpperCase())} placeholder="VD: A1B2C3" />
                  </div>
                  <div className="field-lux">
                    <label htmlFor="auth-new-pass">Mật khẩu mới *</label>
                    <input id="auth-new-pass" type="password" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Tối thiểu 6 ký tự" />
                  </div>
                </>
              )}

              <button type="submit" className="btn-lux full" disabled={busy}>
                {busy
                  ? 'Đang xử lý…'
                  : authTab === 'login'
                    ? 'Đăng nhập'
                    : authTab === 'register'
                      ? 'Tạo tài khoản'
                      : resetStep === 'request'
                        ? 'Tạo mã khôi phục'
                        : 'Đặt lại mật khẩu'}
              </button>

              <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--line)', textAlign: 'center', fontSize: 13 }}>
                <span className="muted">Đặt hàng không cần tài khoản? </span>
                <Link to="/track-order" style={{ color: 'var(--champagne-dark)', fontWeight: 600, textDecoration: 'underline' }}>
                  Tra cứu đơn khách vãng lai
                </Link>
              </div>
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
            <span className="eyebrow">{currentUser.tier}</span>
            <h1>Xin chào, {currentUser.fullName}</h1>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            {(currentUser.role === 'Admin' || currentUser.role === 'Staff') && (
              <Link to="/admin" className="btn-lux champagne sm">
                <Shield size={14} /> Mở trang Quản trị
              </Link>
            )}
            <button type="button" className="btn-lux outline sm" onClick={logout}>
              <LogOut size={14} /> Đăng xuất
            </button>
          </div>
        </div>

        <div className="two-col">
          <div className="panel-box">
            <h3 className="serif" style={{ fontSize: 24, margin: '0 0 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
              <Package size={20} color="#785f36" /> Lịch sử đơn hàng ({myOrders.length})
            </h3>
            {myOrders.length === 0 ? (
              <p className="muted">Bạn chưa có đơn hàng nào. Hãy khám phá bộ sưu tập NOIRÉ ngay!</p>
            ) : (
              <div style={{ display: 'grid', gap: 14 }}>
                {myOrders.map((ord) => (
                  <div key={ord.id} style={{ borderRadius: 10, border: '1px solid var(--line)', padding: 18, background: 'var(--ivory-soft)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
                      <div>
                        <strong>{ord.code}</strong>
                        <span className="muted" style={{ fontSize: 12.5, marginLeft: 10 }}>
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
                          <span>{it.name} (Cỡ {it.size} · {it.color}) × {it.quantity}</span>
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
            <h3 className="serif" style={{ fontSize: 24, margin: '0 0 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
              <User size={20} color="#785f36" /> Hồ sơ cá nhân
            </h3>
            <div className="field-lux">
              <label htmlFor="prof-name">Họ và tên</label>
              <input id="prof-name" value={profileForm.fullName} onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })} />
            </div>
            <div className="field-lux">
              <label htmlFor="prof-email">Email</label>
              <input id="prof-email" value={currentUser.email} disabled />
            </div>
            <div className="field-lux">
              <label htmlFor="prof-phone">Số điện thoại</label>
              <input id="prof-phone" value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} />
            </div>
            <div className="field-lux">
              <label htmlFor="prof-addr">Địa chỉ giao hàng mặc định</label>
              <input id="prof-addr" value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} />
            </div>
            <div className="field-lux">
              <label htmlFor="prof-city">Thành phố</label>
              <input id="prof-city" value={profileForm.city} onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })} />
            </div>
            <button type="submit" className="btn-lux full">Lưu thay đổi</button>
          </form>
        </div>
      </div>
    </div>
  )
}
