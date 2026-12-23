import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Eye, EyeOff, LogOut, Package, PackageSearch, Shield, User } from 'lucide-react'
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
  const [showPassword, setShowPassword] = useState(false)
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

  function switchMode(next: 'login' | 'register' | 'forgot') {
    setAuthTab(next)
    setAuthError('')
    setResetStep('request')
    setResetNotice('')
    setShowPassword(false)
  }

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
        switchMode('login')
        setResetCode('')
        setNewPassword('')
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
      <section className="auth-shell">
        {/* Left: Luxury Editorial Campaign Panel */}
        <div className="auth-visual">
          <img
            src={authTab === 'register' ? '/images/coat-camel.jpg' : '/images/hero-smoking.jpg'}
            alt="NOIRÉ Men's Atelier"
          />
          <div className="auth-visual-inner">
            <span className="eyebrow" style={{ color: 'var(--champagne)' }}>NOIRÉ · Men&apos;s Atelier</span>
            <h1 className="auth-visual-title">
              Phong thái <em>vượt thời gian.</em>
            </h1>
            <p style={{ margin: 0, fontSize: 14, color: 'rgba(245,242,236,0.82)', lineHeight: 1.7 }}>
              Đăng nhập để quản lý lịch sử đơn hàng, lưu danh sách thiết kế yêu thích và hưởng đặc quyền chỉnh sửa phom dáng miễn phí.
            </p>
            <ul className="auth-perks">
              <li><span className="auth-perks-dot" /> Lưu danh sách yêu thích đồng bộ mọi thiết bị</li>
              <li><span className="auth-perks-dot" /> Theo dõi tiến độ giao hàng &amp; biên lai điện tử</li>
              <li><span className="auth-perks-dot" /> Miễn phí chỉnh sửa phom dáng trong 30 ngày</li>
            </ul>
          </div>
        </div>

        {/* Right: Clean Architectural Form Canvas */}
        <div className="auth-panel">
          <div className="auth-card">
            {authTab === 'forgot' ? (
              <div>
                <button
                  type="button"
                  className="auth-inline-link"
                  onClick={() => switchMode('login')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 14, textDecoration: 'none' }}
                >
                  <ArrowLeft size={14} /> Quay lại đăng nhập
                </button>
                <h2 className="serif" style={{ fontSize: 30, margin: '0 0 6px', fontWeight: 600 }}>Khôi phục mật khẩu</h2>
                <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
                  Nhập email tài khoản để nhận mã xác thực đặt lại mật khẩu mới.
                </p>
              </div>
            ) : (
              <>
                <div>
                  <h2 className="serif" style={{ fontSize: 32, margin: '0 0 6px', fontWeight: 600 }}>
                    {authTab === 'login' ? 'Chào mừng trở lại' : 'Tạo tài khoản mới'}
                  </h2>
                  <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
                    {authTab === 'login'
                      ? 'Nhập thông tin tài khoản NOIRÉ của bạn để tiếp tục.'
                      : 'Trở thành thành viên NOIRÉ chỉ trong chưa đầy một phút.'}
                  </p>
                </div>

                <div className="auth-segment" role="tablist" aria-label="Chọn đăng nhập hoặc đăng ký">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authTab === 'login'}
                    className={`auth-segment-btn${authTab === 'login' ? ' active' : ''}`}
                    onClick={() => switchMode('login')}
                  >
                    Đăng nhập
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authTab === 'register'}
                    className={`auth-segment-btn${authTab === 'register' ? ' active' : ''}`}
                    onClick={() => switchMode('register')}
                  >
                    Đăng ký
                  </button>
                </div>
              </>
            )}

            <form onSubmit={(e) => void handleAuthSubmit(e)} style={{ display: 'grid', gap: 2 }}>
              {authError && (
                <div role="alert" style={{ padding: '11px 14px', borderRadius: 8, background: 'rgba(185,28,28,0.09)', color: '#991b1b', fontSize: 13, marginBottom: 14 }}>
                  {authError}
                </div>
              )}
              {resetNotice && authTab === 'forgot' && (
                <div style={{ padding: '11px 14px', borderRadius: 8, background: 'var(--champagne-soft)', color: 'var(--charcoal)', fontSize: 13, marginBottom: 14 }}>
                  {resetNotice}
                </div>
              )}

              {authTab === 'register' && (
                <>
                  <div className="field-lux">
                    <label htmlFor="auth-name">Họ và tên *</label>
                    <input
                      id="auth-name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nguyễn Minh Tuấn"
                      style={{ height: 48, background: '#fff' }}
                    />
                  </div>
                  <div className="field-lux">
                    <label htmlFor="auth-phone">Số điện thoại *</label>
                    <input
                      id="auth-phone"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0909123456"
                      style={{ height: 48, background: '#fff' }}
                    />
                  </div>
                </>
              )}

              <div className="field-lux">
                <label htmlFor="auth-email">Địa chỉ email *</label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tenban@email.com"
                  style={{ height: 48, background: '#fff' }}
                />
              </div>

              {authTab !== 'forgot' && (
                <div className="field-lux">
                  <div className="auth-label-row">
                    <label htmlFor="auth-password">Mật khẩu *</label>
                    {authTab === 'login' && (
                      <button type="button" className="auth-inline-link" onClick={() => switchMode('forgot')}>
                        Quên mật khẩu?
                      </button>
                    )}
                  </div>
                  <div className="auth-pw-wrap">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={authTab === 'login' ? 'Nhập mật khẩu' : 'Tối thiểu 6 ký tự'}
                      style={{ height: 48, background: '#fff' }}
                    />
                    <button
                      type="button"
                      className="auth-pw-toggle"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>
              )}

              {authTab === 'forgot' && resetStep === 'confirm' && (
                <>
                  <div className="field-lux">
                    <label htmlFor="auth-reset-code">Mã xác thực (6 ký tự) *</label>
                    <input
                      id="auth-reset-code"
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.toUpperCase())}
                      placeholder="VD: A1B2C3"
                      style={{ height: 48, background: '#fff', letterSpacing: '0.12em', fontWeight: 600 }}
                    />
                  </div>
                  <div className="field-lux">
                    <label htmlFor="auth-new-pass">Mật khẩu mới *</label>
                    <div className="auth-pw-wrap">
                      <input
                        id="auth-new-pass"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Tối thiểu 6 ký tự"
                        style={{ height: 48, background: '#fff' }}
                      />
                      <button
                        type="button"
                        className="auth-pw-toggle"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      >
                        {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </div>
                </>
              )}

              <button type="submit" className="btn-lux full" disabled={busy} style={{ marginTop: 8 }}>
                <span>
                  {busy
                    ? 'Đang xử lý…'
                    : authTab === 'login'
                      ? 'Đăng nhập'
                      : authTab === 'register'
                        ? 'Tạo tài khoản'
                        : resetStep === 'request'
                          ? 'Gửi mã xác thực'
                          : 'Cập nhật mật khẩu'}
                </span>
                {!busy && <ArrowRight size={15} />}
              </button>
            </form>

            <div className="auth-divider">hoặc</div>

            <Link to="/track-order" className="auth-guest-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <PackageSearch size={19} color="#785f36" />
                <div>
                  <strong style={{ display: 'block', lineHeight: 1.3 }}>Tra cứu đơn hàng khách vãng lai</strong>
                  <span className="muted" style={{ fontSize: 12 }}>Kiểm tra đơn bằng mã đơn và SĐT không cần đăng nhập</span>
                </div>
              </div>
              <ArrowRight size={16} color="#57544f" />
            </Link>
          </div>
        </div>
      </section>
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
