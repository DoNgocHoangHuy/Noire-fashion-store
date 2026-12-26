import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import cors from 'cors'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import multer from 'multer'
import { buildVietQr, db, dbPath, getJwtSecret, hydrateOrder, hydrateProduct, normalizeVi, sanitizeUser } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const uploadsDir = path.join(__dirname, 'uploads')
fs.mkdirSync(uploadsDir, { recursive: true })

const PORT = Number(process.env.PORT || 4000)
const JWT_SECRET = getJwtSecret()

const app = express()
app.use(cors({ origin: true, credentials: true }))
app.use(express.json({ limit: '4mb' }))
app.use('/uploads', express.static(uploadsDir))

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.jpg').toLowerCase()
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg'
    cb(null, `noire-${Date.now()}-${crypto.randomBytes(3).toString('hex')}${safeExt}`)
  },
})
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } })

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, email: user.email }, JWT_SECRET, { expiresIn: '7d' })
}

function getAuthUser(req) {
  const header = req.headers.authorization || ''
  if (!header.startsWith('Bearer ')) return null
  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET)
    return db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub) || null
  } catch {
    return null
  }
}

function requireAuth(req, res, next) {
  const user = getAuthUser(req)
  if (!user) return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' })
  req.user = user
  next()
}

function requireAdmin(req, res, next) {
  const user = getAuthUser(req)
  if (!user) return res.status(401).json({ error: 'Vui lòng đăng nhập tài khoản quản trị.' })
  if (user.role !== 'Admin' && user.role !== 'Staff') {
    return res.status(403).json({ error: 'Bạn không có quyền truy cập khu vực quản trị.' })
  }
  req.user = user
  next()
}

function requireAdminOnly(req, res, next) {
  const user = getAuthUser(req)
  if (!user) return res.status(401).json({ error: 'Vui lòng đăng nhập tài khoản quản trị.' })
  if (user.role !== 'Admin') {
    return res.status(403).json({ error: 'Chỉ quản trị viên cấp cao (Admin) mới có quyền thay đổi phân quyền.' })
  }
  req.user = user
  next()
}

const COLOR_GROUPS = {
  den: ['den', 'obsidian', 'midnight', 'charcoal'],
  trang: ['trang', 'kem', 'ivory', 'alabaster'],
  xanh: ['xanh', 'navy', 'cobalt', 'chambray', 'olive', 'caro'],
  be: ['be', 'camel', 'khaki', 'vang', 'cat', 'nau'],
  xam: ['xam', 'slate', 'melange'],
  do: ['do', 'bordeaux', 'ruou'],
}

function matchesColorGroup(colorName, groupKey) {
  const norm = normalizeVi(colorName)
  const keywords = COLOR_GROUPS[groupKey]
  if (!keywords) return norm.includes(normalizeVi(groupKey))
  return keywords.some((kw) => norm.includes(kw))
}

function isValidVnPhone(phone) {
  const digits = String(phone || '').replace(/[\s.-]/g, '')
  return /^(0|\+84)[35789]\d{8}$/.test(digits)
}

// ---------- Sliding-Window Rate Limiter (by IP and email) ----------
const rateBuckets = new Map()

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for']
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim()
  return req.ip || req.socket?.remoteAddress || 'unknown'
}

function hitRateLimit(bucket, key, maxAttempts, windowMs) {
  const now = Date.now()
  const fullKey = `${bucket}:${key}`
  const list = (rateBuckets.get(fullKey) || []).filter((ts) => now - ts < windowMs)
  if (list.length >= maxAttempts) {
    rateBuckets.set(fullKey, list)
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - list[0])) / 1000))
    return { blocked: true, retryAfterSec }
  }
  list.push(now)
  rateBuckets.set(fullKey, list)
  return { blocked: false, retryAfterSec: 0 }
}

function clearRateLimit(bucket, key) {
  rateBuckets.delete(`${bucket}:${key}`)
}

function isRateLimited(bucket, key, maxAttempts, windowMs) {
  const now = Date.now()
  const fullKey = `${bucket}:${key}`
  const list = (rateBuckets.get(fullKey) || []).filter((ts) => now - ts < windowMs)
  rateBuckets.set(fullKey, list)
  if (list.length >= maxAttempts) {
    return { blocked: true, retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - list[0])) / 1000)) }
  }
  return { blocked: false, retryAfterSec: 0 }
}

function safeTokenEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8')
  const bufB = Buffer.from(String(b || ''), 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

// ---------- Health ----------
app.get('/api/health', (_req, res) => {
  const products = db.prepare('SELECT COUNT(*) AS c FROM products').get().c
  res.json({ status: 'ok', products })
})

// ---------- Auth ----------
app.post('/api/auth/register', (req, res) => {
  const { fullName, email, phone = '', password } = req.body || {}
  if (!fullName || !email || !password || String(password).length < 6) {
    return res.status(400).json({ error: 'Vui lòng nhập đầy đủ họ tên, email và mật khẩu (tối thiểu 6 ký tự).' })
  }
  if (phone && !isValidVnPhone(phone)) {
    return res.status(400).json({ error: 'Số điện thoại không đúng định dạng Việt Nam (10 chữ số).' })
  }
  const normalizedEmail = String(email).trim().toLowerCase()
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail)
  if (exists) return res.status(409).json({ error: 'Email này đã được đăng ký.' })

  const id = `u-${Date.now()}`
  const hash = bcrypt.hashSync(String(password), 10)
  const createdAt = new Date().toISOString().slice(0, 10)
  db.prepare(`
    INSERT INTO users (id, full_name, email, password_hash, phone, address, city, role, tier, total_spent, created_at)
    VALUES (?, ?, ?, ?, ?, '', 'TP. Hồ Chí Minh', 'Customer', 'Member', 0, ?)
  `).run(id, String(fullName).trim(), normalizedEmail, hash, String(phone).trim(), createdAt)

  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id)
  res.status(201).json({ token: signToken(row), user: sanitizeUser(row) })
})

const AUTH_WINDOW_MS = 15 * 60 * 1000
const FORGOT_PASSWORD_UNIFORM_MSG =
  'Nếu email tồn tại trong hệ thống, mã khôi phục mật khẩu (hiệu lực 15 phút) đã được tạo.'

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {}
  if (!email || !password) return res.status(400).json({ error: 'Vui lòng nhập email và mật khẩu.' })

  const normalizedEmail = String(email).trim().toLowerCase()
  const ip = getClientIp(req)
  const ipCheck = isRateLimited('login:ip', ip, 10, AUTH_WINDOW_MS)
  const emailCheck = isRateLimited('login:email', normalizedEmail, 5, AUTH_WINDOW_MS)
  if (ipCheck.blocked || emailCheck.blocked) {
    return res.status(429).json({
      error: 'Bạn đã thử đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.',
    })
  }

  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail)
  if (!row || !bcrypt.compareSync(String(password), row.password_hash)) {
    hitRateLimit('login:ip', ip, 10, AUTH_WINDOW_MS)
    hitRateLimit('login:email', normalizedEmail, 5, AUTH_WINDOW_MS)
    return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' })
  }

  clearRateLimit('login:email', normalizedEmail)
  res.json({ token: signToken(row), user: sanitizeUser(row) })
})

app.post('/api/auth/forgot-password', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase()
  if (!email) return res.status(400).json({ error: 'Vui lòng nhập email.' })

  const ip = getClientIp(req)
  const ipLimit = hitRateLimit('forgot:ip', ip, 5, AUTH_WINDOW_MS)
  const emailLimit = hitRateLimit('forgot:email', email, 3, AUTH_WINDOW_MS)
  if (ipLimit.blocked || emailLimit.blocked) {
    return res.status(429).json({
      error: 'Bạn đã yêu cầu khôi phục mật khẩu quá nhiều lần. Vui lòng thử lại sau 15 phút.',
    })
  }

  const user = db.prepare('SELECT id, email FROM users WHERE email = ?').get(email)
  if (user) {
    const token = crypto.randomBytes(3).toString('hex').toUpperCase()
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()
    db.prepare('DELETE FROM password_resets WHERE email = ?').run(email)
    db.prepare('INSERT INTO password_resets (token, email, expires_at, attempts) VALUES (?, ?, ?, 0)').run(token, email, expiresAt)
    if (process.env.NODE_ENV !== 'production') {
      console.info(`[NOIRÉ Dev Password Reset] email=${email} code=${token} expiresAt=${expiresAt}`)
    }
  }

  // Never leak reset code or account existence in HTTP response
  res.json({ message: FORGOT_PASSWORD_UNIFORM_MSG })
})

