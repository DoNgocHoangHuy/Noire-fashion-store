import { useEffect, useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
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

const RUNWAY_LOOKS = [
  {
    num: '01',
    label: 'The Smoking',
    image: '/images/hero-smoking.jpg',
    edition: 'AW26 · The Smoking',
    title: 'Phong thái',
    accent: 'vượt thời gian.',
    desc: 'Lưu danh sách thiết kế yêu thích, theo dõi đơn hàng và tận hưởng dịch vụ chỉnh sửa phom dáng miễn phí tại cửa hàng.',
  },
  {
    num: '02',
    label: 'Biella Cashmere',
    image: '/images/prod-knit.jpg',
    edition: 'Biella Cashmere 2-Ply',
    title: 'Tối giản,',
    accent: 'nhưng chuẩn mực.',
    desc: 'Chất liệu len cashmere nguyên bản và đường cắt sắc nét dành cho tủ đồ quý ông hiện đại.',
  },
  {
    num: '03',
    label: 'Sartorial Suit',
    image: '/images/blazer-black.jpg',
    edition: 'Sartorial Tailoring',
    title: 'Bản lĩnh',
    accent: 'trong từng chi tiết.',
    desc: 'Trải nghiệm mua sắm liền mạch, lưu địa chỉ giao nhanh 2H nội thành và biên lai điện tử.',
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
  const [parallax, setParallax] = useState({ x: 0, y: 0, mx: 50, my: 35 })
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

  // Auto-advance runway looks every 6.5s
  useEffect(() => {
    if (currentUser) return
    const id = window.setInterval(() => {
      setLookIdx((i) => (i + 1) % RUNWAY_LOOKS.length)
    }, 6500)
    return () => window.clearInterval(id)
  }, [currentUser])

  function handleRunwayMove(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const rx = (e.clientX - rect.left) / rect.width
    const ry = (e.clientY - rect.top) / rect.height
    setParallax({
      x: (0.5 - rx) * 14,
      y: (0.5 - ry) * 10,
      mx: Math.round(rx * 100),
      my: Math.round(ry * 100),
    })
  }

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
        setResetNotice(`${res.message} Kiểm tra hộp thư (hoặc console server ở môi trường phát triển) để lấy mã 6 ký tự.`)
        setResetCode('')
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
    const look = RUNWAY_LOOKS[lookIdx]
    const pwScore = passwordStrength(password)
    const strengthColor = pwScore <= 1 ? '#b91c1c' : pwScore === 2 ? '#b49a70' : '#166534'

    return (
      <section className="auth-stage">
        {/* Left Half: Edge-to-Edge Obsidian Runway with Vertical Editorial Rail & Interactive Parallax */}
        <div
          className="auth-runway"
          onMouseMove={handleRunwayMove}
          onMouseLeave={() => setParallax({ x: 0, y: 0, mx: 50, my: 35 })}
          style={{ ['--mx' as string]: `${parallax.mx}%`, ['--my' as string]: `${parallax.my}%` }}
        >
          <div className="auth-rail" aria-hidden="true">
            <span className="auth-rail-num">{look.num}</span>
            <span className="auth-rail-stamp">NOIRÉ · MEN&apos;S ATELIER · AW26</span>
            <span className="auth-rail-num" style={{ opacity: 0.45 }}>03</span>
          </div>

          <div className="auth-runway-canvas">
            <img
              key={look.image}
              src={look.image}
              alt={`NOIRÉ ${look.edition}`}
              className="auth-runway-photo"
              style={{ transform: `translate3d(${parallax.x}px, ${parallax.y}px, 0) scale(1.03)` }}
            />
            <div className="auth-runway-scrim" />

            <div className="auth-runway-top">
              <span className="auth-edition-pill">
                <span className="auth-live-dot" />
                {look.edition}
              </span>
            </div>

            <div className="auth-runway-bottom">
              <h1 className="auth-runway-title">
                {look.title}
                <br />
                <em>{look.accent}</em>
              </h1>
              <p className="auth-runway-desc">{look.desc}</p>

              {/* Animated Runway Look Progress Bars */}
              <div className="auth-look-bars" role="tablist" aria-label="Chuyển ảnh chiến dịch">
                {RUNWAY_LOOKS.map((item, idx) => (
                  <button
                    key={item.num}
                    type="button"
                    role="tab"
                    aria-selected={lookIdx === idx}
                    className={`auth-look-bar-btn${lookIdx === idx ? ' active' : ''}`}
                    onClick={() => setLookIdx(idx)}
                  >
                    <div className="auth-look-track">
                      {lookIdx === idx && (
                        <motion.span
                          key={`prog-${lookIdx}`}
                          className="auth-look-fill"
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: 6.5, ease: 'linear' }}
                        />
                      )}
                    </div>
                    <span className="auth-look-label">{item.num} · {item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Half: Bespoke Haute Couture Salon Canvas */}
        <div className="auth-salon">
          <div className="auth-salon-head">
            <span className="eyebrow">Cổng thành viên riêng tư</span>
            <div className="auth-monogram-seal" aria-hidden="true">N</div>
          </div>

          <div className="auth-salon-main">
            {authTab === 'forgot' ? (
              <div>
                <button
                  type="button"
                  className="auth-inline-link"
                  onClick={() => switchMode('login')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 16, textDecoration: 'none' }}
                >
                  <ArrowLeft size={14} /> Quay lại đăng nhập
                </button>
                <h2 className="serif" style={{ fontSize: 32, margin: '0 0 6px', fontWeight: 600 }}>Khôi phục mật khẩu</h2>
                <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                  Nhập email đã đăng ký để nhận mã xác thực và tạo mật khẩu mới.
                </p>
              </div>
            ) : (
              <div>
                <div className="auth-mode-switch" role="tablist" aria-label="Chọn đăng nhập hoặc đăng ký">
                  {([
                    ['login', 'Đăng nhập'],
                    ['register', 'Đăng ký'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={authTab === key}
                      className={`auth-mode-btn${authTab === key ? ' active' : ''}`}
                      onClick={() => switchMode(key)}
                    >
                      {label}
                      {authTab === key && (
                        <motion.span
                          layoutId="salon-mode-bar"
                          className="auth-mode-bar"
                          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        />
                      )}
                    </button>
                  ))}
                </div>
                <p className="muted" style={{ margin: '12px 0 0', fontSize: 14 }}>
                  {authTab === 'login'
                    ? 'Chào mừng trở lại không gian mua sắm chuẩn mực của NOIRÉ.'
                    : 'Mở tài khoản thành viên để lưu số đo và nhận đặc quyền chỉnh phom.'}
                </p>
              </div>
            )}

            <form onSubmit={(e) => void handleAuthSubmit(e)}>
              {authError && (
                <div role="alert" style={{ padding: '11px 14px', borderRadius: 8, background: 'rgba(185,28,28,0.08)', color: '#991b1b', fontSize: 13, marginBottom: 18 }}>
                  {authError}
                </div>
              )}
              {resetNotice && authTab === 'forgot' && (
                <div style={{ padding: '11px 14px', borderRadius: 8, background: 'var(--champagne-soft)', color: 'var(--charcoal)', fontSize: 13, marginBottom: 18 }}>
                  {resetNotice}
                </div>
              )}

              {authTab === 'register' && (
                <div className="form-2" style={{ gap: 20 }}>
                  <div className="auth-uline-field">
                    <label htmlFor="auth-name">Họ và tên *</label>
                    <div className="auth-uline-wrap">
                      <input
                        id="auth-name"
                        className="auth-uline-input"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nguyễn Minh Tuấn"
                      />
                      <span className="auth-uline-bar" />
                    </div>
                  </div>
                  <div className="auth-uline-field">
                    <label htmlFor="auth-phone">Số điện thoại *</label>
                    <div className="auth-uline-wrap">
                      <input
                        id="auth-phone"
                        className="auth-uline-input"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0909123456"
                      />
                      <span className="auth-uline-bar" />
                    </div>
                  </div>
                </div>
              )}

              <div className="auth-uline-field">
                <label htmlFor="auth-email">Địa chỉ email *</label>
                <div className="auth-uline-wrap">
                  <input
                    id="auth-email"
                    className="auth-uline-input"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tenban@email.com"
                  />
                  <span className="auth-uline-bar" />
                </div>
              </div>

              {authTab !== 'forgot' && (
                <div className="auth-uline-field">
                  <div className="auth-label-row">
                    <label htmlFor="auth-password">Mật khẩu *</label>
                    {authTab === 'login' && (
                      <button type="button" className="auth-inline-link" onClick={() => switchMode('forgot')}>
                        Quên mật khẩu?
                      </button>
                    )}
                  </div>
                  <div className="auth-uline-wrap">
                    <input
                      id="auth-password"
                      className="auth-uline-input"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={authTab === 'login' ? 'Nhập mật khẩu của bạn' : 'Tối thiểu 6 ký tự'}
                    />
                    <span className="auth-uline-bar" />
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
                  <div className="auth-uline-field">
                    <label htmlFor="auth-reset-code">Mã xác thực (6 ký tự) *</label>
                    <div className="auth-uline-wrap">
                      <input
                        id="auth-reset-code"
                        className="auth-uline-input"
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value.toUpperCase())}
                        placeholder="VD: A1B2C3"
                        style={{ letterSpacing: '0.16em', fontWeight: 600 }}
                      />
                      <span className="auth-uline-bar" />
                    </div>
                  </div>
                  <div className="auth-uline-field">
                    <label htmlFor="auth-new-pass">Mật khẩu mới *</label>
                    <div className="auth-uline-wrap">
                      <input
                        id="auth-new-pass"
                        className="auth-uline-input"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Tối thiểu 6 ký tự"
                      />
                      <span className="auth-uline-bar" />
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

              <button type="submit" className="btn-atelier-sweep" disabled={busy} style={{ marginTop: 14 }}>
                <span>
                  {busy
                    ? 'Đang xử lý…'
                    : authTab === 'login'
                      ? 'Đăng nhập vào Atelier'
                      : authTab === 'register'
                        ? 'Tạo thẻ thành viên NOIRÉ'
                        : resetStep === 'request'
                          ? 'Gửi mã xác thực'
                          : 'Cập nhật mật khẩu mới'}
                </span>
                <span className="btn-atelier-arrow" aria-hidden="true">
                  <ArrowRight size={15} />
                </span>
              </button>
            </form>
          </div>

          <div className="auth-salon-foot">
            <Link to="/track-order" className="auth-track-link">
              <PackageSearch size={17} color="#785f36" />
              <span>Tra cứu đơn khách vãng lai</span>
              <ArrowRight size={14} />
            </Link>
            <div style={{ display: 'flex', gap: 14, fontSize: 12.5, color: 'var(--stone)' }}>
              <Link to="/policy/privacy">Bảo mật</Link>
              <Link to="/policy/returns">Đổi trả 30 ngày</Link>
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
