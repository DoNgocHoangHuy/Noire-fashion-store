import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check, CheckCircle2, Clock, Copy, CreditCard, Gift, QrCode, ShieldCheck, Truck } from 'lucide-react'
import { formatVnd } from '../api'
import { useStore } from '../context/StoreContext'
import type { Order } from '../types'

function formatCardNumber(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim()
}

function formatExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4)
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits
}

export function Checkout() {
  const { cart, products, cartSubtotal, currentUser, validateDiscount, placeOrder, verifyOrderPayment, notify } = useStore()
  const [params] = useSearchParams()
  const [promoCode, setPromoCode] = useState(params.get('promo') ?? '')
  const [discountAmount, setDiscountAmount] = useState(0)

  const [fullName, setFullName] = useState(currentUser?.fullName ?? '')
  const [email, setEmail] = useState(currentUser?.email ?? '')
  const [phone, setPhone] = useState(currentUser?.phone ?? '')
  const [address, setAddress] = useState(currentUser?.address ?? '')
  const [city, setCity] = useState(currentUser?.city ?? 'TP. Hồ Chí Minh')
  const [deliverySlot, setDeliverySlot] = useState('Sáng (08:30 – 12:00)')
  const [giftWrap, setGiftWrap] = useState(true)

  const [paymentMethod, setPaymentMethod] = useState<Order['paymentMethod']>('BankTransfer')
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 8899')
  const [cardName, setCardName] = useState((currentUser?.fullName ?? 'NGUYEN HOANG NAM').toUpperCase())
  const [cardExpiry, setCardExpiry] = useState('08/29')
  const [cardCvv, setCardCvv] = useState('842')

  const [submitting, setSubmitting] = useState(false)
  const [verifyingQr, setVerifyingQr] = useState(false)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [secondsLeft, setSecondsLeft] = useState(15 * 60)
  const [activeOrder, setActiveOrder] = useState<Order | null>(null)

  useEffect(() => {
    if (!promoCode.trim()) {
      setDiscountAmount(0)
      return
    }
    const t = window.setTimeout(() => {
      void validateDiscount(promoCode, cartSubtotal)
        .then((res) => setDiscountAmount(res.amount))
        .catch(() => setDiscountAmount(0))
    }, 250)
    return () => window.clearTimeout(t)
  }, [promoCode, cartSubtotal, validateDiscount])

  // Live 15-minute countdown when VietQR payment is awaiting transfer
  useEffect(() => {
    if (!activeOrder || activeOrder.paymentMethod !== 'BankTransfer' || activeOrder.paymentStatus === 'Paid') return
    setSecondsLeft(15 * 60)
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0))
    }, 1000)
    return () => window.clearInterval(id)
  }, [activeOrder?.id, activeOrder?.paymentStatus, activeOrder?.paymentMethod])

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

    if (paymentMethod === 'Card') {
      const digits = cardNumber.replace(/\D/g, '')
      if (digits.length < 16 || cardExpiry.length < 5 || cardCvv.length < 3) {
        notify('Vui lòng nhập đầy đủ số thẻ 16 chữ số, ngày hết hạn và mã CVV.', 'error')
        return
      }
    }

    setSubmitting(true)
    try {
      const order = await placeOrder({
        customerName: fullName,
        customerEmail: email,
        customerPhone: phone,
        address,
        city,
        paymentMethod,
        promoCode,
        deliverySlot,
        giftWrap,
        cardLast4: cardNumber.replace(/\D/g, '').slice(-4),
      })
      setActiveOrder(order)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Đặt hàng thất bại.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleVerifyVietQr() {
    if (!activeOrder) return
    setVerifyingQr(true)
    try {
      const paidOrder = await verifyOrderPayment(activeOrder.id)
      setActiveOrder(paidOrder)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể xác nhận thanh toán.', 'error')
    } finally {
      setVerifyingQr(false)
    }
  }

  // Step 2A: Real VietQR Payment Gate (awaiting scan & transfer verification)
  if (activeOrder && activeOrder.paymentMethod === 'BankTransfer' && activeOrder.paymentStatus !== 'Paid' && activeOrder.vietQr) {
    const qr = activeOrder.vietQr
    const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
    const ss = String(secondsLeft % 60).padStart(2, '0')

    return (
      <div className="page-offset" style={{ paddingBottom: 88 }}>
        <div className="container" style={{ maxWidth: 880 }}>
          <div className="panel-box" style={{ padding: '40px 36px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, paddingBottom: 20, borderBottom: '1px solid var(--line)', marginBottom: 28 }}>
              <div>
                <span className="eyebrow">Cổng thanh toán VietQR 24/7</span>
                <h1 className="serif" style={{ fontSize: 32, margin: '6px 0 0' }}>Quét mã để hoàn tất đơn {activeOrder.code}</h1>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', borderRadius: 999, background: 'var(--champagne-soft)', color: 'var(--champagne-dark)', fontWeight: 600, fontSize: 13 }}>
                <Clock size={15} /> Hết hạn sau <span className="num">{mm}:{ss}</span>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 310px) 1fr', gap: 36, alignItems: 'center' }} className="qr-pay-grid">
              <div style={{ background: '#ffffff', padding: 16, borderRadius: 18, border: '1px solid var(--line-strong)', textAlign: 'center', boxShadow: 'var(--shadow-soft)' }}>
                <img
                  src={qr.qrUrl}
                  alt={`Mã VietQR thanh toán đơn ${activeOrder.code}`}
                  style={{ width: '100%', height: 'auto', borderRadius: 12, margin: '0 auto' }}
                />
                <div style={{ fontSize: 11.5, color: 'var(--stone)', marginTop: 10 }}>
                  Hỗ trợ mọi ứng dụng Ngân hàng &amp; Ví điện tử có VietQR
                </div>
              </div>

              <div style={{ display: 'grid', gap: 14 }}>
                <div style={{ padding: 18, borderRadius: 14, background: 'var(--ivory-soft)', border: '1px solid var(--line)', display: 'grid', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div>
                      <div className="muted" style={{ fontSize: 11.5 }}>Ngân hàng thụ hưởng</div>
                      <strong>{qr.bankName}</strong>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div>
                      <div className="muted" style={{ fontSize: 11.5 }}>Số tài khoản</div>
                      <strong className="num" style={{ fontSize: 16 }}>{qr.accountNo}</strong>
                    </div>
                    <button type="button" className="btn-lux outline sm" onClick={() => copyValue('acc', qr.accountNo)}>
                      {copiedKey === 'acc' ? <Check size={13} /> : <Copy size={13} />} Sao chép
                    </button>
                  </div>
                  <div>
                    <div className="muted" style={{ fontSize: 11.5 }}>Chủ tài khoản</div>
                    <strong>{qr.accountName}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div>
                      <div className="muted" style={{ fontSize: 11.5 }}>Số tiền chính xác</div>
                      <strong className="num" style={{ fontSize: 18, color: 'var(--champagne-dark)' }}>{formatVnd(qr.amount)}</strong>
                    </div>
                    <button type="button" className="btn-lux outline sm" onClick={() => copyValue('amt', String(qr.amount))}>
                      {copiedKey === 'amt' ? <Check size={13} /> : <Copy size={13} />} Sao chép
                    </button>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div>
                      <div className="muted" style={{ fontSize: 11.5 }}>Nội dung chuyển khoản (bắt buộc)</div>
                      <strong className="num">{qr.transferMemo}</strong>
                    </div>
                    <button type="button" className="btn-lux outline sm" onClick={() => copyValue('memo', qr.transferMemo)}>
                      {copiedKey === 'memo' ? <Check size={13} /> : <Copy size={13} />} Sao chép
                    </button>
                  </div>
                </div>

                <button type="button" className="btn-lux full" disabled={verifyingQr} onClick={() => void handleVerifyVietQr()}>
                  <CheckCircle2 size={16} />
                  {verifyingQr ? 'Đang đối soát giao dịch…' : 'Tôi đã chuyển khoản — Xác nhận ngay'}
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--stone)', justifyContent: 'center' }}>
                  <ShieldCheck size={15} color="#B49A70" /> Hệ thống tự động cập nhật trạng thái &ldquo;Đã thanh toán&rdquo; vào SQLite &amp; gửi biên lai.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Step 2B: Verified Order & E-Receipt Screen
  if (activeOrder) {
    return (
      <div className="page-offset" style={{ paddingBottom: 88 }}>
        <div className="container" style={{ maxWidth: 680 }}>
          <div className="panel-box" style={{ padding: '48px 36px' }}>
            <div style={{ textAlign: 'center', marginBottom: 28 }}>
              <CheckCircle2 size={48} color="#B49A70" strokeWidth={1.5} style={{ margin: '0 auto 14px' }} />
              <span className="eyebrow">Biên lai điện tử · NOIRÉ Atelier</span>
              <h1 className="serif" style={{ fontSize: 36, margin: '8px 0 10px' }}>
                {activeOrder.paymentStatus === 'Paid' ? 'Thanh toán thành công!' : 'Đặt hàng thành công!'}
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Cảm ơn quý khách <strong>{activeOrder.customerName}</strong>. Đơn hàng đã được lưu trực tiếp vào hệ thống.
              </p>
            </div>

            <div style={{ padding: 20, borderRadius: 14, background: 'var(--ivory-soft)', border: '1px solid var(--line)', display: 'grid', gap: 10, fontSize: 13.5, marginBottom: 26 }}>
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
              <Link to="/account" className="btn-lux">Xem lịch sử đơn hàng</Link>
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
          <span className="eyebrow">Atelier Secure Checkout</span>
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
              <h3 className="serif" style={{ fontSize: 24, margin: '0 0 20px' }}>1. Thông tin giao nhận</h3>
              <div className="form-2">
                <div className="field-lux">
                  <label>Họ và tên người nhận *</label>
                  <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Nguyễn Hoàng Nam" />
                </div>
                <div className="field-lux">
                  <label>Số điện thoại *</label>
                  <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0912 345 678" />
                </div>
              </div>
              <div className="field-lux">
                <label>Email nhận biên lai điện tử *</label>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@email.com" />
              </div>
              <div className="form-2">
                <div className="field-lux">
                  <label>Địa chỉ giao hàng *</label>
                  <input required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Số nhà, tên đường, phường/xã" />
                </div>
                <div className="field-lux">
                  <label>Tỉnh / Thành phố *</label>
                  <select value={city} onChange={(e) => setCity(e.target.value)}>
                    <option>TP. Hồ Chí Minh</option>
                    <option>Hà Nội</option>
                    <option>Đà Nẵng</option>
                    <option>Hải Phòng</option>
                    <option>Cần Thơ</option>
                  </select>
                </div>
              </div>
              <div className="form-2">
                <div className="field-lux">
                  <label>Khung giờ nhận hàng</label>
                  <select value={deliverySlot} onChange={(e) => setDeliverySlot(e.target.value)}>
                    <option>Sáng (08:30 – 12:00)</option>
                    <option>Chiều (13:30 – 17:30)</option>
                    <option>Tối (18:00 – 20:30)</option>
                  </select>
                </div>
                <div className="field-lux" style={{ justifyContent: 'end' }}>
                  <label>Đóng gói Atelier</label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 10, height: 44, cursor: 'pointer', fontSize: 13, color: 'var(--charcoal)', letterSpacing: 0, textTransform: 'none' }}>
                    <input type="checkbox" checked={giftWrap} onChange={(e) => setGiftWrap(e.target.checked)} style={{ width: 16, height: 16 }} />
                    <Gift size={15} color="#B49A70" /> Hộp cứng &amp; túi vải bảo quản (Miễn phí)
                  </label>
                </div>
              </div>

              <h3 className="serif" style={{ fontSize: 24, margin: '26px 0 14px' }}>2. Phương thức thanh toán</h3>
              <div style={{ display: 'grid', gap: 12 }}>
                {([
                  ['BankTransfer', 'Chuyển khoản VietQR 24/7 (Quét mã tự điền số tiền)', QrCode],
                  ['Card', 'Thẻ quốc tế Visa / Mastercard', CreditCard],
                  ['COD', 'Thanh toán tiền mặt khi nhận hàng (COD)', Truck],
                ] as const).map(([key, label, IconComp]) => (
                  <label
                    key={key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '15px 18px',
                      borderRadius: 12,
                      border: `1.5px solid ${paymentMethod === key ? 'var(--champagne)' : 'var(--line)'}`,
                      background: paymentMethod === key ? 'var(--ivory-soft)' : 'var(--white)',
                      cursor: 'pointer',
                    }}
                  >
                    <input type="radio" name="payment" checked={paymentMethod === key} onChange={() => setPaymentMethod(key)} />
                    <IconComp size={18} color="#B49A70" />
                    <span style={{ fontWeight: paymentMethod === key ? 600 : 400 }}>{label}</span>
                  </label>
                ))}
              </div>

              {paymentMethod === 'BankTransfer' && (
                <div style={{ marginTop: 16, padding: 18, borderRadius: 14, background: 'var(--ivory-soft)', border: '1px dashed var(--champagne)', display: 'flex', gap: 14, alignItems: 'center' }}>
                  <QrCode size={32} color="#93784F" style={{ flexShrink: 0 }} />
                  <div style={{ fontSize: 13, color: 'var(--stone)', lineHeight: 1.6 }}>
                    Ngay sau khi nhấn <strong>&ldquo;Tạo mã VietQR thanh toán&rdquo;</strong>, hệ thống sẽ sinh mã QR chuẩn Ngân hàng MB Bank
                    với <strong>đúng số tiền {formatVnd(grandTotal)}</strong> và mã đơn riêng để bạn quét bằng mọi App Ngân hàng.
                  </div>
                </div>
              )}

              {paymentMethod === 'Card' && (
                <div style={{ marginTop: 18, padding: 20, borderRadius: 16, background: 'var(--ivory-soft)', border: '1px solid var(--line)', display: 'grid', gap: 16 }}>
                  <div style={{ padding: '20px 22px', borderRadius: 14, background: 'linear-gradient(135deg, #111111 0%, #2a241d 100%)', color: '#F5F2EC', display: 'grid', gap: 18 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 11, letterSpacing: '0.2em', color: '#B49A70' }}>NOIRÉ SECURE PAY</span>
                      <strong style={{ fontSize: 13 }}>{cardNumber.startsWith('5') ? 'MASTERCARD' : 'VISA'}</strong>
                    </div>
                    <div className="num" style={{ fontSize: 20, letterSpacing: '0.16em' }}>{cardNumber || '•••• •••• •••• ••••'}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, opacity: 0.85 }}>
                      <span>{cardName || 'CHỦ THẺ'}</span>
                      <span className="num">EXP {cardExpiry || 'MM/YY'}</span>
                    </div>
                  </div>
                  <div className="field-lux" style={{ marginBottom: 0 }}>
                    <label>Số thẻ (16 chữ số)</label>
                    <input value={cardNumber} onChange={(e) => setCardNumber(formatCardNumber(e.target.value))} placeholder="4242 4242 4242 4242" />
                  </div>
                  <div className="form-2">
                    <div className="field-lux" style={{ marginBottom: 0 }}>
                      <label>Tên in trên thẻ</label>
                      <input value={cardName} onChange={(e) => setCardName(e.target.value.toUpperCase())} placeholder="NGUYEN HOANG NAM" />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div className="field-lux" style={{ marginBottom: 0 }}>
                        <label>Hết hạn</label>
                        <input value={cardExpiry} onChange={(e) => setCardExpiry(formatExpiry(e.target.value))} placeholder="08/29" />
                      </div>
                      <div className="field-lux" style={{ marginBottom: 0 }}>
                        <label>CVV</label>
                        <input maxLength={4} value={cardCvv} onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, ''))} placeholder="842" />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="panel-box" style={{ display: 'grid', gap: 18 }}>
              <h3 className="serif" style={{ fontSize: 24, margin: 0 }}>Đơn hàng ({cart.reduce((s, i) => s + i.quantity, 0)})</h3>
              <div style={{ display: 'grid', gap: 12 }}>
                {cart.map((item) => {
                  const p = products.find((x) => x.id === item.productId)
                  if (!p) return null
                  return (
                    <div key={item.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', fontSize: 13.5 }}>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                        <img src={item.image || p.images[0]} alt={p.name} style={{ width: 48, height: 62, objectFit: 'cover', borderRadius: 8 }} />
                        <div>
                          <strong>{p.name}</strong>
                          <div className="muted" style={{ fontSize: 12 }}>{item.color} · {item.size} × {item.quantity}</div>
                        </div>
                      </div>
                      <span className="num">{formatVnd(p.price * item.quantity)}</span>
                    </div>
                  )
                })}
              </div>

              <div className="field-lux" style={{ marginBottom: 0 }}>
                <label>Mã giảm giá (NOIRE10 · ATELIER500 · VIP20)</label>
                <input value={promoCode} onChange={(e) => setPromoCode(e.target.value)} placeholder="Nhập mã ưu đãi..." />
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
                  ? 'Đang khởi tạo giao dịch…'
                  : paymentMethod === 'BankTransfer'
                    ? 'Tạo mã VietQR thanh toán'
                    : paymentMethod === 'Card'
                      ? `Thanh toán ${formatVnd(grandTotal)}`
                      : 'Xác nhận đặt hàng COD'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