app.post('/api/auth/reset-password', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase()
  const code = String(req.body?.code || '').trim().toUpperCase()
  const newPassword = String(req.body?.newPassword || '')
  if (!email || !code || newPassword.length < 6) {
    return res.status(400).json({ error: 'Vui lòng nhập email, mã khôi phục và mật khẩu mới (tối thiểu 6 ký tự).' })
  }

  const ip = getClientIp(req)
  const ipLimit = hitRateLimit('reset:ip', ip, 10, AUTH_WINDOW_MS)
  const emailLimit = hitRateLimit('reset:email', email, 5, AUTH_WINDOW_MS)
  if (ipLimit.blocked || emailLimit.blocked) {
    return res.status(429).json({
      error: 'Quá nhiều lần thử đặt lại mật khẩu. Vui lòng thử lại sau 15 phút.',
    })
  }

  const resetRow = db.prepare('SELECT * FROM password_resets WHERE email = ?').get(email)
  if (!resetRow) {
    return res.status(400).json({ error: 'Mã khôi phục không hợp lệ hoặc đã hết hạn.' })
  }
  if (new Date(resetRow.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM password_resets WHERE email = ?').run(email)
    return res.status(400).json({ error: 'Mã khôi phục đã hết hạn. Vui lòng yêu cầu mã mới.' })
  }
  if (!safeTokenEqual(resetRow.token, code)) {
    const nextAttempts = Number(resetRow.attempts || 0) + 1
    if (nextAttempts >= 5) {
      db.prepare('DELETE FROM password_resets WHERE email = ?').run(email)
      return res.status(400).json({ error: 'Mã khôi phục đã bị huỷ do nhập sai 5 lần. Vui lòng yêu cầu mã mới.' })
    }
    db.prepare('UPDATE password_resets SET attempts = ? WHERE token = ?').run(nextAttempts, resetRow.token)
    return res.status(400).json({ error: `Mã khôi phục không chính xác (còn ${5 - nextAttempts} lần thử).` })
  }

  const hash = bcrypt.hashSync(newPassword, 10)
  db.prepare('UPDATE users SET password_hash = ? WHERE email = ?').run(hash, email)
  db.prepare('DELETE FROM password_resets WHERE email = ?').run(email)
  clearRateLimit('reset:email', email)
  clearRateLimit('login:email', email)
  res.json({ message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập ngay.' })
})

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: sanitizeUser(req.user) })
})

app.put('/api/auth/profile', requireAuth, (req, res) => {
  const { fullName, phone, address, city } = req.body || {}
  if (phone && !isValidVnPhone(phone)) {
    return res.status(400).json({ error: 'Số điện thoại không đúng định dạng Việt Nam.' })
  }
  db.prepare('UPDATE users SET full_name = ?, phone = ?, address = ?, city = ? WHERE id = ?').run(
    String(fullName ?? req.user.full_name).trim(),
    String(phone ?? req.user.phone).trim(),
    String(address ?? req.user.address).trim(),
    String(city ?? req.user.city).trim(),
    req.user.id,
  )
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
  res.json({ user: sanitizeUser(updated) })
})

// ---------- Catalog ----------
app.get('/api/categories', (_req, res) => {
  const rows = db.prepare('SELECT slug, name, tagline, image FROM categories ORDER BY sort_order ASC').all()
  res.json(rows)
})

app.get('/api/products', (req, res) => {
  const { category, collection, size, color, colorGroup, minPrice, maxPrice, search, sort } = req.query
  const rows = db.prepare('SELECT * FROM products ORDER BY created_at DESC').all()
  let items = rows.map(hydrateProduct)

  if (category && category !== 'all') items = items.filter((p) => p.category === category)
  if (collection === 'new') items = items.filter((p) => p.isNew)
  if (size) items = items.filter((p) => p.sizes.includes(String(size)))
  if (colorGroup) items = items.filter((p) => p.colors.some((c) => matchesColorGroup(c.name, String(colorGroup))))
  else if (color) items = items.filter((p) => p.colors.some((c) => c.name === String(color)))
  if (minPrice) items = items.filter((p) => p.price >= Number(minPrice))
  if (maxPrice) items = items.filter((p) => p.price <= Number(maxPrice))
  if (search) {
    const q = normalizeVi(search)
    items = items.filter((p) => {
      const hay = normalizeVi(`${p.name} ${p.subtitle} ${p.categoryLabel} ${p.material} ${p.sku}`)
      return hay.includes(q)
    })
  }

  if (sort === 'best') {
    items.sort((a, b) => b.soldCount - a.soldCount || Number(Boolean(b.bestSeller)) - Number(Boolean(a.bestSeller)))
  } else if (sort === 'price-asc') items.sort((a, b) => a.price - b.price)
  else if (sort === 'price-desc') items.sort((a, b) => b.price - a.price)
  else items.sort((a, b) => Number(Boolean(b.isNew)) - Number(Boolean(a.isNew)))

  res.json(items)
})

app.get('/api/products/:slug', (req, res) => {
  const row = db.prepare('SELECT * FROM products WHERE slug = ? OR id = ?').get(req.params.slug, req.params.slug)
  if (!row) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' })
  res.json(hydrateProduct(row))
})

// ---------- Wishlist ----------
app.get('/api/wishlist', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT product_id FROM wishlist_items WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user.id)
  res.json(rows.map((r) => r.product_id))
})

