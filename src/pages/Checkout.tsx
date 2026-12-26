import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertCircle, Check, CheckCircle2, Clock, Copy, CreditCard, Gift, QrCode, ShieldCheck, Truck } from 'lucide-react'
import { apiRequest, formatVnd } from '../api'
import { MediaPlaceholder } from '../components/MediaBox'
import { useStore } from '../context/StoreContext'
import type { Order } from '../types'

const PENDING_QR_KEY = 'noire.pending_qr_order'

const VN_PROVINCES = [
  'Quảng Ngãi', 'TP. Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Hải Phòng', 'Cần Thơ',
  'Bình Dương', 'Đồng Nai', 'Khánh Hòa', 'Thừa Thiên Huế', 'Quảng Ninh',
  'Bà Rịa – Vũng Tàu', 'Nghệ An', 'Thanh Hóa', 'Lâm Đồng', 'Bắc Ninh',
  'Hưng Yên', 'Vĩnh Phúc', 'Hải Dương', 'Thái Nguyên', 'Long An',
  'Tiền Giang', 'An Giang', 'Kiên Giang', 'Đắk Lắk', 'Gia Lai',
]

function formatCardNumber(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim()
}

function formatExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4)
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits
}

function isValidVnPhone(phone: string): boolean {
  const digits = phone.replace(/[\s.-]/g, '')
  return /^(0|\+84)[35789]\d{8}$/.test(digits)
}

