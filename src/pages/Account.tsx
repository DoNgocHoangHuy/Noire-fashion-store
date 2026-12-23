import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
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

const EDITORIAL_LOOKS = [
  {
    image: '/images/hero-smoking.jpg',
    edition: 'AW26 · The Smoking',
    title: 'Phong thái',
    accent: 'vượt thời gian.',
    desc: 'Lưu danh sách thiết kế yêu thích, theo dõi đơn hàng và tận hưởng dịch vụ chỉnh sửa phom dáng miễn phí tại cửa hàng.',
  },
  {
    image: '/images/prod-knit.jpg',
    edition: 'Biella Cashmere 2-Ply',
    title: 'Tối giản,',
    accent: 'nhưng chuẩn mực.',
    desc: 'Chất liệu len cashmere nguyên bản và đường cắt sắc nét cho tủ đồ quý ông hiện đại.',
  },
  {
    image: '/images/blazer-black.jpg',
    edition: 'Sartorial Tailoring',
    title: 'Bản lĩnh',
    accent: 'trong từng chi tiết.',
    desc: 'Trải nghiệm mua sắm liền mạch, lưu sẵn địa chỉ giao nhanh 2H nội thành và biên lai điện tử.',
  },
] as const

function passwordStrength(pw: string): number {
  if (!pw) return 0
  let score = 0
  if (pw.length >= 6) score++
  if (pw.length >= 10) score++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++
  if (/[0-9]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++
  return Math.min(4, score)
}

export function Account() {
  const { currentUser, myOrders, login, register, forgotPassword, resetPassword, logout, updateProfile } = useStore()
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'forgot'>('login')
  const [lookIdx, setLookIdx] = useState(0)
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
    const look = EDITORIAL_LOOKS[lookIdx]
    const pwScore = passwordStrength(password)
    const strengthColor = pwScore <= 1 ? '#b91c1c' : pwScore === 2 ? '#b49a70' : '#166534'

    return (
      <section className="auth-stage">
        <div className="auth-frame">
          {/* Left: Sharp, Magazine-Framed Editorial Portrait */}
          <div className="auth-portrait">
            <img key={look.image} src={look.image} alt={`NOIRÉ ${look.edition}`} className="auth-portrait-img" />

            <div className="auth-portrait-top">
              <span className="auth-edition-pill">{look.edition}</span>
              <div className="auth-thumb-strip" role="tablist" aria-label="Chọn ảnh bộ sưu tập">
                {EDITORIAL_LOOKS.map((item, idx) => (
                  <button
                    key={item.image}
                    type="button"
                    role="tab"
                    aria-selected={lookIdx === idx}
                    aria-label={`Xem ảnh ${item.edition}`}
                    className={`auth-thumb-btn${lookIdx === idx ? ' active' : ''}`}
                    onClick={() => setLookIdx(idx)}
                  >
                    <img src={item.image} alt="" />
                  </button>
                ))}
              </div>
            </div>

            <div className="auth-portrait-bottom">
              <h1 className="auth-portrait-title">
                {look.title}{' '}
                <br />
                <em>{look.accent}</em>
              </h1>
              <p className="auth-portrait-desc">{look.desc}</p>
              <div className="auth-pillars">
                <div>
                  <strong>64 Mẫu</strong>
                  <span>Quần áo nam</span>
                </div>
                <div>
                  <strong>30 Ngày</strong>
                  <span>Chỉnh phom miễn phí</span>
                </div>
                <div>
                  <strong>2 Giờ</strong>
                  <span>Giao nhanh nội thành</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Crisp Architectural White Form Canvas */}
          <div className="auth-form-col">
            <div className="auth-form-inner">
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
                    Nhập email đã đăng ký để tạo mã xác thực và đặt lại mật khẩu mới.
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <span className="eyebrow">Thành viên NOIRÉ</span>
                    <h2 className="serif" style={{ fontSize: 32, margin: '6px 0 4px', fontWeight: 600, letterSpacing: '-0.02em' }}>
                      {authTab === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
                    </h2>
                    <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
                      {authTab === 'login'
                        ? 'Chào mừng bạn quay trở lại không gian mua sắm NOIRÉ.'
                        : 'Chỉ mất chưa đầy 1 phút để nhận đặc quyền thành viên.'}
                    </p>
                  </div>

                  <div className="auth-tabs" role="tablist" aria-label="Chọn đăng nhập hoặc đăng ký">
                    {([
                      ['login', 'Đăng nhập'],
                      ['register', 'Đăng ký tài khoản'],
                    ] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={authTab === key}
                        className={`auth-tab-btn${authTab === key ? ' active' : ''}`}
                        onClick={() => switchMode(key)}
                      >
                        {label}
                        {authTab === key && (
                          <motion.span
                            layoutId="auth-underline"
                            className="auth-tab-line"
                            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          />
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}

              <form onSubmit={(e) => void handleAuthSubmit(e)} style={{ display: 'grid', gap: 2 }}>
                {authError && (
                  <div role="alert" style={{ padding: '11px 14px', borderRadius: 10, background: 'rgba(185,28,28,0.08)', color: '#991b1b', fontSize: 13, marginBottom: 14 }}>
                    {authError}
                  </div>
                )}
                {resetNotice && authTab === 'forgot' && (
                  <div style={{ padding: '11px 14px', borderRadius: 10, background: 'var(--champagne-soft)', color: 'var(--charcoal)', fontSize: 13, marginBottom: 14 }}>
                    {resetNotice}
                  </div>
                )}

                {authTab === 'register' && (
                  <div className="form-2" style={{ gap: 12 }}>
                    <div className="field-lux">
                      <label htmlFor="auth-name">Họ và tên *</label>
                      <input
                        id="auth-name"
                        className="auth-input"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nguyễn Minh Tuấn"
                      />
                    </div>
                    <div className="field-lux">
                      <label htmlFor="auth-phone">Số điện thoại *</label>
                      <input
                        id="auth-phone"
                        className="auth-input"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0909123456"
                      />
                    </div>
                  </div>
                )}

                <div className="field-lux">
                  <label htmlFor="auth-email">Địa chỉ email *</label>
                  <input
                    id="auth-email"
                    className="auth-input"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tenban@email.com"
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
                        className="auth-input"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={authTab === 'login' ? 'Nhập mật khẩu' : 'Tối thiểu 6 ký tự'}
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
                    {authTab === 'register' && password.length > 0 && (
                      <div className="auth-strength-bar" aria-label="Độ mạnh mật khẩu">
                        {[1, 2, 3, 4].map((lvl) => (
                          <span
                            key={lvl}
                            className="auth-strength-seg"
                            style={{ background: pwScore >= lvl ? strengthColor : undefined }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {authTab === 'forgot' && resetStep === 'confirm' && (
                  <>
                    <div className="field-lux">
                      <label htmlFor="auth-reset-code">Mã xác thực (6 ký tự) *</label>
                      <input
                        id="auth-reset-code"
                        className="auth-input"
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value.toUpperCase())}
                        placeholder="VD: A1B2C3"
                        style={{ letterSpacing: '0.14em', fontWeight: 600 }}
                      />
                    </div>
                    <div className="field-lux">
                      <label htmlFor="auth-new-pass">Mật khẩu mới *</label>
                      <div className="auth-pw-wrap">
                        <input
                          id="auth-new-pass"
                          className="auth-input"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Tối thiểu 6 ký tự"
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
                          ? 'Tạo tài khoản NOIRÉ'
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
                    <strong style={{ display: 'block', lineHeight: 1.3 }}>Tra cứu đơn khách vãng lai</strong>
                    <span className="muted" style={{ fontSize: 12 }}>Xem tiến độ bằng mã đơn &amp; SĐT không cần tài khoản</span>
                  </div>
                </div>
                <ArrowRight size={16} color="#57544f" />
              </Link>
            </div>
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