app.post('/api/wishlist/:productId', requireAuth, (req, res) => {
  const exists = db.prepare('SELECT 1 FROM wishlist_items WHERE user_id = ? AND product_id = ?').get(req.user.id, req.params.productId)
  if (exists) {
    db.prepare('DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?').run(req.user.id, req.params.productId)
    return res.json({ wished: false })
  }
  db.prepare('INSERT INTO wishlist_items (user_id, product_id, created_at) VALUES (?, ?, ?)').run(
    req.user.id,
    req.params.productId,
    new Date().toISOString(),
  )
  res.json({ wished: true })
})

// ---------- Discounts ----------
function evaluateDiscount(code, subtotal) {
  const normalized = String(code || '').trim().toUpperCase()
  if (!normalized) return { discount: null, amount: 0 }
  const d = db.prepare('SELECT * FROM discounts WHERE UPPER(code) = ? AND active = 1').get(normalized)
  if (!d) return { discount: null, amount: 0, error: 'Mã giảm giá không tồn tại hoặc đã tạm ngưng.' }
  if (subtotal < d.min_order) {
    return {
      discount: null,
      amount: 0,
      error: `Đơn hàng tối thiểu ${new Intl.NumberFormat('vi-VN').format(d.min_order)}₫ để áp dụng mã này.`,
    }
  }
  const amount = d.type === 'percent' ? Math.round((subtotal * d.value) / 100) : Math.min(subtotal, d.value)
  return {
    discount: {
      id: d.id,
      code: d.code,
      type: d.type,
      value: d.value,
      minOrder: d.min_order,
      active: Boolean(d.active),
      usedCount: d.used_count,
      description: d.description,
    },
    amount,
  }
}

app.post('/api/discounts/validate', (req, res) => {
  const { code, subtotal } = req.body || {}
  res.json(evaluateDiscount(code, Number(subtotal) || 0))
})

// ---------- Orders ----------
// SECURITY: Only return orders belonging to the authenticated user_id (never leak guest orders by email!)
app.get('/api/orders/mine', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user.id)
  res.json(rows.map(hydrateOrder))
})

// Safe guest order lookup requiring BOTH order code AND matching phone or email
app.post('/api/orders/lookup', (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase()
  const contact = String(req.body?.contact || '').trim().toLowerCase()
  if (!code || !contact) {
    return res.status(400).json({ error: 'Vui lòng nhập mã đơn hàng và số điện thoại hoặc email đặt hàng.' })
  }
  const row = db.prepare('SELECT * FROM orders WHERE UPPER(code) = ?').get(code)
  if (!row) return res.status(404).json({ error: 'Không tìm thấy đơn hàng khớp với thông tin đã nhập.' })

  const normPhone = String(row.customer_phone || '').replace(/[\s.-]/g, '')
  const inputPhone = contact.replace(/[\s.-]/g, '')
  const matches = row.customer_email.toLowerCase() === contact || (inputPhone.length >= 9 && normPhone === inputPhone)
  if (!matches) {
    return res.status(404).json({ error: 'Không tìm thấy đơn hàng khớp với thông tin đã nhập.' })
  }
  res.json(hydrateOrder(row))
})

// Retrieve a single pending/paid order securely (for Checkout page reload persistence)
app.get('/api/orders/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!row) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' })
  const user = getAuthUser(req)
  const reqToken = String(req.headers['x-payment-token'] || req.query.token || '')
  const isOwner = user && (row.user_id === user.id || user.role === 'Admin' || user.role === 'Staff')
  const hasValidToken = Boolean(row.payment_token && reqToken && row.payment_token === reqToken)
  if (!isOwner && !hasValidToken) {
    return res.status(403).json({ error: 'Không có quyền xem đơn hàng này.' })
  }
  const hydrated = hydrateOrder(row)
  if (hasValidToken) hydrated.paymentToken = row.payment_token
  res.json(hydrated)
})

