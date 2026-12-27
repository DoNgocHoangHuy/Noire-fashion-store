import { useEffect, useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Camera, ChevronDown, Eye, EyeOff, LogOut, Package, PackageSearch, QrCode, RotateCcw, Shield, Trash2, User, XCircle } from 'lucide-react'
import { apiRequest, formatVnd, uploadReturnImage } from '../api'
import { OrderTimeline } from '../components/OrderTimeline'
import { useStore } from '../context/StoreContext'
import { VN_PROVINCES } from '../data/vnProvinces'
import type { ReturnRequest } from '../types'

const ORDER_STATUS_LABEL = {
  Pending: 'Chờ xác nhận',
  Processing: 'Đang chuẩn bị',
  Shipping: 'Đang giao',
  Delivered: 'Hoàn thành',
  Cancelled: 'Đã huỷ',
} as const

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  Paid: 'Đã thanh toán',
  Unpaid: 'Chờ thanh toán QR',
  COD: 'Thanh toán khi nhận hàng (COD)',
  Refunded: 'Đã hoàn tiền',
  Cancelled: 'Đã huỷ thanh toán',
}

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
    desc: 'Trải nghiệm mua sắm liền mạch, lưu địa chỉ giao nhận và theo dõi tiến độ từng đơn hàng.',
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

function isValidVnPhone(phone: string): boolean {
  const digits = phone.replace(/[\s.-]/g, '')
  return /^(0|\+84)([35789]\d{8}|2\d{8,9})$/.test(digits)
}

function getSafeRedirect(raw: string | null): string | null {
  if (!raw) return null
  if (raw.startsWith('/') && !raw.startsWith('//') && raw !== '/account') return raw
  return null
}