export function Checkout() {
  const { cart, products, cartSubtotal, currentUser, validateDiscount, placeOrder, verifyOrderPayment, notify } = useStore()
  const [params] = useSearchParams()
  const [promoCode, setPromoCode] = useState(params.get('promo') ?? '')
  const [discountAmount, setDiscountAmount] = useState(0)
  const [promoError, setPromoError] = useState('')

  const [fullName, setFullName] = useState(currentUser?.fullName ?? '')
  const [email, setEmail] = useState(currentUser?.email ?? '')
  const [phone, setPhone] = useState(currentUser?.phone ?? '')
  const [street, setStreet] = useState(currentUser?.address ?? '')
  const [ward, setWard] = useState('')
  const [district, setDistrict] = useState('')
  const [city, setCity] = useState(currentUser?.city ?? 'TP. Hồ Chí Minh')
  const [deliverySlot, setDeliverySlot] = useState('Sáng (08:30 – 12:00)')
  const [giftWrap, setGiftWrap] = useState(true)

  const [paymentMethod, setPaymentMethod] = useState<Order['paymentMethod']>('BankTransfer')
  const [cardNumber, setCardNumber] = useState('')
  const [cardName, setCardName] = useState('')
  const [cardExpiry, setCardExpiry] = useState('')
  const [cardCvv, setCardCvv] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [verifyingQr, setVerifyingQr] = useState(false)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [secondsLeft, setSecondsLeft] = useState(15 * 60)
  const [activeOrder, setActiveOrder] = useState<Order | null>(null)
  const [paymentToken, setPaymentToken] = useState<string | undefined>(undefined)

  // Auto-fill checkout fields if user logs in after opening Checkout
  useEffect(() => {
    if (!currentUser) return
    setFullName((v) => v || currentUser.fullName)
    setEmail((v) => v || currentUser.email)
    setPhone((v) => v || currentUser.phone)
    setStreet((v) => v || currentUser.address)
    if (currentUser.city && VN_PROVINCES.includes(currentUser.city)) {
      setCity(currentUser.city)
    }
  }, [currentUser])

  // Restore pending QR payment session across page reload
  useEffect(() => {
    const savedRaw = sessionStorage.getItem(PENDING_QR_KEY)
    if (!savedRaw) return
    try {
      const saved = JSON.parse(savedRaw) as { orderId: string; token?: string }
      if (!saved.orderId) return
      apiRequest<Order>(`/api/orders/${saved.orderId}${saved.token ? `?token=${encodeURIComponent(saved.token)}` : ''}`)
        .then((ord) => {
          setActiveOrder(ord)
          setPaymentToken(saved.token ?? ord.paymentToken)
          if (ord.paymentStatus === 'Paid' || ord.status === 'Cancelled') {
            sessionStorage.removeItem(PENDING_QR_KEY)
          }
        })
        .catch(() => sessionStorage.removeItem(PENDING_QR_KEY))
    } catch {
      sessionStorage.removeItem(PENDING_QR_KEY)
    }
  }, [])

  // Validate promo code with clear inline error feedback
  useEffect(() => {
    if (!promoCode.trim()) {
      setDiscountAmount(0)
      setPromoError('')
      return
    }
    const t = window.setTimeout(() => {
      void validateDiscount(promoCode, cartSubtotal)
        .then((res) => {
          if (res.error) {
            setPromoError(res.error)
            setDiscountAmount(0)
          } else {
            setPromoError('')
            setDiscountAmount(res.amount)
          }
        })
        .catch(() => {
          setPromoError('Không thể kiểm tra mã giảm giá.')
          setDiscountAmount(0)
        })
    }, 260)
    return () => window.clearTimeout(t)
  }, [promoCode, cartSubtotal, validateDiscount])

  // Compute remaining seconds from server expiresAt so countdown persists across reloads
  useEffect(() => {
    if (!activeOrder || activeOrder.paymentMethod !== 'BankTransfer' || activeOrder.paymentStatus === 'Paid' || !activeOrder.vietQr) return
    const expiresMs = new Date(activeOrder.vietQr.expiresAt).getTime()
    const syncRemaining = () => {
      const diff = Math.max(0, Math.floor((expiresMs - Date.now()) / 1000))
      setSecondsLeft(diff)
    }
    syncRemaining()
    const id = window.setInterval(syncRemaining, 1000)
    return () => window.clearInterval(id)
  }, [activeOrder])

  const shippingFee = cartSubtotal >= 2000000 || cartSubtotal === 0 ? 0 : 45000
  const grandTotal = Math.max(0, cartSubtotal - discountAmount + shippingFee)

  function copyValue(key: string, text: string) {
    void navigator.clipboard?.writeText(text)
    setCopiedKey(key)
    notify('Đã sao chép vào bộ nhớ tạm.', 'gold')
    window.setTimeout(() => setCopiedKey(null), 1800)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (cart.length === 0) return

    if (!isValidVnPhone(phone)) {
      notify('Số điện thoại không hợp lệ (cần 10 chữ số Việt Nam, ví dụ 0912345678).', 'error')
      return
    }
    if (promoCode.trim() && promoError) {
      notify(promoError, 'error')
      return
    }
    if (paymentMethod === 'Card') {
      const digits = cardNumber.replace(/\D/g, '')
      if (digits.length < 16 || !cardName.trim() || cardExpiry.length < 5 || cardCvv.length < 3) {
        notify('Vui lòng nhập đầy đủ số thẻ 16 chữ số, tên chủ thẻ, ngày hết hạn và mã CVV.', 'error')
        return
      }
    }

    const fullAddress = [street.trim(), ward.trim(), district.trim()].filter(Boolean).join(', ')
    setSubmitting(true)
    try {
      const order = await placeOrder({
        customerName: fullName,
        customerEmail: email,
        customerPhone: phone,
        address: fullAddress,
        city,
        paymentMethod,
        promoCode: promoError ? '' : promoCode,
        deliverySlot,
        giftWrap,
        cardLast4: cardNumber.replace(/\D/g, '').slice(-4),
      })
      setActiveOrder(order)
      setPaymentToken(order.paymentToken)
      if (order.paymentMethod === 'BankTransfer' && order.paymentStatus !== 'Paid') {
        sessionStorage.setItem(PENDING_QR_KEY, JSON.stringify({ orderId: order.id, token: order.paymentToken }))
      } else {
        sessionStorage.removeItem(PENDING_QR_KEY)
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Đặt hàng thất bại.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleVerifyQr() {
    if (!activeOrder || secondsLeft <= 0) return
    setVerifyingQr(true)
    try {
      const paidOrder = await verifyOrderPayment(activeOrder.id, paymentToken)
      setActiveOrder(paidOrder)
      sessionStorage.removeItem(PENDING_QR_KEY)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể xác nhận thanh toán.', 'error')
    } finally {
      setVerifyingQr(false)
    }
  }

  // Step 2A: QR Payment Gate (persists across reload + enforces 15m expiry + clearly marked Sandbox)
  if (activeOrder && activeOrder.paymentMethod === 'BankTransfer' && activeOrder.paymentStatus !== 'Paid' && activeOrder.vietQr) {
    const qr = activeOrder.vietQr
    const expired = secondsLeft <= 0
    const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
    const ss = String(secondsLeft % 60).padStart(2, '0')

    return (
      <div className="page-offset" style={{ paddingBottom: 88 }}>
        <div className="container" style={{ maxWidth: 880 }}>
          <div className="panel-box" style={{ padding: '36px 32px' }}>
            {qr.isSandbox && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderRadius: 10, background: 'rgba(180,154,112,0.16)', color: 'var(--charcoal)', fontSize: 13, marginBottom: 22 }}>
                <AlertCircle size={18} color="#785f36" style={{ flexShrink: 0 }} />
                <span>
                  <strong>Chế độ thanh toán thử nghiệm (Demo / Sandbox):</strong> Mã QR bên dưới là mã mô phỏng an toàn, <strong>không gắn tài khoản ngân hàng cá nhân</strong> và không phát sinh giao dịch tiền thật.
                </span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, paddingBottom: 20, borderBottom: '1px solid var(--line)', marginBottom: 26 }}>
              <div>
                <span className="eyebrow">{qr.isSandbox ? 'Cổng thanh toán QR Demo' : 'Cổng thanh toán VietQR'}</span>
                <h1 className="serif" style={{ fontSize: 30, margin: '6px 0 0' }}>Hoàn tất đơn {activeOrder.code}</h1>
              </div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 16px',
                  borderRadius: 999,
                  background: expired ? 'rgba(185,28,28,0.12)' : 'var(--champagne-soft)',
                  color: expired ? '#991b1b' : 'var(--champagne-dark)',
                  fontWeight: 600,
                  fontSize: 13,
                }}
              >
                <Clock size={15} /> {expired ? 'Phiên QR đã hết hạn' : <>Hết hạn sau <span className="num">{mm}:{ss}</span></>}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 300px) 1fr', gap: 32, alignItems: 'center' }} className="qr-pay-grid">
              <div style={{ background: '#ffffff', padding: 14, borderRadius: 14, border: '1px solid var(--line-strong)', textAlign: 'center' }}>
                <img
                  src={qr.qrUrl}
                  alt={`Mã QR thanh toán đơn ${activeOrder.code}`}
                  style={{ width: '100%', height: 'auto', borderRadius: 10, margin: '0 auto', opacity: expired ? 0.35 : 1 }}
                />
              </div>

              <div style={{ display: 'grid', gap: 14 }}>
                <div style={{ padding: 18, borderRadius: 12, background: 'var(--ivory-soft)', border: '1px solid var(--line)', display: 'grid', gap: 12 }}>
                  <div>
                    <div className="muted" style={{ fontSize: 12 }}>Đơn vị thụ hưởng</div>
                    <strong>{qr.bankName}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div>
                      <div className="muted" style={{ fontSize: 12 }}>Mã tài khoản</div>
                      <strong className="num" style={{ fontSize: 15 }}>{qr.accountNo}</strong>
                    </div>
                    <button type="button" className="btn-lux outline sm" onClick={() => copyValue('acc', qr.accountNo)}>
                      {copiedKey === 'acc' ? <Check size={13} /> : <Copy size={13} />} Sao chép
                    </button>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div>
                      <div className="muted" style={{ fontSize: 12 }}>Số tiền</div>
                      <strong className="num" style={{ fontSize: 18, color: 'var(--champagne-dark)' }}>{formatVnd(qr.amount)}</strong>
                    </div>
                    <button type="button" className="btn-lux outline sm" onClick={() => copyValue('amt', String(qr.amount))}>
                      {copiedKey === 'amt' ? <Check size={13} /> : <Copy size={13} />} Sao chép
                    </button>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div>
                      <div className="muted" style={{ fontSize: 12 }}>Nội dung chuyển khoản</div>
                      <strong className="num">{qr.transferMemo}</strong>
                    </div>
                    <button type="button" className="btn-lux outline sm" onClick={() => copyValue('memo', qr.transferMemo)}>
                      {copiedKey === 'memo' ? <Check size={13} /> : <Copy size={13} />} Sao chép
                    </button>
                  </div>
                </div>

                {expired ? (
                  <button
                    type="button"
                    className="btn-lux outline full"
                    onClick={() => {
                      sessionStorage.removeItem(PENDING_QR_KEY)
                      setActiveOrder(null)
                    }}
                  >
                    Phiên thanh toán đã hết hạn — Quay lại đặt đơn mới
                  </button>
                ) : (
                  <button type="button" className="btn-lux full" disabled={verifyingQr || expired} onClick={() => void handleVerifyQr()}>
                    <CheckCircle2 size={16} />
                    {verifyingQr
                      ? 'Đang xác nhận giao dịch…'
                      : qr.isSandbox
                        ? 'Mô phỏng xác nhận đã thanh toán (Demo)'
                        : 'Tôi đã chuyển khoản — Xác nhận ngay'}
                  </button>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--stone)', justifyContent: 'center' }}>
                  <ShieldCheck size={15} color="#785f36" /> Phiên thanh toán được giữ nguyên nếu bạn tải lại trang.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Step 2B: Confirmed Order & E-Receipt
  if (activeOrder) {
    return (
      <div className="page-offset" style={{ paddingBottom: 88 }}>
        <div className="container" style={{ maxWidth: 680 }}>
          <div className="panel-box" style={{ padding: '44px 32px' }}>
            <div style={{ textAlign: 'center', marginBottom: 26 }}>
              <CheckCircle2 size={46} color="#785f36" strokeWidth={1.5} style={{ margin: '0 auto 14px' }} />
              <span className="eyebrow">Biên lai điện tử · NOIRÉ</span>
              <h1 className="serif" style={{ fontSize: 34, margin: '8px 0 10px' }}>
                {activeOrder.paymentStatus === 'Paid' ? 'Thanh toán thành công' : 'Đặt hàng thành công'}
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Cảm ơn quý khách <strong>{activeOrder.customerName}</strong>. Bạn có thể dùng mã đơn <strong>{activeOrder.code}</strong> để tra cứu bất cứ lúc nào.
              </p>
            </div>

            <div style={{ padding: 20, borderRadius: 12, background: 'var(--ivory-soft)', border: '1px solid var(--line)', display: 'grid', gap: 10, fontSize: 13.5, marginBottom: 26 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">Mã đơn hàng</span><strong className="num">{activeOrder.code}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="muted">Trạng thái thanh toán</span>
                <span className={`status-pill${activeOrder.paymentStatus === 'Paid' ? ' green' : ' gold'}`}>
                  {activeOrder.paymentStatus === 'Paid' ? 'Đã thanh toán' : 'Thanh toán khi nhận hàng (COD)'}
                </span>
              </div>
              {activeOrder.transactionId && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">Mã giao dịch</span><strong className="num">{activeOrder.transactionId}</strong></div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">Khung giờ giao dự kiến</span><strong>{activeOrder.deliverySlot}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">Địa chỉ giao nhận</span><strong>{activeOrder.address}, {activeOrder.city}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 10, borderTop: '1px solid var(--line)', fontSize: 16 }}>
                <span>Tổng giá trị</span>
                <strong className="num">{formatVnd(activeOrder.total)}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
              <Link to={currentUser ? '/account' : '/track-order'} className="btn-lux">
                {currentUser ? 'Xem lịch sử đơn hàng' : 'Tra cứu đơn hàng'}
              </Link>
              <Link to="/shop" className="btn-lux outline">Tiếp tục mua sắm</Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="page-offset" style={{ paddingBottom: 88 }}>
      <div className="container">
        <div className="sub-hero">
          <span className="eyebrow">Thanh toán an toàn</span>
          <h1>Thanh toán đơn hàng</h1>
        </div>

        {cart.length === 0 ? (
          <div className="panel-box" style={{ textAlign: 'center', padding: '64px 24px' }}>
            <p className="muted" style={{ marginBottom: 20 }}>Giỏ hàng đang trống. Vui lòng chọn trang phục trước khi thanh toán.</p>
            <Link to="/shop" className="btn-lux">Quay lại cửa hàng</Link>
          </div>
        ) : (
          <form className="two-col" onSubmit={(e) => void handleSubmit(e)}>
            <div className="panel-box">
              <h3 className="serif" style={{ fontSize: 22, margin: '0 0 20px' }}>1. Thông tin giao nhận</h3>
              <div className="form-2">
                <div className="field-lux">
                  <label htmlFor="ck-name">Họ và tên người nhận *</label>
                  <input id="ck-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Nguyễn Hoàng Nam" />
                </div>
                <div className="field-lux">
                  <label htmlFor="ck-phone">Số điện thoại *</label>
                  <input id="ck-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0912345678" />
                </div>
              </div>
              <div className="field-lux">
                <label htmlFor="ck-email">Email nhận biên lai *</label>
                <input id="ck-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@email.com" />
              </div>
              <div className="form-2">
                <div className="field-lux">
                  <label htmlFor="ck-city">Tỉnh / Thành phố *</label>
                  <select id="ck-city" value={city} onChange={(e) => setCity(e.target.value)}>
                    {VN_PROVINCES.map((prov) => <option key={prov} value={prov}>{prov}</option>)}
                  </select>
                </div>
                <div className="field-lux">
                  <label htmlFor="ck-district">Quận / Huyện *</label>
                  <input id="ck-district" required value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Quận 1 / Hoàn Kiếm" />
                </div>
              </div>
              <div className="form-2">
                <div className="field-lux">
                  <label htmlFor="ck-ward">Phường / Xã *</label>
                  <input id="ck-ward" required value={ward} onChange={(e) => setWard(e.target.value)} placeholder="Phường Bến Nghé" />
                </div>
                <div className="field-lux">
                  <label htmlFor="ck-street">Số nhà, tên đường *</label>
                  <input id="ck-street" required value={street} onChange={(e) => setStreet(e.target.value)} placeholder="88 Đồng Khởi" />
                </div>
              </div>
              <div className="form-2">
                <div className="field-lux">
                  <label htmlFor="ck-slot">Khung giờ nhận hàng</label>
                  <select id="ck-slot" value={deliverySlot} onChange={(e) => setDeliverySlot(e.target.value)}>
                    <option>Sáng (08:30 – 12:00)</option>
                    <option>Chiều (13:30 – 17:30)</option>
                    <option>Tối (18:00 – 20:30)</option>
                  </select>
                </div>
                <div className="field-lux" style={{ justifyContent: 'end' }}>
                  <label>Đóng gói quà tặng</label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 10, height: 44, cursor: 'pointer', fontSize: 13, color: 'var(--charcoal)', letterSpacing: 0, textTransform: 'none' }}>
                    <input type="checkbox" checked={giftWrap} onChange={(e) => setGiftWrap(e.target.checked)} style={{ width: 16, height: 16 }} />
                    <Gift size={15} color="#785f36" /> Hộp cứng &amp; túi vải bảo quản (Miễn phí)
                  </label>
                </div>
              </div>

              <h3 className="serif" style={{ fontSize: 22, margin: '26px 0 14px' }}>2. Phương thức thanh toán</h3>
              <div style={{ display: 'grid', gap: 12 }}>
                {([
                  ['BankTransfer', 'Chuyển khoản QR (Chế độ mô phỏng Demo / Sandbox)', QrCode],
                  ['Card', 'Thẻ Visa / Mastercard (Chế độ mô phỏng Demo)', CreditCard],
                  ['COD', 'Thanh toán tiền mặt khi nhận hàng (COD)', Truck],
                ] as const).map(([key, label, IconComp]) => (
                  <label
                    key={key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '14px 16px',
                      borderRadius: 10,
                      border: `1.5px solid ${paymentMethod === key ? 'var(--champagne)' : 'var(--line)'}`,
                      background: paymentMethod === key ? 'var(--ivory-soft)' : 'var(--white)',
                      cursor: 'pointer',
                    }}
                  >
                    <input type="radio" name="payment" checked={paymentMethod === key} onChange={() => setPaymentMethod(key)} />
                    <IconComp size={18} color="#785f36" />
                    <span style={{ fontWeight: paymentMethod === key ? 600 : 400 }}>{label}</span>
                  </label>
                ))}
              </div>

              {paymentMethod === 'BankTransfer' && (
                <div style={{ marginTop: 14, padding: 16, borderRadius: 12, background: 'var(--ivory-soft)', border: '1px dashed var(--champagne)', display: 'flex', gap: 12, alignItems: 'center' }}>
                  <QrCode size={28} color="#785f36" style={{ flexShrink: 0 }} />
                  <div style={{ fontSize: 13, color: 'var(--stone)', lineHeight: 1.6 }}>
                    Hệ thống sẽ tạo mã QR mô phỏng với số tiền <strong>{formatVnd(grandTotal)}</strong> (hiệu lực 15 phút). Đây là môi trường thử nghiệm nên không phát sinh chuyển tiền thật.
                  </div>
                </div>
              )}

              {paymentMethod === 'Card' && (
                <div style={{ marginTop: 16, padding: 18, borderRadius: 14, background: 'var(--ivory-soft)', border: '1px solid var(--line)', display: 'grid', gap: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12.5, color: 'var(--champagne-dark)' }}>
                    <span><strong>Chế độ thử nghiệm (Demo):</strong> Không trừ tiền thật — chỉ nhập dữ liệu thẻ mẫu.</span>
                    <button
                      type="button"
                      className="btn-lux outline sm"
                      onClick={() => {
                        setCardNumber('4242 4242 4242 4242')
                        setCardName((fullName || 'NGUYEN HOANG NAM').toUpperCase())
                        setCardExpiry('12/29')
                        setCardCvv('123')
                      }}
                    >
                      Điền thẻ test
                    </button>
                  </div>
                  <div style={{ padding: '18px 20px', borderRadius: 12, background: 'linear-gradient(135deg, #111111 0%, #2a241d 100%)', color: '#F5F2EC', display: 'grid', gap: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 12, letterSpacing: '0.16em', color: '#B49A70' }}>DEMO TEST CARD</span>
                      <strong style={{ fontSize: 13 }}>{cardNumber.startsWith('5') ? 'MASTERCARD' : 'VISA'}</strong>
                    </div>
                    <div className="num" style={{ fontSize: 19, letterSpacing: '0.14em' }}>{cardNumber || '•••• •••• •••• ••••'}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, opacity: 0.88 }}>
                      <span>{cardName || 'TÊN CHỦ THẺ'}</span>
                      <span className="num">EXP {cardExpiry || 'MM/YY'}</span>
                    </div>
                  </div>
                  <div className="field-lux" style={{ marginBottom: 0 }}>
                    <label htmlFor="ck-card-num">Số thẻ (16 chữ số)</label>
                    <input id="ck-card-num" value={cardNumber} onChange={(e) => setCardNumber(formatCardNumber(e.target.value))} placeholder="4242 4242 4242 4242" />
                  </div>
                  <div className="form-2">
                    <div className="field-lux" style={{ marginBottom: 0 }}>
                      <label htmlFor="ck-card-name">Tên in trên thẻ</label>
                      <input id="ck-card-name" value={cardName} onChange={(e) => setCardName(e.target.value.toUpperCase())} placeholder="NGUYEN HOANG NAM" />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div className="field-lux" style={{ marginBottom: 0 }}>
                        <label htmlFor="ck-card-exp">Hết hạn</label>
                        <input id="ck-card-exp" value={cardExpiry} onChange={(e) => setCardExpiry(formatExpiry(e.target.value))} placeholder="MM/YY" />
                      </div>
                      <div className="field-lux" style={{ marginBottom: 0 }}>
                        <label htmlFor="ck-card-cvv">CVV</label>
                        <input id="ck-card-cvv" maxLength={4} value={cardCvv} onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, ''))} placeholder="123" />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="panel-box" style={{ display: 'grid', gap: 18 }}>
              <h3 className="serif" style={{ fontSize: 22, margin: 0 }}>Đơn hàng ({cart.reduce((s, i) => s + i.quantity, 0)})</h3>
              <div style={{ display: 'grid', gap: 12 }}>
                {cart.map((item) => {
                  const p = products.find((x) => x.id === item.productId)
                  if (!p) return null
                  return (
                    <div key={item.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', fontSize: 13.5 }}>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                        {item.image || p.images[0] ? (
                          <img src={item.image || p.images[0]} alt={p.name} style={{ width: 48, height: 62, objectFit: 'cover', borderRadius: 6 }} />
                        ) : (
                          <MediaPlaceholder compact style={{ width: 48, height: 62 }} />
                        )}
                        <div>
                          <strong>{p.name}</strong>
                          <div className="muted" style={{ fontSize: 12.5 }}>{item.color} · Cỡ {item.size} × {item.quantity}</div>
                        </div>
                      </div>
                      <span className="num">{formatVnd(p.price * item.quantity)}</span>
                    </div>
                  )
                })}
              </div>

              <div className="field-lux" style={{ marginBottom: 0 }}>
                <label htmlFor="ck-promo">Mã giảm giá (NOIRE10 · ATELIER500 · VIP20)</label>
                <input id="ck-promo" value={promoCode} onChange={(e) => setPromoCode(e.target.value)} placeholder="Nhập mã ưu đãi..." />
                {promoError && <div style={{ fontSize: 12.5, color: '#991b1b', marginTop: 4 }}>{promoError}</div>}
                {discountAmount > 0 && !promoError && (
                  <div style={{ fontSize: 12.5, color: '#166534', marginTop: 4 }}>Áp dụng ưu đãi giảm {formatVnd(discountAmount)}.</div>
                )}
              </div>

              <div style={{ display: 'grid', gap: 8, paddingTop: 14, borderTop: '1px solid var(--line)', fontSize: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="muted">Tạm tính</span>
                  <span className="num">{formatVnd(cartSubtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--champagne-dark)' }}>
                    <span>Ưu đãi</span>
                    <span className="num">-{formatVnd(discountAmount)}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="muted">Vận chuyển</span>
                  <span className="num">{shippingFee === 0 ? 'Miễn phí' : formatVnd(shippingFee)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 10, borderTop: '1px solid var(--line)', fontSize: 18, fontWeight: 600 }}>
                  <span>Tổng thanh toán</span>
                  <span className="num">{formatVnd(grandTotal)}</span>
                </div>
              </div>

              <button type="submit" className="btn-lux full" disabled={submitting}>
                {submitting
                  ? 'Đang xử lý đơn hàng…'
                  : paymentMethod === 'BankTransfer'
                    ? 'Tạo mã QR thanh toán'
                    : paymentMethod === 'Card'
                      ? `Thanh toán ${formatVnd(grandTotal)} (Demo)`
                      : 'Xác nhận đặt hàng COD'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