app.post('/api/orders', (req, res) => {
  const user = getAuthUser(req)
  const {
    customerName, customerEmail, customerPhone, address, city,
    paymentMethod, promoCode, deliverySlot, giftWrap, cardLast4, items,
  } = req.body || {}
  if (!customerName || !customerEmail || !customerPhone || !address || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Thiếu thông tin giao nhận hoặc giỏ hàng trống.' })
  }
  if (!isValidVnPhone(customerPhone)) {
    return res.status(400).json({ error: 'Số điện thoại nhận hàng không hợp lệ (cần 10 chữ số, đầu 03/05/07/08/09).' })
  }

  try {
    db.exec('BEGIN')
    const resolvedItems = []
    let subtotal = 0

    for (const reqItem of items) {
      const pRow = db.prepare('SELECT * FROM products WHERE id = ?').get(reqItem.productId)
      if (!pRow) throw new Error(`Sản phẩm không tồn tại (${reqItem.productId}).`)
      const qty = Math.max(1, Number(reqItem.quantity) || 1)
      if (pRow.stock < qty) throw new Error(`"${pRow.name}" chỉ còn ${pRow.stock} sản phẩm trong kho.`)
      const variant = db
        .prepare('SELECT image_url FROM product_variants WHERE product_id = ? AND color_name = ?')
        .get(pRow.id, reqItem.color)
      const fallbackVar = db.prepare('SELECT image_url FROM product_variants WHERE product_id = ? ORDER BY sort_order ASC LIMIT 1').get(pRow.id)
      const img = variant?.image_url || fallbackVar?.image_url || ''

      subtotal += pRow.price * qty
      resolvedItems.push({
        productId: pRow.id,
        name: pRow.name,
        image: img,
        size: String(reqItem.size || 'M'),
        color: String(reqItem.color || 'Mặc định'),
        price: pRow.price,
        quantity: qty,
      })
    }

    const promoCheck = evaluateDiscount(promoCode, subtotal)
    if (promoCode && String(promoCode).trim() && promoCheck.error) {
      throw new Error(promoCheck.error)
    }
    const { discount, amount: discountAmount } = promoCheck
    const shippingFee = subtotal >= 2000000 ? 0 : 45000
    const total = Math.max(0, subtotal - discountAmount + shippingFee)

    const existingCount = db.prepare('SELECT COUNT(*) AS c FROM orders').get().c
    const orderId = `ord-${Date.now()}`
    const orderCode = `NR-2026-${String(842 + existingCount + 1).padStart(4, '0')}`
    const createdAt = new Date().toISOString()
    const paymentToken = crypto.randomBytes(24).toString('hex')

    const method = ['COD', 'BankTransfer', 'Card'].includes(paymentMethod) ? paymentMethod : 'COD'
    const paymentStatus = method === 'Card' ? 'Paid' : method === 'BankTransfer' ? 'Unpaid' : 'COD'
    const initialStatus = method === 'Card' ? 'Processing' : 'Pending'
    const transactionId = method === 'Card'
      ? `DEMO-CARD-${String(cardLast4 || '4242').slice(-4)}-${Date.now().toString().slice(-5)}`
      : null

    db.prepare(`
      INSERT INTO orders (
        id, code, user_id, customer_name, customer_email, customer_phone, address, city,
        payment_method, payment_status, transaction_id, payment_token, delivery_slot, gift_wrap,
        subtotal, discount_amount, shipping_fee, total, promo_code, status, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      orderId, orderCode, user?.id ?? null,
      String(customerName).trim(), String(customerEmail).trim(), String(customerPhone).trim(),
      String(address).trim(), String(city || 'TP. Hồ Chí Minh').trim(),
      method, paymentStatus, transactionId, paymentToken,
      String(deliverySlot || 'Sáng (08:30 – 12:00)'), giftWrap ? 1 : 0,
      subtotal, discountAmount, shippingFee, total, discount?.code ?? null, initialStatus, createdAt,
    )

    const insItem = db.prepare(`
      INSERT INTO order_items (order_id, product_id, name, image, size, color, price, quantity)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const decStock = db.prepare('UPDATE products SET stock = stock - ?, sold_count = sold_count + ? WHERE id = ?')
    for (const it of resolvedItems) {
      insItem.run(orderId, it.productId, it.name, it.image, it.size, it.color, it.price, it.quantity)
      decStock.run(it.quantity, it.quantity, it.productId)
    }

    if (discount) {
      db.prepare('UPDATE discounts SET used_count = used_count + 1 WHERE id = ?').run(discount.id)
    }
    if (user) {
      db.prepare('UPDATE users SET total_spent = total_spent + ? WHERE id = ?').run(total, user.id)
    }

    db.exec('COMMIT')
    const saved = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)
    const hydrated = hydrateOrder(saved)
    hydrated.paymentToken = paymentToken
    if (method === 'BankTransfer') {
      hydrated.vietQr = buildVietQr(orderCode, total, createdAt)
    }
    res.status(201).json(hydrated)
  } catch (err) {
    db.exec('ROLLBACK')
    res.status(400).json({ error: err.message || 'Không thể tạo đơn hàng.' })
  }
})

