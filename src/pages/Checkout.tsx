import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertCircle, Check, CheckCircle2, Clock, Copy, CreditCard, Gift, QrCode, ShieldCheck, Smartphone, Tag, Truck, XCircle } from 'lucide-react'
import { apiRequest, formatVnd } from '../api'
import { MediaPlaceholder } from '../components/MediaBox'
import { useStore } from '../context/StoreContext'
import { VN_PROVINCES } from '../data/vnProvinces'
import type { Order, ShippingQuote } from '../types'

const PENDING_QR_KEY = 'noire.pending_qr_order'

function isValidVnPhone(phone: string): boolean {
  const digits = phone.replace(/[\s.-]/g, '')
  return /^(0|\+84)([35789]\d{8}|2\d{8,9})$/.test(digits)
}

function remainingSeconds(expiresAt?: string): number {
  if (!expiresAt) return 0
  const diff = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)
  return Math.max(0, diff)
}

export function Checkout() {
  const {
    cart, products, loadingProducts, cartSubtotal, currentUser,
    validateDiscount, placeOrder, verifyOrderPayment, cancelPendingOrder, restoreItemsToCart, reloadCatalog, reloadMyOrders, notify,
  } = useStore()
  const [params, setParams] = useSearchParams()
  const initialPromo = params.get('promo') ?? ''
  const resumeOrderId = params.get('resumeOrder') ?? ''

  const [promoInput, setPromoInput] = useState(initialPromo)
  const [appliedPromo, setAppliedPromo] = useState(initialPromo)
  const [discountAmount, setDiscountAmount] = useState(0)
  const [promoError, setPromoError] = useState('')
  const [checkingPromo, setCheckingPromo] = useState(false)

  const [fullName, setFullName] = useState(currentUser?.fullName ?? '')
  const [email, setEmail] = useState(currentUser?.email ?? '')
  const [phone, setPhone] = useState(currentUser?.phone ?? '')
  const [street, setStreet] = useState(currentUser?.address ?? '')
  const [ward, setWard] = useState('')
  const [district, setDistrict] = useState('')
  const [city, setCity] = useState<string>(
    currentUser?.city && (VN_PROVINCES as readonly string[]).includes(currentUser.city) ? currentUser.city : 'Quảng Ngãi',
  )
  const [deliverySlot, setDeliverySlot] = useState('Sáng (08:30 – 12:00)')
  const [giftWrap, setGiftWrap] = useState(true)

  const [paymentMethod, setPaymentMethod] = useState<Order['paymentMethod']>('BankTransfer')
  const [gatewayConfig, setGatewayConfig] = useState<{
    vnpayMode: 'live' | 'sandbox'
    momoMode: 'live' | 'sandbox'
    vietQrMode: 'live' | 'sandbox'
    bankWebhookEnabled: boolean
  }>({ vnpayMode: 'sandbox', momoMode: 'sandbox', vietQrMode: 'sandbox', bankWebhookEnabled: false })
  const [processingGateway, setProcessingGateway] = useState(false)

  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [verifyingQr, setVerifyingQr] = useState(false)
  const [cancellingQr, setCancellingQr] = useState(false)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [activeOrder, setActiveOrder] = useState<Order | null>(null)
  const [paymentToken, setPaymentToken] = useState<string | undefined>(undefined)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [shippingQuote, setShippingQuote] = useState<ShippingQuote | null>(null)

  const resolvedRows = cart
    .map((item) => ({ item, prod: products.find((p) => p.id === item.productId) }))
    .filter((r): r is { item: (typeof cart)[number]; prod: NonNullable<(typeof products)[number]> } => Boolean(r.prod))
  const totalCartItems = resolvedRows.reduce((s, r) => s + r.item.quantity, 0)

  // Load live vs sandbox payment gateway status
  useEffect(() => {
    apiRequest<{
      vnpayMode: 'live' | 'sandbox'
      momoMode: 'live' | 'sandbox'
      vietQrMode: 'live' | 'sandbox'
      bankWebhookEnabled: boolean
    }>('/api/payments/config')
      .then(setGatewayConfig)
      .catch(() => { /* keep defaults */ })
  }, [])

  // Handle VNPay / MoMo redirect return URL (?gatewayResult=...&orderId=...&token=...)
  useEffect(() => {
    const gwResult = params.get('gatewayResult')
    const gwOrderId = params.get('orderId')
    const gwToken = params.get('token') ?? undefined
    if (!gwResult) return
    if (gwOrderId) {
      const headers: Record<string, string> = {}
      if (gwToken) headers['X-Payment-Token'] = gwToken
      apiRequest<Order>(`/api/orders/${encodeURIComponent(gwOrderId)}`, { headers })
        .then((ord) => {
          setActiveOrder(ord)
          setPaymentToken(gwToken ?? ord.paymentToken)
          void Promise.all([reloadCatalog(), reloadMyOrders()])
          if (gwResult === 'success') notify(`Thanh toán thành công cho đơn ${ord.code}!`, 'gold')
          else notify('Giao dịch qua cổng thanh toán chưa hoàn tất. Bạn có thể thử lại hoặc huỷ đơn.', 'error')
        })
        .catch(() => notify('Không thể tải kết quả giao dịch thanh toán.', 'error'))
    } else if (gwResult !== 'success') {
      notify('Xác thực phản hồi cổng thanh toán không hợp lệ.', 'error')
    }
    const next = new URLSearchParams(params)
    next.delete('gatewayResult')
    next.delete('orderId')
    next.delete('token')
    setParams(next, { replace: true })
  }, [])

  // Fetch live address-based shipping quote from server (GHN / GHTK / Quảng Ngãi zone matrix)
  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      apiRequest<ShippingQuote>('/api/shipping/quote', {
        method: 'POST',
        body: JSON.stringify({
          city,
          district: district.trim() || street.trim(),
          subtotal: cartSubtotal,
          itemCount: Math.max(1, totalCartItems),
        }),
      })
        .then((q) => {
          if (active) setShippingQuote(q)
        })
        .catch(() => { /* keep previous or fallback quote */ })
    }, 180)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [city, district, street, cartSubtotal, totalCartItems])

  // Auto-fill checkout fields when user profile loads (smart split avoids duplicating district/ward)
  useEffect(() => {
    if (!currentUser) return
    setFullName((v) => v || currentUser.fullName)
    setEmail((v) => v || currentUser.email)
    setPhone((v) => v || currentUser.phone)
    if (currentUser.address) {
      setStreet((prev) => {
        if (prev) return prev
        const parts = currentUser.address.split(',').map((s) => s.trim()).filter(Boolean)
        if (parts.length >= 3) {
          setWard((w) => w || parts[1])
          setDistrict((d) => d || parts[2])
          return parts[0]
        }
        if (parts.length === 2) {
          setDistrict((d) => d || parts[1])
          return parts[0]
        }
        return currentUser.address
      })
    }
    if (currentUser.city && (VN_PROVINCES as readonly string[]).includes(currentUser.city)) {
      setCity(currentUser.city)
    }
  }, [currentUser])

  // Restore pending QR payment session (or ?resumeOrder=<id> from Account order history) using X-Payment-Token header
  useEffect(() => {
    const activeScope = currentUser?.id ?? 'guest'

    if (resumeOrderId) {
      apiRequest<Order>(`/api/orders/${encodeURIComponent(resumeOrderId)}`)
        .then((ord) => {
          setActiveOrder(ord)
          setPaymentToken(ord.paymentToken)
          setSecondsLeft(remainingSeconds(ord.vietQr?.expiresAt))
        })
        .catch((err) => {
          notify(err instanceof Error ? err.message : 'Không thể tải phiên thanh toán.', 'error')
          const next = new URLSearchParams(params)
          next.delete('resumeOrder')
          setParams(next, { replace: true })
        })
      return
    }

    const savedRaw = sessionStorage.getItem(PENDING_QR_KEY)
    if (!savedRaw) return
    try {
      const saved = JSON.parse(savedRaw) as { orderId: string; token?: string; scope?: string }
      if (!saved.orderId) return
      // Never restore another user's pending QR session
      if (saved.scope && saved.scope !== activeScope) {
        sessionStorage.removeItem(PENDING_QR_KEY)
        return
      }
      const headers: Record<string, string> = {}
      if (saved.token) headers['X-Payment-Token'] = saved.token
      apiRequest<Order>(`/api/orders/${encodeURIComponent(saved.orderId)}`, { headers })
        .then((ord) => {
          if (ord.paymentStatus === 'Paid') {
            sessionStorage.removeItem(PENDING_QR_KEY)
            return
          }
          if (ord.status === 'Cancelled') {
            sessionStorage.removeItem(PENDING_QR_KEY)
            setActiveOrder(ord)
            void Promise.all([reloadCatalog(), reloadMyOrders()])
            notify(`Đơn ${ord.code} đã quá hạn QR và tự động huỷ — hàng đã được hoàn kho.`, 'error')
            return
          }
          setActiveOrder(ord)
          setPaymentToken(saved.token ?? ord.paymentToken)
          setSecondsLeft(remainingSeconds(ord.vietQr?.expiresAt))
        })
        .catch(() => sessionStorage.removeItem(PENDING_QR_KEY))
    } catch {
      sessionStorage.removeItem(PENDING_QR_KEY)
    }
  }, [currentUser?.id, resumeOrderId])

  // Validate applied promo whenever appliedPromo or cartSubtotal changes
  useEffect(() => {
    if (!appliedPromo.trim()) {
      setDiscountAmount(0)
      setPromoError('')
      return
    }
    let active = true
    setCheckingPromo(true)
    validateDiscount(appliedPromo, cartSubtotal)
      .then((res) => {
        if (!active) return
        if (res.error) {
          setPromoError(res.error)
          setDiscountAmount(0)
        } else {
          setPromoError('')
          setDiscountAmount(res.amount)
        }
      })
      .catch(() => {
        if (active) {
          setPromoError('Không thể kiểm tra mã giảm giá.')
          setDiscountAmount(0)
        }
      })
      .finally(() => {
        if (active) setCheckingPromo(false)
      })
    return () => { active = false }
  }, [appliedPromo, cartSubtotal, validateDiscount])

  // Keep QR countdown synced with server expiresAt every second; auto-sync server cancellation once expired
  useEffect(() => {
    if (!activeOrder || activeOrder.paymentMethod !== 'BankTransfer' || activeOrder.paymentStatus === 'Paid' || activeOrder.status === 'Cancelled' || !activeOrder.vietQr) return
    let syncedExpiry = false
    const syncRemaining = () => {
      const rem = remainingSeconds(activeOrder.vietQr?.expiresAt)
      setSecondsLeft(rem)
      if (rem <= 0 && !syncedExpiry) {
        syncedExpiry = true
        const headers: Record<string, string> = {}
        if (paymentToken) headers['X-Payment-Token'] = paymentToken
        apiRequest<Order>(`/api/orders/${encodeURIComponent(activeOrder.id)}`, { headers })
          .then((ord) => {
            if (ord.status === 'Cancelled') {
              sessionStorage.removeItem(PENDING_QR_KEY)
              setActiveOrder(ord)
              void Promise.all([reloadCatalog(), reloadMyOrders()])
              notify(`Phiên QR đơn ${ord.code} đã hết hạn và tự động huỷ — sản phẩm đã hoàn lại kho.`, 'error')
            }
          })
          .catch(() => { /* ignore transient refresh errors */ })
      }
    }
    syncRemaining()
    const id = window.setInterval(syncRemaining, 1000)

    // In real VietQR mode, poll server every 5s so SePay/Casso webhook confirmation updates the screen automatically
    let pollId: number | null = null
    if (!activeOrder.vietQr.isSandbox) {
      pollId = window.setInterval(() => {
        const headers: Record<string, string> = {}
        if (paymentToken) headers['X-Payment-Token'] = paymentToken
        apiRequest<Order>(`/api/orders/${encodeURIComponent(activeOrder.id)}`, { headers })
          .then((ord) => {
            if (ord.paymentStatus === 'Paid' || ord.status === 'Cancelled') {
              sessionStorage.removeItem(PENDING_QR_KEY)
              setActiveOrder(ord)
              void Promise.all([reloadCatalog(), reloadMyOrders()])
              if (ord.paymentStatus === 'Paid') {
                notify(`Đã nhận chuyển khoản thành công cho đơn ${ord.code}!`, 'gold')
              }
            }
          })
          .catch(() => { /* ignore transient poll failures */ })
      }, 5000)
    }

    return () => {
      window.clearInterval(id)
      if (pollId !== null) window.clearInterval(pollId)
    }
  }, [activeOrder, paymentToken, reloadCatalog, reloadMyOrders, notify])

  const shippingFee = shippingQuote
    ? shippingQuote.fee
    : (cartSubtotal >= 2000000 || cartSubtotal === 0 ? 0 : 28000)
  const grandTotal = Math.max(0, cartSubtotal - discountAmount + shippingFee)

  function copyValue(key: string, text: string) {
    void navigator.clipboard?.writeText(text)
    setCopiedKey(key)
    notify('Đã sao chép vào bộ nhớ tạm.', 'gold')
    window.setTimeout(() => setCopiedKey(null), 1800)
  }

  async function handleApplyPromo() {
    const trimmed = promoInput.trim()
    if (!trimmed) {
      setAppliedPromo('')
      setDiscountAmount(0)
      setPromoError('')
      return
    }
    setCheckingPromo(true)
    try {
      const res = await validateDiscount(trimmed, cartSubtotal)
      if (res.error) {
        setPromoError(res.error)
        setAppliedPromo('')
        setDiscountAmount(0)
      } else if (res.discount) {
        setPromoError('')
        setAppliedPromo(res.discount.code)
        setPromoInput(res.discount.code)
        setDiscountAmount(res.amount)
      }
    } catch {
      setPromoError('Không thể kiểm tra mã ưu đãi lúc này.')
    } finally {
      setCheckingPromo(false)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    if (resolvedRows.length === 0) return

    if (!isValidVnPhone(phone)) {
      const msg = 'Số điện thoại không hợp lệ (nhập số di động hoặc máy bàn Việt Nam, ví dụ 0912345678).'
      setFormError(msg)
      notify(msg, 'error')
      return
    }

    // Synchronously validate typed promo input before submitting (prevents any race condition)
    let finalPromo = ''
    if (promoInput.trim()) {
      const check = await validateDiscount(promoInput.trim(), cartSubtotal).catch(() => ({
        discount: null,
        amount: 0,
        error: 'Không thể kiểm tra mã giảm giá.',
      }))
      if (check.error) {
        setPromoError(check.error)
        setFormError(check.error)
        notify(check.error, 'error')
        return
      }
      finalPromo = check.discount?.code ?? ''
      setAppliedPromo(finalPromo)
      setDiscountAmount(check.amount)
      setPromoError('')
    }

    // Deduplicate address parts cleanly
    const addressParts: string[] = []
    for (const part of [street.trim(), ward.trim(), district.trim()]) {
      if (!part) continue
      const normPart = part.toLowerCase()
      if (!addressParts.some((existing) => existing.toLowerCase().includes(normPart))) {
        addressParts.push(part)
      }
    }
    const fullAddress = addressParts.join(', ')

    setSubmitting(true)
    try {
      const order = await placeOrder({
        customerName: fullName.trim(),
        customerEmail: email.trim(),
        customerPhone: phone.trim(),
        address: fullAddress,
        district: district.trim(),
        city,
        paymentMethod,
        promoCode: finalPromo,
        deliverySlot,
        giftWrap,
      })

      // Live VNPay / MoMo redirect when merchant credentials are configured in .env
      if ((order.paymentMethod === 'VNPay' || order.paymentMethod === 'MoMo') && order.paymentGateway?.payUrl) {
        sessionStorage.removeItem(PENDING_QR_KEY)
        window.location.href = order.paymentGateway.payUrl
        return
      }

      setActiveOrder(order)
      setPaymentToken(order.paymentToken)
      setSecondsLeft(remainingSeconds(order.vietQr?.expiresAt))
      if (order.paymentMethod === 'BankTransfer' && order.paymentStatus !== 'Paid') {
        sessionStorage.setItem(
          PENDING_QR_KEY,
          JSON.stringify({ orderId: order.id, token: order.paymentToken, scope: currentUser?.id ?? 'guest' }),
        )
      } else {
        sessionStorage.removeItem(PENDING_QR_KEY)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Đặt hàng thất bại.'
      setFormError(msg)
      notify(msg, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSandboxGateway(result: 'success' | 'cancel') {
    if (!activeOrder) return
    setProcessingGateway(true)
    const itemsToRestore = activeOrder.items.map((it) => ({
      productId: it.productId,
      size: it.size,
      color: it.color,
      image: it.image,
      quantity: it.quantity,
    }))
    try {
      const headers: Record<string, string> = {}
      if (paymentToken) headers['X-Payment-Token'] = paymentToken
      const updated = await apiRequest<Order>('/api/payments/sandbox-complete', {
        method: 'POST',
        headers,
        body: JSON.stringify({ orderId: activeOrder.id, result }),
      })
      await Promise.all([reloadCatalog(), reloadMyOrders()])
      if (result === 'cancel') {
        restoreItemsToCart(itemsToRestore)
        setActiveOrder(null)
        setPaymentToken(undefined)
        notify(`Đã huỷ giao dịch ${activeOrder.paymentMethod}, hoàn tồn kho và khôi phục giỏ hàng.`, 'gold')
      } else {
        setActiveOrder(updated)
        notify(`Thanh toán ${activeOrder.paymentMethod} thành công! Mã GD ${updated.transactionId ?? ''}.`, 'gold')
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể xử lý giao dịch cổng thanh toán.', 'error')
    } finally {
      setProcessingGateway(false)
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

  async function handleCancelPendingQr(restoreCart: boolean) {
    if (!activeOrder) return
    setCancellingQr(true)
    const itemsToRestore = activeOrder.items.map((it) => ({
      productId: it.productId,
      size: it.size,
      color: it.color,
      image: it.image,
      quantity: it.quantity,
    }))
    try {
      await cancelPendingOrder(activeOrder.id, paymentToken)
      sessionStorage.removeItem(PENDING_QR_KEY)
      if (restoreCart && itemsToRestore.length > 0) {
        restoreItemsToCart(itemsToRestore)
      }
      setActiveOrder(null)
      setPaymentToken(undefined)
      const next = new URLSearchParams(params)
      next.delete('resumeOrder')
      setParams(next, { replace: true })
      notify(
        restoreCart
          ? 'Đã huỷ phiên QR, hoàn tồn kho và khôi phục lại giỏ hàng để bạn chọn lại.'
          : 'Đã huỷ đơn hàng chờ thanh toán và hoàn tồn kho.',
        'gold',
      )
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể huỷ phiên thanh toán.', 'error')
    } finally {
      setCancellingQr(false)
    }
  }

  // Step 2A: QR Payment Gate (persists across reload + enforces 15m expiry + allows cancelling & restoring cart)
  if (activeOrder && activeOrder.paymentMethod === 'BankTransfer' && activeOrder.paymentStatus === 'Unpaid' && activeOrder.status !== 'Cancelled' && activeOrder.vietQr) {
    const qr = activeOrder.vietQr
    const expired = secondsLeft <= 0
    const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
    const ss = String(secondsLeft % 60).padStart(2, '0')

    return (
      <div className="page-offset" style={{ paddingBottom: 88 }}>
        <div className="container" style={{ maxWidth: 880 }}>
          <div className="panel-box" style={{ padding: '32px 26px' }}>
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

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 290px) 1fr', gap: 28, alignItems: 'center' }} className="qr-pay-grid">
              <div style={{ background: '#ffffff', padding: 14, borderRadius: 14, border: '1px solid var(--line-strong)', textAlign: 'center' }}>
                <img
                  src={qr.qrUrl}
                  alt={`Mã QR thanh toán đơn ${activeOrder.code}`}
                  style={{ width: '100%', height: 'auto', borderRadius: 10, margin: '0 auto', opacity: expired ? 0.35 : 1 }}
                />
              </div>

              <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
                <div style={{ padding: 18, borderRadius: 12, background: 'var(--ivory-soft)', border: '1px solid var(--line)', display: 'grid', gap: 12 }}>
                  <div>
                    <div className="muted" style={{ fontSize: 12 }}>Đơn vị thụ hưởng</div>
                    <strong>{qr.bankName}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0 }}>
                      <div className="muted" style={{ fontSize: 12 }}>Mã tài khoản</div>
                      <strong className="num" style={{ fontSize: 15, wordBreak: 'break-all' }}>{qr.accountNo}</strong>
                    </div>
                    <button type="button" className="btn-lux outline sm" onClick={() => copyValue('acc', qr.accountNo)}>
                      {copiedKey === 'acc' ? <Check size={13} /> : <Copy size={13} />} Sao chép
                    </button>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div>
                      <div className="muted" style={{ fontSize: 12 }}>Số tiền</div>
                      <strong className="num" style={{ fontSize: 18, color: 'var(--champagne-dark)' }}>{formatVnd(qr.amount)}</strong>
                    </div>
                    <button type="button" className="btn-lux outline sm" onClick={() => copyValue('amt', String(qr.amount))}>
                      {copiedKey === 'amt' ? <Check size={13} /> : <Copy size={13} />} Sao chép
                    </button>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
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
                    className="btn-lux full"
                    disabled={cancellingQr}
                    onClick={() => void handleCancelPendingQr(true)}
                  >
                    {cancellingQr ? 'Đang hoàn giỏ hàng…' : 'Phiên hết hạn — Huỷ đơn & khôi phục giỏ hàng'}
                  </button>
                ) : (
                  <>
                    {qr.isSandbox ? (
                      <button type="button" className="btn-lux full" disabled={verifyingQr || expired} onClick={() => void handleVerifyQr()}>
                        <CheckCircle2 size={16} />
                        {verifyingQr ? 'Đang xác nhận giao dịch…' : 'Mô phỏng xác nhận đã thanh toán (Demo)'}
                      </button>
                    ) : (
                      <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--ivory-soft)', border: '1px solid var(--line)', fontSize: 13, color: 'var(--stone)', lineHeight: 1.6 }}>
                        Sau khi chuyển khoản đúng số tiền và nội dung <strong>{qr.transferMemo}</strong>, cửa hàng sẽ đối soát ngân hàng và cập nhật trạng thái đơn hàng của bạn.
                      </div>
                    )}
                    <button
                      type="button"
                      className="btn-lux outline full sm"
                      disabled={cancellingQr}
                      onClick={() => void handleCancelPendingQr(true)}
                    >
                      <XCircle size={14} /> {cancellingQr ? 'Đang huỷ…' : 'Huỷ phiên QR & chọn phương thức khác'}
                    </button>
                  </>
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

  // Step 2A-Gateway: VNPay / MoMo Sandbox Payment Gate (when live merchant keys aren't configured yet)
  if (
    activeOrder &&
    (activeOrder.paymentMethod === 'VNPay' || activeOrder.paymentMethod === 'MoMo') &&
    activeOrder.paymentStatus === 'Unpaid' &&
    activeOrder.status !== 'Cancelled'
  ) {
    const isMoMo = activeOrder.paymentMethod === 'MoMo'
    return (
      <div className="page-offset" style={{ paddingBottom: 88 }}>
        <div className="container" style={{ maxWidth: 660 }}>
          <div className="panel-box" style={{ padding: '34px 26px', display: 'grid', gap: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderRadius: 10, background: 'rgba(180,154,112,0.16)', fontSize: 13 }}>
              <AlertCircle size={18} color="#785f36" style={{ flexShrink: 0 }} />
              <span>
                <strong>Cổng {activeOrder.paymentMethod} (Sandbox):</strong> Chưa cấu hình khóa merchant thật trong <code>.env</code> nên bạn có thể mô phỏng xác nhận hoặc huỷ giao dịch an toàn tại đây.
              </span>
            </div>

            <div>
              <span className="eyebrow">Cổng thanh toán {activeOrder.paymentMethod}</span>
              <h1 className="serif" style={{ fontSize: 30, margin: '6px 0 4px' }}>Đơn hàng {activeOrder.code}</h1>
              <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
                {isMoMo
                  ? 'Thanh toán qua Ví MoMo / QR MoMo đa ngân hàng.'
                  : 'Thanh toán qua cổng VNPay (VNPAY-QR, thẻ ATM nội địa, Visa / Mastercard).'}
              </p>
            </div>

            <div style={{ padding: 18, borderRadius: 12, background: 'var(--ivory-soft)', border: '1px solid var(--line)', display: 'grid', gap: 8, fontSize: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="muted">Khách hàng</span>
                <strong>{activeOrder.customerName}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="muted">Số tiền thanh toán</span>
                <strong className="num" style={{ fontSize: 19, color: 'var(--champagne-dark)' }}>{formatVnd(activeOrder.total)}</strong>
              </div>
            </div>

            <div style={{ display: 'grid', gap: 10 }}>
              <button
                type="button"
                className="btn-lux full"
                disabled={processingGateway}
                onClick={() => void handleSandboxGateway('success')}
              >
                <CheckCircle2 size={16} /> {processingGateway ? 'Đang xác thực…' : `Xác nhận thanh toán ${activeOrder.paymentMethod} thành công (Sandbox)`}
              </button>
              <button
                type="button"
                className="btn-lux outline full sm"
                disabled={processingGateway}
                onClick={() => void handleSandboxGateway('cancel')}
              >
                <XCircle size={14} /> Huỷ giao dịch &amp; khôi phục giỏ hàng
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Step 2A-Cancelled: Auto-expired QR or Cancelled Order Screen
  if (activeOrder && activeOrder.status === 'Cancelled') {
    const itemsToRestore = activeOrder.items.map((it) => ({
      productId: it.productId,
      size: it.size,
      color: it.color,
      image: it.image,
      quantity: it.quantity,
    }))
    return (
      <div className="page-offset" style={{ paddingBottom: 88 }}>
        <div className="container" style={{ maxWidth: 640 }}>
          <div className="panel-box" style={{ padding: '40px 28px', textAlign: 'center' }}>
            <XCircle size={46} color="#991b1b" strokeWidth={1.5} style={{ margin: '0 auto 14px' }} />
            <span className="eyebrow">Phiên thanh toán đã kết thúc</span>
            <h1 className="serif" style={{ fontSize: 32, margin: '8px 0 10px' }}>Đơn {activeOrder.code} đã tự động huỷ</h1>
            <p className="muted" style={{ margin: '0 auto 24px', maxWidth: 480, lineHeight: 1.7 }}>
              {activeOrder.paymentMethod === 'BankTransfer'
                ? 'Phiên thanh toán QR đã quá thời hạn 15 phút chưa hoàn tất nên hệ thống đã tự động huỷ đơn và hoàn lại toàn bộ sản phẩm vào kho.'
                : 'Đơn hàng này đã được huỷ và hoàn lại toàn bộ tồn kho.'}
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-lux"
                onClick={() => {
                  if (itemsToRestore.length > 0) restoreItemsToCart(itemsToRestore)
                  setActiveOrder(null)
                  setPaymentToken(undefined)
                  const next = new URLSearchParams(params)
                  next.delete('resumeOrder')
                  setParams(next, { replace: true })
                  notify('Đã khôi phục sản phẩm vào giỏ hàng để bạn đặt lại.', 'gold')
                }}
              >
                Khôi phục giỏ hàng &amp; đặt lại
              </button>
              <Link to="/shop" className="btn-lux outline">Quay lại cửa hàng</Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Step 2B: Confirmed Order & Detailed E-Receipt
  if (activeOrder) {
    const isDemoTxn = Boolean(activeOrder.transactionId?.startsWith('DEMO-'))
    return (
      <div className="page-offset" style={{ paddingBottom: 88 }}>
        <div className="container" style={{ maxWidth: 680 }}>
          <div className="panel-box" style={{ padding: '40px 28px' }}>
            <div style={{ textAlign: 'center', marginBottom: 24 }}>
              <CheckCircle2 size={46} color="#785f36" strokeWidth={1.5} style={{ margin: '0 auto 14px' }} />
              <span className="eyebrow">Biên lai điện tử · NOIRÉ</span>
              <h1 className="serif" style={{ fontSize: 34, margin: '8px 0 10px' }}>
                {activeOrder.paymentStatus === 'Paid' ? 'Thanh toán thành công' : 'Đặt hàng thành công'}
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Cảm ơn quý khách <strong>{activeOrder.customerName}</strong>. Bạn có thể dùng mã đơn <strong>{activeOrder.code}</strong> để tra cứu bất cứ lúc nào.
              </p>
            </div>

            {isDemoTxn && (
              <div style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(180,154,112,0.16)', fontSize: 12.5, color: 'var(--charcoal)', marginBottom: 18 }}>
                Giao dịch được xử lý ở <strong>chế độ thử nghiệm (Demo)</strong> — không phát sinh trừ tiền thật.
              </div>
            )}

            <div style={{ padding: 20, borderRadius: 12, background: 'var(--ivory-soft)', border: '1px solid var(--line)', display: 'grid', gap: 10, fontSize: 13.5, marginBottom: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><span className="muted">Mã đơn hàng</span><strong className="num">{activeOrder.code}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
                <span className="muted">Trạng thái thanh toán</span>
                <span className={`status-pill${activeOrder.paymentStatus === 'Paid' ? ' green' : ' gold'}`}>
                  {activeOrder.paymentStatus === 'Paid'
                    ? isDemoTxn ? 'Đã thanh toán (Demo)' : 'Đã thanh toán'
                    : 'Thanh toán khi nhận hàng (COD)'}
                </span>
              </div>
              {activeOrder.transactionId && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><span className="muted">Mã giao dịch</span><strong className="num">{activeOrder.transactionId}</strong></div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><span className="muted">Khung giờ giao dự kiến</span><strong>{activeOrder.deliverySlot}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, textAlign: 'right' }}><span className="muted" style={{ flexShrink: 0 }}>Địa chỉ giao nhận</span><strong>{activeOrder.address}, {activeOrder.city}</strong></div>
            </div>

            <div style={{ padding: 20, borderRadius: 12, border: '1px solid var(--line)', display: 'grid', gap: 10, fontSize: 13.5, marginBottom: 26 }}>
              <div className="eyebrow" style={{ color: 'var(--stone)', marginBottom: 2 }}>Sản phẩm đã đặt ({activeOrder.items.length})</div>
              {activeOrder.items.map((it, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <span>{it.name} <span className="muted">(Cỡ {it.size} · {it.color}) × {it.quantity}</span></span>
                  <strong className="num" style={{ flexShrink: 0 }}>{formatVnd(it.price * it.quantity)}</strong>
                </div>
              ))}
              <div style={{ paddingTop: 10, borderTop: '1px solid var(--line)', display: 'grid', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="muted">Tạm tính</span>
                  <span className="num">{formatVnd(activeOrder.subtotal)}</span>
                </div>
                {activeOrder.discountAmount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--champagne-dark)' }}>
                    <span>Ưu đãi {activeOrder.promoCode ? `(${activeOrder.promoCode})` : ''}</span>
                    <span className="num">-{formatVnd(activeOrder.discountAmount)}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="muted">Phí vận chuyển</span>
                  <span className="num">{activeOrder.shippingFee === 0 ? 'Miễn phí' : formatVnd(activeOrder.shippingFee)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid var(--line)', fontSize: 16, fontWeight: 600 }}>
                  <span>Tổng thanh toán</span>
                  <strong className="num">{formatVnd(activeOrder.total)}</strong>
                </div>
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

        {loadingProducts && cart.length > 0 && resolvedRows.length === 0 ? (
          <div className="panel-box" style={{ textAlign: 'center', padding: '64px 24px' }}>
            <p className="muted" style={{ margin: 0 }}>Đang đồng bộ thông tin đơn hàng…</p>
          </div>
        ) : resolvedRows.length === 0 ? (
          <div className="panel-box" style={{ textAlign: 'center', padding: '64px 24px' }}>
            <p className="muted" style={{ marginBottom: 20 }}>Giỏ hàng đang trống. Vui lòng chọn trang phục trước khi thanh toán.</p>
            <Link to="/shop" className="btn-lux">Quay lại cửa hàng</Link>
          </div>
        ) : (
          <form className="two-col" onSubmit={(e) => void handleSubmit(e)}>
            <div className="panel-box" style={{ minWidth: 0 }}>
              {formError && (
                <div role="alert" style={{ padding: '12px 14px', borderRadius: 8, background: 'rgba(185,28,28,0.08)', color: '#991b1b', fontSize: 13, marginBottom: 20 }}>
                  {formError}
                </div>
              )}

              <h3 className="serif" style={{ fontSize: 22, margin: '0 0 20px' }}>1. Thông tin giao nhận</h3>
              <div className="form-2">
                <div className="field-lux">
                  <label htmlFor="ck-name">Họ và tên người nhận *</label>
                  <input id="ck-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Nguyễn Hoàng Nam" />
                </div>
                <div className="field-lux">
                  <label htmlFor="ck-phone">Số điện thoại *</label>
                  <input id="ck-phone" type="tel" inputMode="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0912345678" />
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
                  <input id="ck-district" required value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="TP. Quảng Ngãi / Quận 1" />
                </div>
              </div>
              <div className="form-2">
                <div className="field-lux">
                  <label htmlFor="ck-ward">Phường / Xã *</label>
                  <input id="ck-ward" required value={ward} onChange={(e) => setWard(e.target.value)} placeholder="Phường Lê Hồng Phong" />
                </div>
                <div className="field-lux">
                  <label htmlFor="ck-street">Số nhà, tên đường *</label>
                  <input id="ck-street" required value={street} onChange={(e) => setStreet(e.target.value)} placeholder="128 Quang Trung" />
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
                  <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, cursor: 'pointer', fontSize: 13, color: 'var(--charcoal)', letterSpacing: 0, textTransform: 'none' }}>
                    <input type="checkbox" checked={giftWrap} onChange={(e) => setGiftWrap(e.target.checked)} style={{ width: 16, height: 16, flexShrink: 0 }} />
                    <Gift size={15} color="#785f36" style={{ flexShrink: 0 }} /> Hộp cứng &amp; túi vải bảo quản (Miễn phí)
                  </label>
                </div>
              </div>

              <h3 className="serif" style={{ fontSize: 22, margin: '26px 0 14px' }}>2. Phương thức thanh toán</h3>
              <div style={{ display: 'grid', gap: 12 }}>
                {([
                  [
                    'BankTransfer',
                    gatewayConfig.vietQrMode === 'live'
                      ? `Chuyển khoản VietQR${gatewayConfig.bankWebhookEnabled ? ' (Tự xác nhận SePay / Casso)' : ''}`
                      : 'Chuyển khoản QR (Chế độ mô phỏng Sandbox)',
                    QrCode,
                  ],
                  [
                    'VNPay',
                    `Cổng thanh toán VNPay — ATM / VNPAY-QR / Visa (${gatewayConfig.vnpayMode === 'live' ? 'Trực tuyến' : 'Sandbox'})`,
                    CreditCard,
                  ],
                  [
                    'MoMo',
                    `Ví điện tử MoMo — QR / Liên kết ngân hàng (${gatewayConfig.momoMode === 'live' ? 'Trực tuyến' : 'Sandbox'})`,
                    Smartphone,
                  ],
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
                    <input type="radio" name="payment" checked={paymentMethod === key} onChange={() => { setPaymentMethod(key); setFormError('') }} />
                    <IconComp size={18} color="#785f36" style={{ flexShrink: 0 }} />
                    <span style={{ fontWeight: paymentMethod === key ? 600 : 400 }}>{label}</span>
                  </label>
                ))}
              </div>

              {paymentMethod === 'BankTransfer' && (
                <div style={{ marginTop: 14, padding: 16, borderRadius: 12, background: 'var(--ivory-soft)', border: '1px dashed var(--champagne)', display: 'flex', gap: 12, alignItems: 'center' }}>
                  <QrCode size={28} color="#785f36" style={{ flexShrink: 0 }} />
                  <div style={{ fontSize: 13, color: 'var(--stone)', lineHeight: 1.6 }}>
                    {gatewayConfig.vietQrMode === 'live'
                      ? <>Hệ thống sẽ tạo mã VietQR chuẩn cho số tiền <strong>{formatVnd(grandTotal)}</strong> (giữ kho 15 phút). Chuyển khoản đúng nội dung để hệ thống tự đối soát.</>
                      : <>Hệ thống sẽ tạo mã QR mô phỏng với số tiền <strong>{formatVnd(grandTotal)}</strong> (hiệu lực 15 phút). Không phát sinh chuyển tiền thật.</>}
                  </div>
                </div>
              )}

              {(paymentMethod === 'VNPay' || paymentMethod === 'MoMo') && (
                <div style={{ marginTop: 14, padding: 16, borderRadius: 12, background: 'var(--ivory-soft)', border: '1px dashed var(--champagne)', display: 'flex', gap: 12, alignItems: 'center' }}>
                  {paymentMethod === 'MoMo' ? <Smartphone size={26} color="#785f36" style={{ flexShrink: 0 }} /> : <CreditCard size={26} color="#785f36" style={{ flexShrink: 0 }} />}
                  <div style={{ fontSize: 13, color: 'var(--stone)', lineHeight: 1.6 }}>
                    {(paymentMethod === 'VNPay' ? gatewayConfig.vnpayMode : gatewayConfig.momoMode) === 'live'
                      ? <>Bạn sẽ được chuyển hướng an toàn sang cổng thanh toán chính thức của <strong>{paymentMethod}</strong> (ký số bảo mật HMAC) để thanh toán <strong>{formatVnd(grandTotal)}</strong>.</>
                      : <>Đang chạy chế độ <strong>{paymentMethod} Sandbox</strong> (chưa cấu hình khóa merchant trong <code>.env</code>). Không phát sinh trừ tiền thật.</>}
                  </div>
                </div>
              )}
            </div>

            <div className="panel-box" style={{ display: 'grid', gap: 18, minWidth: 0 }}>
              <h3 className="serif" style={{ fontSize: 22, margin: 0 }}>Đơn hàng ({resolvedRows.reduce((s, r) => s + r.item.quantity, 0)})</h3>
              <div style={{ display: 'grid', gap: 12 }}>
                {resolvedRows.map(({ item, prod: p }) => (
                  <div key={item.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', fontSize: 13.5 }}>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
                      {item.image || p.images[0] ? (
                        <img src={item.image || p.images[0]} alt={p.name} style={{ width: 48, height: 62, objectFit: 'cover', borderRadius: 6, flexShrink: 0 }} />
                      ) : (
                        <MediaPlaceholder compact style={{ width: 48, height: 62, flexShrink: 0 }} />
                      )}
                      <div style={{ minWidth: 0 }}>
                        <strong>{p.name}</strong>
                        <div className="muted" style={{ fontSize: 12.5 }}>{item.color} · Cỡ {item.size} × {item.quantity}</div>
                      </div>
                    </div>
                    <span className="num" style={{ flexShrink: 0 }}>{formatVnd(p.price * item.quantity)}</span>
                  </div>
                ))}
              </div>

              <div className="field-lux" style={{ marginBottom: 0 }}>
                <label htmlFor="ck-promo">Mã giảm giá</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    id="ck-promo"
                    value={promoInput}
                    onChange={(e) => {
                      setPromoInput(e.target.value)
                      if (!e.target.value.trim()) {
                        setAppliedPromo('')
                        setDiscountAmount(0)
                        setPromoError('')
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        void handleApplyPromo()
                      }
                    }}
                    placeholder="Nhập mã ưu đãi..."
                    style={{ flex: 1, minWidth: 0 }}
                  />
                  <button
                    type="button"
                    className="btn-lux sm"
                    disabled={checkingPromo}
                    style={{ height: 44, whiteSpace: 'nowrap', flexShrink: 0 }}
                    onClick={() => void handleApplyPromo()}
                  >
                    <Tag size={13} /> {checkingPromo ? '…' : 'Áp dụng'}
                  </button>
                </div>
                {promoError && <div style={{ fontSize: 12.5, color: '#991b1b', marginTop: 4 }}>{promoError}</div>}
                {discountAmount > 0 && !promoError && (
                  <div style={{ fontSize: 12.5, color: '#166534', marginTop: 4 }}>Áp dụng mã {appliedPromo} giảm {formatVnd(discountAmount)}.</div>
                )}
              </div>

              <div style={{ display: 'grid', gap: 8, paddingTop: 14, borderTop: '1px solid var(--line)', fontSize: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="muted">Tạm tính</span>
                  <span className="num">{formatVnd(cartSubtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--champagne-dark)' }}>
                    <span>Ưu đãi ({appliedPromo})</span>
                    <span className="num">-{formatVnd(discountAmount)}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div>
                    <span className="muted">Vận chuyển</span>
                    {shippingQuote && (
                      <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                        {shippingQuote.carrier} · {shippingQuote.estimatedDays}
                      </div>
                    )}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="num">{shippingFee === 0 ? 'Miễn phí' : formatVnd(shippingFee)}</span>
                    {shippingQuote && shippingQuote.freeShipApplied && shippingQuote.baseFee > 0 && (
                      <div className="muted num" style={{ fontSize: 11, textDecoration: 'line-through' }}>
                        {formatVnd(shippingQuote.baseFee)}
                      </div>
                    )}
                  </div>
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
                    : paymentMethod === 'VNPay'
                      ? `Thanh toán ${formatVnd(grandTotal)} qua VNPay`
                      : paymentMethod === 'MoMo'
                        ? `Thanh toán ${formatVnd(grandTotal)} qua Ví MoMo`
                        : 'Xác nhận đặt hàng COD'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
