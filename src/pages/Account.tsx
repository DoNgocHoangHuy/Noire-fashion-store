import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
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

const EDITORIAL_SLIDES = [
  {
    image: '/images/hero-smoking.jpg',
    edition: 'Chiến dịch Thu – Đông 2026',
    title: 'Phong thái',
    accent: 'vượt thời gian.',
    caption: 'Đường cắt tinh giản, chất liệu len Biella và dịch vụ chăm sóc phom dáng trọn vẹn dành riêng cho thành viên.',
  },
  {
    image: '/images/coat-camel.jpg',
    edition: 'Milano Cashmere Atelier',
    title: 'Chuẩn mực',
    accent: 'trong từng lớp vải.',
    caption: 'Lưu danh sách thiết kế yêu thích, nhận thông báo sớm các đợt phát hành giới hạn và ưu đãi riêng.',
  },
  {
    image: '/images/blazer-black.jpg',
    edition: 'May đo đương đại',
    title: 'Tối giản,',
    accent: 'nhưng đầy bản lĩnh.',
    caption: 'Quản lý địa chỉ giao nhận, theo dõi tiến độ đơn hàng và biên lai điện tử tại một nơi duy nhất.',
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
  const [slideIdx, setSlideIdx] = useState(0)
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

  // Gentle editorial lookbook crossfade on the auth stage
  useEffect(() => {
    if (currentUser) return
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % EDITORIAL_SLIDES.length)
    }, 6500)
    return () => window.clearInterval(id)
  }, [currentUser])

  function switchMode(next: 'login' | 'register' | 'forgot') {
    setAuthTab(next)
    setAuthError('')
    setResetStep('request')
    setResetNotice('')
    setShowPassword(false)
    if (next === 'register') setSlideIdx(1)
    else if (next === 'login') setSlideIdx(0)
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
    const slide = EDITORIAL_SLIDES[slideIdx]
    const pwScore = passwordStrength(password)
    const strengthColor = pwScore <= 1 ? '#b91c1c' : pwScore === 2 ? '#b49a70' : '#166534'
    const passHolder =
      (authTab === 'register' && fullName.trim()) ||
      (email.includes('@') ? email.split('@')[0].replace(/[._-]+/g, ' ') : '') ||
      'THÀNH VIÊN NOIRÉ'

    return (
      <section className="auth-stage">
        {/* Cinematic Full-Bleed Crossfading Campaign Backdrop */}
        <div className="auth-backdrop-layer" aria-hidden="true">
          <AnimatePresence mode="sync">
            <motion.img
              key={slide.image}
              src={slide.image}
              alt=""
              className="auth-backdrop-img"
              initial={{ opacity: 0, scale: 1.07 }}
              animate={{ opacity: 1, scale: 1.01 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
            />
          </AnimatePresence>
          <div className="auth-backdrop-scrim" />
          <div className="auth-watermark">NOIRÉ</div>
        </div>

        {/* Left Column: Editorial Headline + Live Frosted Metallic Membership Pass */}
        <div className="auth-showcase">
          <div className="auth-showcase-top">
            <span className="auth-edition-tag">{slide.edition}</span>
            <div className="auth-slide-dots" role="tablist" aria-label="Chuyển ảnh chiến dịch">
              {EDITORIAL_SLIDES.map((s, i) => (
                <button
                  key={s.image}
                  type="button"
                  role="tab"
                  aria-selected={slideIdx === i}
                  aria-label={`Ảnh chiến dịch ${i + 1}`}
                  className={`auth-slide-dot${slideIdx === i ? ' active' : ''}`}
                  onClick={() => setSlideIdx(i)}
                />
              ))}
            </div>
          </div>

          <div className="auth-showcase-body">
            <AnimatePresence mode="wait">
              <motion.div
                key={slideIdx}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.45 }}
                style={{ display: 'grid', gap: 14 }}
              >
                <h1 className="auth-hero-heading">
                  {slide.title}
                  <br />
                  <em>{slide.accent}</em>
                </h1>
                <p style={{ margin: 0, fontSize: 14.5, color: 'rgba(245,242,236,0.82)', lineHeight: 1.7 }}>
                  {slide.caption}
                </p>
              </motion.div>
            </AnimatePresence>

            {/* Live Reactive Frosted Atelier Membership Pass */}
            <motion.div
              className="auth-pass-card"
              whileHover={{ y: -3 }}
              transition={{ duration: 0.25 }}
            >
              <div className="auth-pass-head">
                <span>NOIRÉ PRIVATE PASS</span>
                <span className="auth-pass-chip" aria-hidden="true" />
              </div>
              <div>
                <div style={{ fontSize: 11, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'rgba(245,242,236,0.55)', marginBottom: 4 }}>
                  Chủ thẻ thành viên
                </div>
                <div className="auth-pass-name">{passHolder}</div>
              </div>
              <div className="auth-pass-foot">
                <span>Chỉnh phom miễn phí 30 ngày</span>
                <span style={{ color: 'var(--champagne)', fontWeight: 600 }}>ATELIER 2026</span>
              </div>
            </motion.div>
          </div>
        </div>

        {/* Right Column: Elevated Sculpted Ivory Monolith Card */}
        <div className="auth-form-col">
          <motion.div
            className="auth-monolith"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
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
                <h2 className="serif" style={{ fontSize: 28, margin: '0 0 6px', fontWeight: 600 }}>Khôi phục mật khẩu</h2>
                <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
                  Nhập email đã đăng ký để tạo mã xác thực và đặt lại mật khẩu mới.
                </p>
              </div>
            ) : (
              <>
                <div>
                  <span className="eyebrow">Cổng thành viên NOIRÉ</span>
                  <h2 className="serif" style={{ fontSize: 30, margin: '6px 0 4px', fontWeight: 600 }}>
                    {authTab === 'login' ? 'Đăng nhập tài khoản' : 'Trở thành thành viên'}
                  </h2>
                  <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
                    {authTab === 'login'
                      ? 'Tiếp tục hành trình mua sắm và quản lý đơn hàng của bạn.'
                      : 'Tạo thẻ thành viên NOIRÉ để lưu số đo và nhận ưu đãi sớm.'}
                  </p>
                </div>

                <div className="auth-segment" role="tablist" aria-label="Chọn đăng nhập hoặc đăng ký">
                  {([
                    ['login', 'Đăng nhập'],
                    ['register', 'Đăng ký'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={authTab === key}
                      className={`auth-segment-btn${authTab === key ? ' active' : ''}`}
                      onClick={() => switchMode(key)}
                    >
                      {authTab === key && (
                        <motion.span
                          layoutId="auth-tab-pill"
                          className="auth-segment-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        />
                      )}
                      {label}
                    </button>
                  ))}
                </div>
              </>
            )}

            <AnimatePresence mode="wait">
              <motion.form
                key={`${authTab}-${resetStep}`}
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.22 }}
                onSubmit={(e) => void handleAuthSubmit(e)}
                style={{ display: 'grid', gap: 2 }}
              >
                {authError && (
                  <div role="alert" style={{ padding: '11px 14px', borderRadius: 10, background: 'rgba(185,28,28,0.09)', color: '#991b1b', fontSize: 13, marginBottom: 14 }}>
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

                <button type="submit" className="btn-lux full" disabled={busy} style={{ marginTop: 6 }}>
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
              </motion.form>
            </AnimatePresence>

            <div className="auth-divider">hoặc</div>

            <Link to="/track-order" className="auth-guest-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <PackageSearch size={19} color="#785f36" />
                <div>
                  <strong style={{ display: 'block', lineHeight: 1.3 }}>Tra cứu đơn khách vãng lai</strong>
                  <span className="muted" style={{ fontSize: 12 }}>Xem trạng thái bằng mã đơn &amp; SĐT không cần đăng nhập</span>
                </div>
              </div>
              <ArrowRight size={16} color="#57544f" />
            </Link>
          </motion.div>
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