// Protected Demo/Sandbox payment confirmation: requires valid paymentToken OR Admin/Owner auth + checks 15-min expiry
app.post('/api/orders/:id/verify-payment', (req, res) => {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!row) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' })

  const user = getAuthUser(req)
  const reqToken = String(req.body?.paymentToken || req.headers['x-payment-token'] || '')
  const isAdmin = user && (user.role === 'Admin' || user.role === 'Staff')
  const isOwner = user && row.user_id && row.user_id === user.id
  const hasToken = Boolean(row.payment_token && reqToken && row.payment_token === reqToken)

  if (!isAdmin && !isOwner && !hasToken) {
    return res.status(403).json({ error: 'Thiếu mã xác thực phiên thanh toán hợp lệ.' })
  }
  if (row.status === 'Cancelled') {
    return res.status(400).json({ error: 'Đơn hàng đã bị huỷ, không thể xác nhận thanh toán.' })
  }
  if (row.payment_status === 'Paid') {
    return res.json(hydrateOrder(row))
  }

  const createdMs = new Date(row.created_at).getTime()
  const expired = Date.now() > createdMs + 15 * 60 * 1000
  if (expired && !isAdmin) {
    return res.status(400).json({ error: 'Phiên QR đã hết hạn (quá 15 phút). Vui lòng đặt lại đơn mới.' })
  }

  const txnId = `DEMO-QR-${Date.now().toString().slice(-6)}`
  db.prepare("UPDATE orders SET payment_status = 'Paid', status = 'Processing', transaction_id = ? WHERE id = ?").run(txnId, row.id)
  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(row.id)
  res.json(hydrateOrder(updated))
})

// ---------- Contact & Newsletter ----------
app.post('/api/contact', (req, res) => {
  const { name, email, phone, topic, message } = req.body || {}
  if (!name || !email || !message) return res.status(400).json({ error: 'Vui lòng nhập đầy đủ thông tin.' })
  const id = `inq-${Date.now()}`
  db.prepare(`
    INSERT INTO contact_inquiries (id, name, email, phone, topic, message, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'New', ?)
  `).run(id, String(name).trim(), String(email).trim(), String(phone || '').trim(), String(topic || 'Tư vấn'), String(message).trim(), new Date().toISOString())
  res.status(201).json({ id, message: 'Đã ghi nhận yêu cầu tư vấn.' })
})

app.post('/api/newsletter', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase()
  if (!email) return res.status(400).json({ error: 'Email không hợp lệ.' })
  db.prepare('INSERT OR IGNORE INTO newsletter_subscribers (email, created_at) VALUES (?, ?)').run(email, new Date().toISOString())
  res.status(201).json({ message: 'Đăng ký nhận tin thành công. Mã ưu đãi NOIRE10 đã sẵn sàng!' })
})

// ---------- Admin Routes (Role Protected) ----------
app.get('/api/admin/dashboard', requireAdmin, (_req, res) => {
  const rev = db.prepare("SELECT COALESCE(SUM(total), 0) AS s FROM orders WHERE status != 'Cancelled'").get().s
  const orderCount = db.prepare('SELECT COUNT(*) AS c FROM orders').get().c
  const sold = db
    .prepare(`
      SELECT COALESCE(SUM(oi.quantity), 0) AS s
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE o.status != 'Cancelled'
    `)
    .get().s
  const lowStock = db.prepare('SELECT COUNT(*) AS c FROM products WHERE stock <= 10').get().c
  const inquiryCount = db.prepare('SELECT COUNT(*) AS c FROM contact_inquiries').get().c

  // Compute REAL 6-month revenue series directly from non-cancelled orders in SQLite
  const validOrders = db.prepare("SELECT total, created_at FROM orders WHERE status != 'Cancelled'").all()
  const now = new Date()
  const monthlySeries = []
  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1)
    const y = d.getFullYear()
    const m = d.getMonth() + 1
    const key = `${y}-${String(m).padStart(2, '0')}`
    const sum = validOrders
      .filter((o) => String(o.created_at || '').startsWith(key))
      .reduce((acc, o) => acc + Number(o.total || 0), 0)
    monthlySeries.push({ month: `T${m}/${String(y).slice(-2)}`, revenue: sum })
  }

  res.json({ totalRevenue: rev, orderCount, totalUnitsSold: sold, lowStockCount: lowStock, inquiryCount, monthlySeries })
})

app.post('/api/admin/upload', requireAdmin, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Không có tệp ảnh được tải lên.' })
  res.status(201).json({ url: `/uploads/${req.file.filename}` })
})

