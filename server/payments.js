import crypto from 'node:crypto'

function formatVnPayDate(date) {
  // VNPay expects GMT+7 YYYYMMDDHHmmss
  const utcMs = date.getTime() + 7 * 60 * 60 * 1000
  const d = new Date(utcMs)
  const pad = (n) => String(n).padStart(2, '0')
  return (
    d.getUTCFullYear() +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    pad(d.getUTCHours()) +
    pad(d.getUTCMinutes()) +
    pad(d.getUTCSeconds())
  )
}

function safeHexEqual(a, b) {
  const bufA = Buffer.from(String(a || '').toLowerCase(), 'utf8')
  const bufB = Buffer.from(String(b || '').toLowerCase(), 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function isVnPayConfigured() {
  return Boolean(process.env.VNPAY_TMN_CODE?.trim() && process.env.VNPAY_HASH_SECRET?.trim())
}

export function isMoMoConfigured() {
  return Boolean(
    process.env.MOMO_PARTNER_CODE?.trim() &&
    process.env.MOMO_ACCESS_KEY?.trim() &&
    process.env.MOMO_SECRET_KEY?.trim(),
  )
}

export function buildVnPayQueryString(params) {
  const sortedKeys = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
    .sort()
  return sortedKeys
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(params[k])).replace(/%20/g, '+')}`)
    .join('&')
}

export function signVnPayParams(params, hashSecret) {
  const signData = buildVnPayQueryString(params)
  return crypto.createHmac('sha512', hashSecret).update(Buffer.from(signData, 'utf8')).digest('hex')
}

export function buildVnPaySession({ order, clientIp = '127.0.0.1' }) {
  if (!isVnPayConfigured()) {
    return {
      provider: 'VNPay',
      mode: 'sandbox',
      payUrl: null,
      note: 'Chưa cấu hình VNPAY_TMN_CODE / VNPAY_HASH_SECRET trong .env — đang dùng cổng mô phỏng Sandbox an toàn.',
    }
  }

  const tmnCode = process.env.VNPAY_TMN_CODE.trim()
  const hashSecret = process.env.VNPAY_HASH_SECRET.trim()
  const gatewayUrl = (process.env.VNPAY_URL || 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html').trim()
  const apiBase = (process.env.API_PUBLIC_URL || 'http://localhost:4000').replace(/\/$/, '')
  const returnUrl = (process.env.VNPAY_RETURN_URL || `${apiBase}/api/payments/vnpay-return`).trim()

  const now = new Date()
  const expire = new Date(now.getTime() + 15 * 60 * 1000)
  const ip = String(clientIp || '127.0.0.1').replace(/^::ffff:/, '').slice(0, 45) || '127.0.0.1'

  const vnpParams = {
    vnp_Version: '2.1.0',
    vnp_Command: 'pay',
    vnp_TmnCode: tmnCode,
    vnp_Amount: Math.round(order.total) * 100,
    vnp_CurrCode: 'VND',
    vnp_TxnRef: order.code,
    vnp_OrderInfo: `Thanh toan don hang NOIRE ${order.code}`,
    vnp_OrderType: 'fashion',
    vnp_Locale: 'vn',
    vnp_ReturnUrl: returnUrl,
    vnp_IpAddr: ip,
    vnp_CreateDate: formatVnPayDate(now),
    vnp_ExpireDate: formatVnPayDate(expire),
  }

  const secureHash = signVnPayParams(vnpParams, hashSecret)
  const payUrl = `${gatewayUrl}?${buildVnPayQueryString(vnpParams)}&vnp_SecureHash=${secureHash}`
  return {
    provider: 'VNPay',
    mode: 'live',
    payUrl,
  }
}

export function verifyVnPayCallback(rawQuery) {
  const hashSecret = process.env.VNPAY_HASH_SECRET?.trim()
  if (!hashSecret) {
    return { valid: false, reason: 'not_configured' }
  }
  const receivedHash = String(rawQuery?.vnp_SecureHash || '')
  if (!receivedHash) return { valid: false, reason: 'missing_signature' }

  const filtered = {}
  for (const [k, v] of Object.entries(rawQuery || {})) {
    if (k === 'vnp_SecureHash' || k === 'vnp_SecureHashType') continue
    if (v !== undefined && v !== null && v !== '') filtered[k] = String(v)
  }
  const expectedHash = signVnPayParams(filtered, hashSecret)
  if (!safeHexEqual(receivedHash, expectedHash)) {
    return { valid: false, reason: 'invalid_signature' }
  }

  return {
    valid: true,
    responseCode: String(rawQuery.vnp_ResponseCode || ''),
    transactionStatus: String(rawQuery.vnp_TransactionStatus || rawQuery.vnp_ResponseCode || ''),
    orderCode: String(rawQuery.vnp_TxnRef || '').trim(),
    amount: Math.round(Number(rawQuery.vnp_Amount || 0) / 100),
    transactionNo: String(rawQuery.vnp_TransactionNo || rawQuery.vnp_BankTranNo || '').trim(),
  }
}

export function signMoMoRaw(rawSignature, secretKey) {
  return crypto.createHmac('sha256', secretKey).update(rawSignature).digest('hex')
}

export async function buildMoMoSession({ order }) {
  if (!isMoMoConfigured()) {
    return {
      provider: 'MoMo',
      mode: 'sandbox',
      payUrl: null,
      note: 'Chưa cấu hình MOMO_PARTNER_CODE / MOMO_ACCESS_KEY / MOMO_SECRET_KEY trong .env — đang dùng cổng mô phỏng Sandbox an toàn.',
    }
  }

  const partnerCode = process.env.MOMO_PARTNER_CODE.trim()
  const accessKey = process.env.MOMO_ACCESS_KEY.trim()
  const secretKey = process.env.MOMO_SECRET_KEY.trim()
  const endpoint = (process.env.MOMO_ENDPOINT || 'https://test-payment.momo.vn/v2/gateway/api/create').trim()
  const apiBase = (process.env.API_PUBLIC_URL || 'http://localhost:4000').replace(/\/$/, '')
  const redirectUrl = (process.env.MOMO_RETURN_URL || `${apiBase}/api/payments/momo-return`).trim()
  const ipnUrl = (process.env.MOMO_IPN_URL || `${apiBase}/api/payments/momo-ipn`).trim()

  const requestId = `${order.code}-${Date.now()}`
  const orderId = order.code
  const orderInfo = `Thanh toan don hang NOIRE ${order.code}`
  const amount = String(Math.round(order.total))
  const requestType = 'payWithMethod'
  const extraData = ''

  const rawSignature = [
    `accessKey=${accessKey}`,
    `amount=${amount}`,
    `extraData=${extraData}`,
    `ipnUrl=${ipnUrl}`,
    `orderId=${orderId}`,
    `orderInfo=${orderInfo}`,
    `partnerCode=${partnerCode}`,
    `redirectUrl=${redirectUrl}`,
    `requestId=${requestId}`,
    `requestType=${requestType}`,
  ].join('&')

  const signature = signMoMoRaw(rawSignature, secretKey)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 6000)

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        partnerCode,
        partnerName: "NOIRÉ Men's Atelier",
        storeId: 'NOIRE_QN',
        requestId,
        amount: Number(amount),
        orderId,
        orderInfo,
        redirectUrl,
        ipnUrl,
        lang: 'vi',
        requestType,
        autoCapture: true,
        extraData,
        signature,
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data?.payUrl) {
      return {
        provider: 'MoMo',
        mode: 'live',
        payUrl: data.payUrl,
      }
    }
    return {
      provider: 'MoMo',
      mode: 'sandbox',
      payUrl: null,
      note: data?.message || 'Không thể khởi tạo phiên MoMo trực tuyến — tạm chuyển sang chế độ Sandbox.',
    }
  } catch {
    return {
      provider: 'MoMo',
      mode: 'sandbox',
      payUrl: null,
      note: 'Kết nối tới cổng MoMo tạm gián đoạn — tạm chuyển sang chế độ Sandbox.',
    }
  } finally {
    clearTimeout(timer)
  }
}

export function verifyMoMoCallback(payload) {
  const accessKey = process.env.MOMO_ACCESS_KEY?.trim()
  const secretKey = process.env.MOMO_SECRET_KEY?.trim()
  if (!accessKey || !secretKey) {
    return { valid: false, reason: 'not_configured' }
  }
  const receivedSig = String(payload?.signature || '')
  if (!receivedSig) return { valid: false, reason: 'missing_signature' }

  const rawSignature = [
    `accessKey=${accessKey}`,
    `amount=${payload.amount ?? ''}`,
    `extraData=${payload.extraData ?? ''}`,
    `message=${payload.message ?? ''}`,
    `orderId=${payload.orderId ?? ''}`,
    `orderInfo=${payload.orderInfo ?? ''}`,
    `orderType=${payload.orderType ?? ''}`,
    `partnerCode=${payload.partnerCode ?? ''}`,
    `payType=${payload.payType ?? ''}`,
    `requestId=${payload.requestId ?? ''}`,
    `responseTime=${payload.responseTime ?? ''}`,
    `resultCode=${payload.resultCode ?? ''}`,
    `transId=${payload.transId ?? ''}`,
  ].join('&')

  const expectedSig = signMoMoRaw(rawSignature, secretKey)
  if (!safeHexEqual(receivedSig, expectedSig)) {
    return { valid: false, reason: 'invalid_signature' }
  }

  return {
    valid: true,
    resultCode: Number(payload.resultCode),
    orderCode: String(payload.orderId || '').trim(),
    amount: Math.round(Number(payload.amount || 0)),
    transId: String(payload.transId || '').trim(),
  }
}