export function Account() {
  const {
    currentUser, myOrders, login, register, forgotPassword, resetPassword,
    logout, updateProfile, cancelPendingOrder, notify,
  } = useStore()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const redirectTarget = getSafeRedirect(params.get('redirect'))

  const [authTab, setAuthTab] = useState<'login' | 'register' | 'forgot'>('login')
  const [lookIdx, setLookIdx] = useState(0)
  const [parallax, setParallax] = useState({ x: 0, y: 0, mx: 50, my: 35 })
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request')
  const [resetCode, setResetCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [resetNotice, setResetNotice] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)
  const [authError, setAuthError] = useState('')
  const [invalidField, setInvalidField] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [profileForm, setProfileForm] = useState({
    fullName: currentUser?.fullName ?? '',
    phone: currentUser?.phone ?? '',
    address: currentUser?.address ?? '',
    city: currentUser?.city ?? 'Quảng Ngãi',
  })
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null)
  const [expandedTimelineId, setExpandedTimelineId] = useState<string | null>(null)
  const [myReturns, setMyReturns] = useState<ReturnRequest[]>([])
  const [returnOrderId, setReturnOrderId] = useState<string | null>(null)
  const [returnType, setReturnType] = useState<'exchange' | 'refund'>('exchange')
  const [returnReason, setReturnReason] = useState('')
  const [returnPhotos, setReturnPhotos] = useState<string[]>([])
  const [uploadingReturnPhoto, setUploadingReturnPhoto] = useState(false)
  const [submittingReturn, setSubmittingReturn] = useState(false)

  useEffect(() => {
    if (!currentUser) {
      setMyReturns([])
      return
    }
    apiRequest<ReturnRequest[]>('/api/returns/mine')
      .then(setMyReturns)
      .catch(() => setMyReturns([]))
  }, [currentUser])

  useEffect(() => {
    if (currentUser) {
      setProfileForm({
        fullName: currentUser.fullName,
        phone: currentUser.phone,
        address: currentUser.address,
        city: currentUser.city || 'Quảng Ngãi',
      })
    }
  }, [currentUser])

  useEffect(() => {
    if (resendCooldown <= 0) return
    const id = window.setInterval(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => window.clearInterval(id)
  }, [resendCooldown])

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
    setInvalidField(null)
    setPassword('')
    setConfirmPassword('')
    setNewPassword('')
    setConfirmNewPassword('')
    setResetStep('request')
    setResetNotice('')
    setShowPassword(false)
  }

  async function handleResendCode() {
    if (resendCooldown > 0 || !email.trim()) return
    setAuthError('')
    setBusy(true)
    try {
      const res = await forgotPassword(email)
      setResetNotice(`${res.message} Vui lòng kiểm tra hộp thư (kể cả mục Thư rác) để lấy mã 6 ký tự.`)
      setResendCooldown(60)
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Không thể gửi lại mã lúc này.')
    } finally {
      setBusy(false)
    }
  }

  async function handleAuthSubmit(e: FormEvent) {
    e.preventDefault()
    setAuthError('')
    setInvalidField(null)

    if (authTab === 'register') {
      if (!isValidVnPhone(phone)) {
        setInvalidField('phone')
        setAuthError('Số điện thoại không đúng định dạng Việt Nam (ví dụ: 0909123456 hoặc 02553828686).')
        return
      }
      if (password !== confirmPassword) {
        setInvalidField('confirmPassword')
        setAuthError('Mật khẩu xác nhận không khớp.')
        return
      }
    }

    if (authTab === 'forgot' && resetStep === 'confirm') {
      if (newPassword !== confirmNewPassword) {
        setInvalidField('confirmNewPassword')
        setAuthError('Mật khẩu mới xác nhận không khớp.')
        return
      }
    }

    setBusy(true)
    try {
      if (authTab === 'login') {
        await login(email, password)
        if (redirectTarget) navigate(redirectTarget, { replace: true })
      } else if (authTab === 'register') {
        await register({ fullName, email, phone, password })
        if (redirectTarget) navigate(redirectTarget, { replace: true })
      } else if (resetStep === 'request') {
        const res = await forgotPassword(email)
        setResetNotice(`${res.message} Vui lòng kiểm tra hộp thư (kể cả mục Thư rác) để lấy mã 6 ký tự.`)
        setResetCode('')
        setResetStep('confirm')
        setResendCooldown(60)
      } else {
        await resetPassword(email, resetCode, newPassword)
        switchMode('login')
        setResetCode('')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Thao tác thất bại.'
      setAuthError(msg)
      if (msg.toLowerCase().includes('điện thoại')) setInvalidField('phone')
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault()
    setProfileError('')
    if (profileForm.phone.trim() && !isValidVnPhone(profileForm.phone)) {
      const msg = 'Số điện thoại không đúng định dạng Việt Nam (di động 10 số hoặc số bàn).'
      setProfileError(msg)
      notify(msg, 'error')
      return
    }
    setSavingProfile(true)
    try {
      await updateProfile(profileForm)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể lưu thay đổi hồ sơ.'
      setProfileError(msg)
      notify(msg, 'error')
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleCancelOwnOrder(orderId: string, code: string) {
    if (!window.confirm(`Bạn có chắc muốn huỷ đơn hàng ${code}? Sản phẩm sẽ được hoàn lại tồn kho.`)) return
    setCancellingOrderId(orderId)
    try {
      await cancelPendingOrder(orderId)
      notify(`Đã huỷ đơn hàng ${code}.`, 'gold')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể huỷ đơn hàng.', 'error')
    } finally {
      setCancellingOrderId(null)
    }
  }

  async function handleUploadReturnPhotos(files: FileList | null) {
    if (!files || files.length === 0) return
    const left = Math.max(0, 4 - returnPhotos.length)
    if (left === 0) {
      notify('Tối đa 4 ảnh minh hoạ cho mỗi yêu cầu đổi trả.', 'error')
      return
    }
    setUploadingReturnPhoto(true)
    try {
      const added: string[] = []
      for (const f of Array.from(files).slice(0, left)) {
        const url = await uploadReturnImage(f)
        added.push(url)
      }
      setReturnPhotos((prev) => [...prev, ...added].slice(0, 4))
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể tải ảnh.', 'error')
    } finally {
      setUploadingReturnPhoto(false)
    }
  }

  async function handleSubmitReturn(e: FormEvent, orderId: string) {
    e.preventDefault()
    if (returnReason.trim().length < 10) {
      notify('Vui lòng mô tả lý do đổi trả rõ ràng (tối thiểu 10 ký tự).', 'error')
      return
    }
    setSubmittingReturn(true)
    try {
      const created = await apiRequest<ReturnRequest>(`/api/orders/${encodeURIComponent(orderId)}/return-request`, {
        method: 'POST',
        body: JSON.stringify({
          type: returnType,
          reason: returnReason.trim(),
          photos: returnPhotos,
        }),
      })
      setMyReturns((prev) => [created, ...prev])
      setReturnOrderId(null)
      setReturnReason('')
      setReturnPhotos([])
      notify('Đã gửi yêu cầu đổi/trả hàng tới NOIRÉ Atelier.', 'gold')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể gửi yêu cầu đổi trả.', 'error')
    } finally {
      setSubmittingReturn(false)
    }
  }

  if (!currentUser) {
    const look = RUNWAY_LOOKS[lookIdx]
    const pwScore = passwordStrength(password)
    const strengthColor = pwScore <= 1 ? '#b91c1c' : pwScore === 2 ? '#b49a70' : '#166534'

    return (
      <section className="auth-stage">
        {/* Left Half: Obsidian Runway Showcase */}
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

        {/* Right Half: Member Salon Canvas */}
        <div className="auth-salon">
          <div className="auth-salon-head">
            <span className="eyebrow">Cổng thành viên riêng tư</span>
            <div className="auth-monogram-seal" aria-hidden="true">N</div>
          </div>

          <div className="auth-salon-main">
            {redirectTarget && (
              <div style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--champagne-soft)', color: 'var(--charcoal)', fontSize: 13 }}>
                Vui lòng đăng nhập hoặc tạo tài khoản — bạn sẽ được đưa trở lại trang trước ngay sau khi hoàn tất.
              </div>
            )}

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
                    : 'Mở tài khoản thành viên để lưu số đo và theo dõi đơn hàng dễ dàng.'}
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
                        className={`auth-uline-input${invalidField === 'phone' ? ' is-invalid' : ''}`}
                        type="tel"
                        inputMode="tel"
                        required
                        value={phone}
                        onChange={(e) => { setPhone(e.target.value); if (invalidField === 'phone') setInvalidField(null) }}
                        placeholder="0909123456"
                      />
                      <span className="auth-uline-bar" />
                    </div>
                  </div>
                </div>
              )}

              <div className="auth-uline-field">
                <div className="auth-label-row">
                  <label htmlFor="auth-email">Địa chỉ email *</label>
                  {authTab === 'forgot' && resetStep === 'confirm' && (
                    <button
                      type="button"
                      className="auth-inline-link"
                      onClick={() => { setResetStep('request'); setResetNotice(''); setAuthError('') }}
                    >
                      Đổi email
                    </button>
                  )}
                </div>
                <div className="auth-uline-wrap">
                  <input
                    id="auth-email"
                    className="auth-uline-input"
                    type="email"
                    required
                    readOnly={authTab === 'forgot' && resetStep === 'confirm'}
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tenban@email.com"
                    style={authTab === 'forgot' && resetStep === 'confirm' ? { opacity: 0.72 } : undefined}
                  />
                  <span className="auth-uline-bar" />
                </div>
              </div>

              {authTab !== 'forgot' && (
                <>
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

                  {authTab === 'register' && (
                    <div className="auth-uline-field">
                      <label htmlFor="auth-confirm-password">Xác nhận mật khẩu *</label>
                      <div className="auth-uline-wrap">
                        <input
                          id="auth-confirm-password"
                          className={`auth-uline-input${invalidField === 'confirmPassword' ? ' is-invalid' : ''}`}
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => { setConfirmPassword(e.target.value); if (invalidField === 'confirmPassword') setInvalidField(null) }}
                          placeholder="Nhập lại mật khẩu"
                        />
                        <span className="auth-uline-bar" />
                      </div>
                    </div>
                  )}
                </>
              )}

              {authTab === 'forgot' && resetStep === 'confirm' && (
                <>
                  <div className="auth-uline-field">
                    <div className="auth-label-row">
                      <label htmlFor="auth-reset-code">Mã xác thực (6 ký tự) *</label>
                      <button
                        type="button"
                        className="auth-inline-link"
                        disabled={resendCooldown > 0 || busy}
                        onClick={() => void handleResendCode()}
                        style={resendCooldown > 0 ? { opacity: 0.55, cursor: 'default', textDecoration: 'none' } : undefined}
                      >
                        {resendCooldown > 0 ? `Gửi lại sau ${resendCooldown}s` : 'Gửi lại mã'}
                      </button>
                    </div>
                    <div className="auth-uline-wrap">
                      <input
                        id="auth-reset-code"
                        className="auth-uline-input"
                        required
                        maxLength={6}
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
                        autoComplete="new-password"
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
                  <div className="auth-uline-field">
                    <label htmlFor="auth-confirm-new-pass">Xác nhận mật khẩu mới *</label>
                    <div className="auth-uline-wrap">
                      <input
                        id="auth-confirm-new-pass"
                        className={`auth-uline-input${invalidField === 'confirmNewPassword' ? ' is-invalid' : ''}`}
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={confirmNewPassword}
                        onChange={(e) => { setConfirmNewPassword(e.target.value); if (invalidField === 'confirmNewPassword') setInvalidField(null) }}
                        placeholder="Nhập lại mật khẩu mới"
                      />
                      <span className="auth-uline-bar" />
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

  const cityInList = (VN_PROVINCES as readonly string[]).includes(profileForm.city)

  return (
    <div className="page-offset" style={{ paddingBottom: 88 }}>
      <div className="container">
        <div className="sub-hero" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <span className="eyebrow">{currentUser.tier}</span>
            <h1>Xin chào, {currentUser.fullName}</h1>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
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
                {myOrders.map((ord) => {
                  const canResumeQr =
                    ord.paymentMethod === 'BankTransfer' &&
                    ord.paymentStatus === 'Unpaid' &&
                    ord.status === 'Pending' &&
                    (!ord.vietQr || new Date(ord.vietQr.expiresAt).getTime() > Date.now())
                  return (
                    <div key={ord.id} style={{ borderRadius: 10, border: '1px solid var(--line)', padding: 18, background: 'var(--ivory-soft)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                        <div>
                          <strong className="num">{ord.code}</strong>
                          <span className="muted" style={{ fontSize: 12.5, marginLeft: 10 }}>
                            {new Date(ord.createdAt).toLocaleDateString('vi-VN')}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <span className={`status-pill${ord.paymentStatus === 'Paid' ? ' green' : ord.paymentStatus === 'Cancelled' || ord.paymentStatus === 'Refunded' ? ' red' : ' gold'}`}>
                            {PAYMENT_STATUS_LABEL[ord.paymentStatus] ?? ord.paymentStatus}
                          </span>
                          <span className={`status-pill${ord.status === 'Delivered' ? ' green' : ord.status === 'Cancelled' ? ' red' : ' gold'}`}>
                            {ORDER_STATUS_LABEL[ord.status]}
                          </span>
                        </div>
                      </div>
                      <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
                        {ord.items.map((it, i) => (
                          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                            <span>{it.name} (Cỡ {it.size} · {it.color}) × {it.quantity}</span>
                            <span className="num" style={{ flexShrink: 0 }}>{formatVnd(it.price * it.quantity)}</span>
                          </div>
                        ))}
                      </div>
                      <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--line)', display: 'grid', gap: 4, fontSize: 13 }}>
                        {ord.discountAmount > 0 && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--champagne-dark)' }}>
                            <span>Ưu đãi {ord.promoCode ? `(${ord.promoCode})` : ''}</span>
                            <span className="num">-{formatVnd(ord.discountAmount)}</span>
                          </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--stone)' }}>
                          <span>Vận chuyển</span>
                          <span className="num">{ord.shippingFee === 0 ? 'Miễn phí' : formatVnd(ord.shippingFee)}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, fontSize: 14.5, paddingTop: 4 }}>
                          <span>Tổng thanh toán</span>
                          <span className="num">{formatVnd(ord.total)}</span>
                        </div>
                      </div>

                      {(ord.trackingCode || (ord.events && ord.events.length > 0)) && (
                        <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                          <button
                            type="button"
                            onClick={() => setExpandedTimelineId(expandedTimelineId === ord.id ? null : ord.id)}
                            style={{
                              border: 0,
                              background: 'transparent',
                              padding: 0,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              fontSize: 12.5,
                              fontWeight: 500,
                              color: 'var(--champagne-dark)',
                            }}
                          >
                            <ChevronDown
                              size={14}
                              style={{ transform: expandedTimelineId === ord.id ? 'rotate(180deg)' : 'none', transition: 'transform 160ms' }}
                            />
                            {expandedTimelineId === ord.id
                              ? 'Ẩn lịch sử trạng thái'
                              : ord.trackingCode
                                ? `Theo dõi vận đơn (${ord.trackingCode})`
                                : `Xem lịch sử trạng thái (${ord.events?.length ?? 0} mốc)`}
                          </button>
                          {expandedTimelineId === ord.id && (
                            <div style={{ marginTop: 12 }}>
                              <OrderTimeline order={ord} />
                            </div>
                          )}
                        </div>
                      )}

                      {(() => {
                        const existingRet = myReturns.find((r) => r.orderId === ord.id)
                        const retStatusVi: Record<ReturnRequest['status'], string> = {
                          Pending: 'Đang chờ duyệt',
                          Approved: 'Đã chấp thuận',
                          Rejected: 'Từ chối',
                          Completed: 'Đã hoàn tất',
                        }
                        return (
                          <>
                            {existingRet && (
                              <div style={{ marginTop: 12, padding: 12, borderRadius: 8, background: '#fff', border: '1px solid var(--line)', display: 'grid', gap: 6, fontSize: 12.5 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                  <strong>{existingRet.type === 'refund' ? 'Yêu cầu trả hàng & hoàn tiền' : 'Yêu cầu đổi size / sản phẩm'}</strong>
                                  <span className={`status-pill${existingRet.status === 'Approved' || existingRet.status === 'Completed' ? ' green' : existingRet.status === 'Rejected' ? ' red' : ' gold'}`}>
                                    {retStatusVi[existingRet.status]}
                                  </span>
                                </div>
                                <div className="muted">Lý do: {existingRet.reason}</div>
                                {existingRet.adminNote && (
                                  <div style={{ color: 'var(--champagne-dark)' }}>
                                    <strong>Phản hồi Atelier:</strong> {existingRet.adminNote}
                                  </div>
                                )}
                              </div>
                            )}

                            {(canResumeQr || ord.status === 'Pending' || (ord.status === 'Delivered' && !existingRet)) && (
                              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
                                {canResumeQr && (
                                  <Link to={`/checkout?resumeOrder=${encodeURIComponent(ord.id)}`} className="btn-lux sm">
                                    <QrCode size={13} /> Tiếp tục thanh toán QR
                                  </Link>
                                )}
                                {ord.status === 'Pending' && (
                                  <button
                                    type="button"
                                    className="btn-lux outline sm"
                                    disabled={cancellingOrderId === ord.id}
                                    onClick={() => void handleCancelOwnOrder(ord.id, ord.code)}
                                  >
                                    <XCircle size={13} /> {cancellingOrderId === ord.id ? 'Đang huỷ…' : 'Huỷ đơn'}
                                  </button>
                                )}
                                {ord.status === 'Delivered' && !existingRet && (
                                  <button
                                    type="button"
                                    className="btn-lux outline sm"
                                    onClick={() => {
                                      if (returnOrderId === ord.id) {
                                        setReturnOrderId(null)
                                      } else {
                                        setReturnOrderId(ord.id)
                                        setReturnType('exchange')
                                        setReturnReason('')
                                        setReturnPhotos([])
                                      }
                                    }}
                                  >
                                    <RotateCcw size={13} /> {returnOrderId === ord.id ? 'Đóng biểu mẫu' : 'Yêu cầu đổi / trả hàng'}
                                  </button>
                                )}
                              </div>
                            )}

                            {returnOrderId === ord.id && (
                              <form
                                onSubmit={(e) => void handleSubmitReturn(e, ord.id)}
                                style={{ marginTop: 12, padding: 14, borderRadius: 10, background: '#fff', border: '1px solid var(--line-strong)', display: 'grid', gap: 10 }}
                              >
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                  {([
                                    ['exchange', 'Đổi size / sản phẩm'],
                                    ['refund', 'Trả hàng & hoàn tiền'],
                                  ] as const).map(([key, label]) => (
                                    <button
                                      key={key}
                                      type="button"
                                      className={`size-chip${returnType === key ? ' active' : ''}`}
                                      style={{ height: 32, padding: '0 12px', fontSize: 12.5 }}
                                      onClick={() => setReturnType(key)}
                                    >
                                      {label}
                                    </button>
                                  ))}
                                </div>
                                <textarea
                                  rows={3}
                                  required
                                  minLength={10}
                                  maxLength={1500}
                                  value={returnReason}
                                  onChange={(e) => setReturnReason(e.target.value)}
                                  placeholder="Mô tả rõ lý do (VD: cần đổi từ cỡ M sang L, hoặc tình trạng sản phẩm khi nhận)…"
                                  style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid var(--line-strong)', fontSize: 13 }}
                                />
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                                  <label className="btn-lux outline sm" style={{ cursor: uploadingReturnPhoto || returnPhotos.length >= 4 ? 'not-allowed' : 'pointer' }}>
                                    <Camera size={13} /> {uploadingReturnPhoto ? 'Đang tải…' : `Đính kèm ảnh (${returnPhotos.length}/4)`}
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp"
                                      multiple
                                      disabled={uploadingReturnPhoto || returnPhotos.length >= 4}
                                      style={{ display: 'none' }}
                                      onChange={(e) => void handleUploadReturnPhotos(e.target.files)}
                                    />
                                  </label>
                                  <button type="submit" className="btn-lux sm" disabled={submittingReturn}>
                                    {submittingReturn ? 'Đang gửi…' : 'Gửi yêu cầu đổi trả'}
                                  </button>
                                </div>
                                {returnPhotos.length > 0 && (
                                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                    {returnPhotos.map((u) => (
                                      <div key={u} style={{ position: 'relative', width: 56, height: 56 }}>
                                        <img src={u} alt="Ảnh đổi trả" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 6 }} />
                                        <button
                                          type="button"
                                          onClick={() => setReturnPhotos((prev) => prev.filter((x) => x !== u))}
                                          aria-label="Xoá ảnh"
                                          style={{ position: 'absolute', top: -5, right: -5, width: 18, height: 18, borderRadius: '50%', border: 0, background: '#111', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
                                        >
                                          <Trash2 size={10} />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </form>
                            )}
                          </>
                        )
                      })()}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <form className="panel-box" onSubmit={(e) => void handleSaveProfile(e)}>
            <h3 className="serif" style={{ fontSize: 24, margin: '0 0 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
              <User size={20} color="#785f36" /> Hồ sơ cá nhân
            </h3>
            {profileError && (
              <div role="alert" style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(185,28,28,0.08)', color: '#991b1b', fontSize: 13, marginBottom: 16 }}>
                {profileError}
              </div>
            )}
            <div className="field-lux">
              <label htmlFor="prof-name">Họ và tên</label>
              <input id="prof-name" required value={profileForm.fullName} onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })} />
            </div>
            <div className="field-lux">
              <label htmlFor="prof-email">Email</label>
              <input id="prof-email" value={currentUser.email} disabled />
            </div>
            <div className="field-lux">
              <label htmlFor="prof-phone">Số điện thoại</label>
              <input id="prof-phone" type="tel" inputMode="tel" value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} placeholder="0912345678 hoặc 02553828686" />
            </div>
            <div className="field-lux">
              <label htmlFor="prof-addr">Địa chỉ giao hàng mặc định</label>
              <input id="prof-addr" value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} placeholder="128 Quang Trung, P. Lê Hồng Phong" />
            </div>
            <div className="field-lux">
              <label htmlFor="prof-city">Tỉnh / Thành phố</label>
              <select id="prof-city" value={cityInList ? profileForm.city : 'Quảng Ngãi'} onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}>
                {VN_PROVINCES.map((prov) => <option key={prov} value={prov}>{prov}</option>)}
              </select>
            </div>
            <button type="submit" className="btn-lux full" disabled={savingProfile}>
              {savingProfile ? 'Đang lưu…' : 'Lưu thay đổi'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