app.post('/api/admin/products', requireAdmin, (req, res) => {
  const p = req.body || {}
  if (!p.name || !p.sku || !p.category) return res.status(400).json({ error: 'Thiếu tên, SKU hoặc danh mục.' })
  const id = `p-${Date.now()}`
  const slug = normalizeVi(p.slug || p.name).replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Date.now().toString().slice(-3)
  const sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes : ['S', 'M', 'L', 'XL']
  const colors = Array.isArray(p.colors) && p.colors.length
    ? p.colors
    : [{ name: 'Đen Obsidian', hex: '#15171E', image: p.image || '/images/blazer-black.jpg', hoverImage: p.image || '/images/blazer-black.jpg', gallery: [p.image || '/images/blazer-black.jpg'] }]

  try {
    db.exec('BEGIN')
    db.prepare(`
      INSERT INTO products (id, slug, sku, name, subtitle, category, price, compare_at_price, sizes_json, material, origin, care, description, stock, featured, is_new, best_seller, sold_count, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      id, slug, String(p.sku).trim(), String(p.name).trim(), String(p.subtitle || 'Atelier Edition'),
      p.category, Number(p.price) || 0, p.compareAtPrice ? Number(p.compareAtPrice) : null,
      JSON.stringify(sizes), String(p.material || '100% Virgin Wool Ý'), String(p.origin || 'NOIRÉ Atelier'),
      String(p.care || 'Giặt khô chuyên nghiệp.'), String(p.description || ''), Number(p.stock) || 0,
      p.featured ? 1 : 0, p.isNew ? 1 : 0, p.bestSeller ? 1 : 0, new Date().toISOString(),
    )
    const insVar = db.prepare(`
      INSERT INTO product_variants (id, product_id, color_name, color_hex, image_url, hover_image_url, gallery_json, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    colors.forEach((c, idx) => {
      const img = c.image || '/images/blazer-black.jpg'
      insVar.run(`${id}-v${idx + 1}`, id, c.name || 'Mặc định', c.hex || '#111111', img, c.hoverImage || img, JSON.stringify(c.gallery?.length ? c.gallery : [img]), idx)
    })
    db.exec('COMMIT')
    res.status(201).json(hydrateProduct(db.prepare('SELECT * FROM products WHERE id = ?').get(id)))
  } catch (err) {
    db.exec('ROLLBACK')
    res.status(400).json({ error: err.message })
  }
})

app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
  const p = req.body || {}
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' })

  const sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes : JSON.parse(existing.sizes_json)

  try {
    db.exec('BEGIN')
    db.prepare(`
      UPDATE products
      SET name = ?, subtitle = ?, sku = ?, category = ?, price = ?, compare_at_price = ?,
          sizes_json = ?, stock = ?, material = ?, origin = ?, care = ?, description = ?,
          is_new = ?, best_seller = ?
      WHERE id = ?
    `).run(
      String(p.name ?? existing.name).trim(),
      String(p.subtitle ?? existing.subtitle),
      String(p.sku ?? existing.sku).trim(),
      p.category ?? existing.category,
      Number(p.price ?? existing.price),
      p.compareAtPrice ? Number(p.compareAtPrice) : null,
      JSON.stringify(sizes),
      Number(p.stock ?? existing.stock),
      String(p.material ?? existing.material),
      String(p.origin ?? existing.origin),
      String(p.care ?? existing.care),
      String(p.description ?? existing.description),
      p.isNew ? 1 : 0,
      p.bestSeller ? 1 : 0,
      req.params.id,
    )
    if (Array.isArray(p.colors) && p.colors.length > 0) {
      db.prepare('DELETE FROM product_variants WHERE product_id = ?').run(req.params.id)
      const insVar = db.prepare(`
        INSERT INTO product_variants (id, product_id, color_name, color_hex, image_url, hover_image_url, gallery_json, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      p.colors.forEach((c, idx) => {
        const img = c.image || '/images/blazer-black.jpg'
        insVar.run(`${req.params.id}-v${idx + 1}`, req.params.id, c.name || 'Mặc định', c.hex || '#111111', img, c.hoverImage || img, JSON.stringify(c.gallery?.length ? c.gallery : [img]), idx)
      })
    }
    db.exec('COMMIT')
    res.json(hydrateProduct(db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id)))
  } catch (err) {
    db.exec('ROLLBACK')
    res.status(400).json({ error: err.message })
  }
})

app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

app.patch('/api/admin/products/:id/stock', requireAdmin, (req, res) => {
  const delta = Number(req.body?.delta) || 0
  db.prepare('UPDATE products SET stock = MAX(0, stock + ?) WHERE id = ?').run(delta, req.params.id)
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id)
  res.json(hydrateProduct(row))
})

app.get('/api/admin/orders', requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all()
  res.json(rows.map(hydrateOrder))
})

// Atomically restore stock on Cancelled (and re-deduct if re-opened from Cancelled)
app.patch('/api/admin/orders/:id/status', requireAdmin, (req, res) => {
  const nextStatus = String(req.body?.status || '')
  if (!['Pending', 'Processing', 'Shipping', 'Delivered', 'Cancelled'].includes(nextStatus)) {
    return res.status(400).json({ error: 'Trạng thái không hợp lệ.' })
  }
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' })

  try {
    db.exec('BEGIN')
    const items = db.prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?').all(existing.id)
    if (existing.status !== 'Cancelled' && nextStatus === 'Cancelled') {
      const restore = db.prepare('UPDATE products SET stock = stock + ?, sold_count = MAX(0, sold_count - ?) WHERE id = ?')
      for (const it of items) restore.run(it.quantity, it.quantity, it.product_id)
    } else if (existing.status === 'Cancelled' && nextStatus !== 'Cancelled') {
      const deduct = db.prepare('UPDATE products SET stock = MAX(0, stock - ?), sold_count = sold_count + ? WHERE id = ?')
      for (const it of items) deduct.run(it.quantity, it.quantity, it.product_id)
    }
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(nextStatus, existing.id)
    db.exec('COMMIT')
    const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(existing.id)
    res.json(hydrateOrder(row))
  } catch (err) {
    db.exec('ROLLBACK')
    res.status(400).json({ error: err.message })
  }
})

app.get('/api/admin/customers', requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT * FROM users ORDER BY total_spent DESC').all()
  res.json(rows.map(sanitizeUser))
})

app.get('/api/admin/discounts', requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT * FROM discounts ORDER BY code ASC').all()
  res.json(rows.map((d) => ({
    id: d.id, code: d.code, type: d.type, value: d.value, minOrder: d.min_order,
    active: Boolean(d.active), usedCount: d.used_count, description: d.description,
  })))
})

app.post('/api/admin/discounts', requireAdmin, (req, res) => {
  const { code, type, value, minOrder, description } = req.body || {}
  if (!code) return res.status(400).json({ error: 'Vui lòng nhập mã giảm giá.' })
  const id = `d-${Date.now()}`
  const upper = String(code).trim().toUpperCase()
  try {
    db.prepare(`
      INSERT INTO discounts (id, code, type, value, min_order, active, used_count, description)
      VALUES (?, ?, ?, ?, ?, 1, 0, ?)
    `).run(id, upper, type === 'fixed' ? 'fixed' : 'percent', Number(value) || 10, Number(minOrder) || 0, description || `Ưu đãi ${upper}`)
    const d = db.prepare('SELECT * FROM discounts WHERE id = ?').get(id)
    res.status(201).json({
      id: d.id, code: d.code, type: d.type, value: d.value, minOrder: d.min_order,
      active: Boolean(d.active), usedCount: d.used_count, description: d.description,
    })
  } catch (err) {
    res.status(400).json({ error: 'Mã giảm giá đã tồn tại hoặc không hợp lệ: ' + err.message })
  }
})

app.patch('/api/admin/discounts/:id/toggle', requireAdmin, (req, res) => {
  db.prepare('UPDATE discounts SET active = CASE WHEN active = 1 THEN 0 ELSE 1 END WHERE id = ?').run(req.params.id)
  const d = db.prepare('SELECT * FROM discounts WHERE id = ?').get(req.params.id)
  res.json({
    id: d.id, code: d.code, type: d.type, value: d.value, minOrder: d.min_order,
    active: Boolean(d.active), usedCount: d.used_count, description: d.description,
  })
})

app.delete('/api/admin/discounts/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM discounts WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

app.get('/api/admin/users', requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all()
  res.json(rows.map(sanitizeUser))
})

// SECURITY: ONLY Admin (never Staff) can change roles!
app.patch('/api/admin/users/:id/role', requireAdminOnly, (req, res) => {
  const role = String(req.body?.role || '')
  if (!['Admin', 'Staff', 'Customer'].includes(role)) return res.status(400).json({ error: 'Vai trò không hợp lệ.' })
  if (req.params.id === req.user.id && role !== 'Admin') {
    return res.status(400).json({ error: 'Không thể tự hạ quyền tài khoản Admin đang đăng nhập.' })
  }
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, req.params.id)
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id)
  res.json(sanitizeUser(row))
})

app.get('/api/admin/inquiries', requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT * FROM contact_inquiries ORDER BY created_at DESC').all()
  res.json(rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    phone: r.phone,
    topic: r.topic,
    message: r.message,
    status: r.status || 'New',
    createdAt: r.created_at,
  })))
})

app.patch('/api/admin/inquiries/:id', requireAdmin, (req, res) => {
  const status = req.body?.status === 'Replied' ? 'Replied' : 'New'
  db.prepare('UPDATE contact_inquiries SET status = ? WHERE id = ?').run(status, req.params.id)
  const r = db.prepare('SELECT * FROM contact_inquiries WHERE id = ?').get(req.params.id)
  res.json({ id: r.id, name: r.name, email: r.email, phone: r.phone, topic: r.topic, message: r.message, status: r.status, createdAt: r.created_at })
})

app.listen(PORT, () => {
  console.log(`[NOIRÉ API] Express + SQLite running at http://localhost:${PORT} (DB: ${dbPath})`)
})
