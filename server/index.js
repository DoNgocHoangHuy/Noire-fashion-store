import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import cors from 'cors'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import multer from 'multer'
import {
  buildVietQr,
  db,
  dbPath,
  getJwtSecret,
  getQrExpiryMinutes,
  getVariantStock,
  hydrateOrder,
  hydrateProduct,
  normalizeVi,
  recalculateUserTotalSpent,
  recordOrderEvent,
  replaceProductVariantStocks,
  sanitizeUser,
  syncProductTotalStock,
} from './db.js'
import {
  isSmtpConfigured,
  sendOrderConfirmationEmail,
  sendOrderStatusEmail,
  sendPasswordResetEmail,
  sendRestockAlertEmail,
  sendReturnStatusEmail,
} from './mailer.js'
import { calculateShippingQuote } from './shipping.js'
import {
  buildMoMoSession,
  buildVnPaySession,
  isMoMoConfigured,
  isVnPayConfigured,
  verifyMoMoCallback,
  verifyVnPayCallback,
} from './payments.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const distDir = path.join(rootDir, 'dist')
const uploadsDir = path.join(__dirname, 'uploads')
fs.mkdirSync(uploadsDir, { recursive: true })

const PORT = Number(process.env.PORT || 4000)
const JWT_SECRET = getJwtSecret()
const IS_PROD = process.env.NODE_ENV === 'production'
const TRUST_PROXY = process.env.TRUST_PROXY === 'true'
const ALLOW_DEMO_PAYMENT = process.env.ALLOW_DEMO_PAYMENT === 'true' || !IS_PROD

const ALLOWED_ORIGINS = new Set(
  (process.env.CORS_ORIGINS || 'http://localhost:5174,http://127.0.0.1:5174,http://localhost:4000,http://127.0.0.1:4000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
)

const app = express()
app.disable('x-powered-by')
if (TRUST_PROXY) app.set('trust proxy', 1)

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  next()
})

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || ALLOWED_ORIGINS.has(origin)) return cb(null, true)
      return cb(null, false)
    },
    credentials: true,
  }),
)
app.use(express.json({ limit: '512kb' }))
app.use('/uploads', (_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'public, max-age=604800')
  next()
}, express.static(uploadsDir))

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.jpg').toLowerCase()
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg'
    cb(null, `noire-${Date.now()}-${crypto.randomBytes(3).toString('hex')}${safeExt}`)
  },
})
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase()
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype) || !['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
      return cb(new Error('Chỉ chấp nhận tệp ảnh JPG, PNG hoặc WebP.'))
    }
    cb(null, true)
  },
})

function signToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email, tv: Number(user.token_version || 1) },
    JWT_SECRET,
    { expiresIn: '7d' },
  )
}

function getAuthUser(req) {
  const header = req.headers.authorization || ''
  if (!header.startsWith('Bearer ')) return null
  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET)
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub) || null
    if (!user) return null
    const dbTv = Number(user.token_version || 1)
    const tokTv = payload.tv !== undefined ? Number(payload.tv) : 1
    if (tokTv !== dbTv) return null
    return user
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
  // Supports both VN mobile (03/05/07/08/09 + 8 digits) and VN landline (02 + 8..9 digits)
  return /^(0|\+84)([35789]\d{8}|2\d{8,9})$/.test(digits)
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim())
}

// ---------- Sliding-Window Rate Limiter (by IP and email, bounded memory) ----------
const rateBuckets = new Map()

function pruneRateBuckets(now, maxAgeMs) {
  if (rateBuckets.size < 800) return
  for (const [k, list] of rateBuckets.entries()) {
    const fresh = list.filter((ts) => now - ts < maxAgeMs)
    if (fresh.length === 0) rateBuckets.delete(k)
    else rateBuckets.set(k, fresh)
  }
}

function getClientIp(req) {
  if (TRUST_PROXY) {
    const xff = req.headers['x-forwarded-for']
    if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim()
  }
  return req.socket?.remoteAddress || req.ip || 'unknown'
}

function hitRateLimit(bucket, key, maxAttempts, windowMs) {
  const now = Date.now()
  pruneRateBuckets(now, windowMs)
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
  const ip = getClientIp(req)
  const regLimit = hitRateLimit('register:ip', ip, 6, 15 * 60 * 1000)
  if (regLimit.blocked) {
    return res.status(429).json({ error: 'Bạn đã tạo quá nhiều tài khoản từ thiết bị này. Vui lòng thử lại sau 15 phút.' })
  }

  const { fullName, email, phone = '', password } = req.body || {}
  if (!fullName || !String(fullName).trim() || !email || !password || String(password).length < 6) {
    return res.status(400).json({ error: 'Vui lòng nhập đầy đủ họ tên, email và mật khẩu (tối thiểu 6 ký tự).' })
  }
  const normalizedEmail = String(email).trim().toLowerCase()
  if (!isValidEmail(normalizedEmail)) {
    return res.status(400).json({ error: 'Địa chỉ email không đúng định dạng.' })
  }
  if (phone && !isValidVnPhone(phone)) {
    return res.status(400).json({ error: 'Số điện thoại không đúng định dạng Việt Nam.' })
  }
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail)
  if (exists) return res.status(409).json({ error: 'Email này đã được đăng ký.' })

  const id = `u-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`
  const hash = bcrypt.hashSync(String(password), 10)
  const createdAt = new Date().toISOString().slice(0, 10)
  db.prepare(`
    INSERT INTO users (id, full_name, email, password_hash, phone, address, city, role, tier, total_spent, token_version, created_at)
    VALUES (?, ?, ?, ?, ?, '', 'Quảng Ngãi', 'Customer', 'Member', 0, 1, ?)
  `).run(id, String(fullName).trim().slice(0, 120), normalizedEmail, hash, String(phone).trim(), createdAt)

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

  const user = db.prepare('SELECT id, full_name, email FROM users WHERE email = ?').get(email)
  if (user) {
    const token = crypto.randomBytes(3).toString('hex').toUpperCase()
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()
    db.prepare('DELETE FROM password_resets WHERE email = ?').run(email)
    db.prepare('INSERT INTO password_resets (token, email, expires_at, attempts) VALUES (?, ?, ?, 0)').run(token, email, expiresAt)
    void sendPasswordResetEmail({ to: user.email, fullName: user.full_name, code: token, expiresAt })
    if (!isSmtpConfigured() && process.env.NODE_ENV !== 'production' && process.env.NOIRE_SILENT_LOGS !== '1') {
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
  db.prepare('UPDATE users SET password_hash = ?, token_version = COALESCE(token_version, 1) + 1 WHERE email = ?').run(hash, email)
  db.prepare('DELETE FROM password_resets WHERE email = ?').run(email)
  clearRateLimit('reset:email', email)
  clearRateLimit('login:email', email)
  res.json({ message: 'Đặt lại mật khẩu thành công. Mọi phiên đăng nhập cũ đã được đăng xuất.' })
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
  expireOverdueQrOrders()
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
  expireOverdueQrOrders()
  const row = db.prepare('SELECT * FROM products WHERE slug = ? OR id = ?').get(req.params.slug, req.params.slug)
  if (!row) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' })
  res.json(hydrateProduct(row))
})

// ---------- Product Reviews (Verified Delivered Buyers Only) ----------
function findVerifiedPurchase(userId, productId) {
  if (!userId || !productId) return null
  return db.prepare(`
    SELECT o.id AS order_id, oi.color, oi.size
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    WHERE o.user_id = ? AND oi.product_id = ? AND o.status = 'Delivered'
    ORDER BY o.created_at DESC
    LIMIT 1
  `).get(userId, productId) || null
}

function buildReviewSummary(productId) {
  const rows = db.prepare('SELECT rating FROM product_reviews WHERE product_id = ?').all(productId)
  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
  let sum = 0
  for (const r of rows) {
    const score = Number(r.rating)
    if (score >= 1 && score <= 5) {
      distribution[score] += 1
      sum += score
    }
  }
  const count = rows.length
  const average = count > 0 ? Math.round((sum / count) * 10) / 10 : 0
  return { average, count, distribution }
}

function hydrateReview(row, currentUserId = null) {
  let photos = []
  try { photos = JSON.parse(row.photos_json || '[]') } catch { photos = [] }
  return {
    id: row.id,
    productId: row.product_id,
    authorName: row.author_name,
    rating: Number(row.rating),
    comment: row.comment,
    purchasedVariant: row.purchased_variant || '',
    photos: Array.isArray(photos) ? photos : [],
    verifiedPurchase: true,
    isMine: Boolean(currentUserId && row.user_id === currentUserId),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

app.post('/api/reviews/upload', requireAuth, (req, res, next) => {
  const limit = hitRateLimit('review-upload:user', req.user.id, 15, AUTH_WINDOW_MS)
  if (limit.blocked) {
    return res.status(429).json({ error: 'Bạn đã tải quá nhiều ảnh đánh giá. Vui lòng thử lại sau 15 phút.' })
  }
  upload.single('image')(req, res, (err) => {
    if (err) return next(err)
    if (!req.file) return res.status(400).json({ error: 'Không có tệp ảnh được tải lên.' })
    res.status(201).json({ url: `/uploads/${req.file.filename}` })
  })
})

app.get('/api/products/:id/reviews', (req, res) => {
  const pRow = db.prepare('SELECT id FROM products WHERE id = ? OR slug = ?').get(req.params.id, req.params.id)
  if (!pRow) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' })

  const user = getAuthUser(req)
  const purchase = user ? findVerifiedPurchase(user.id, pRow.id) : null
  const rows = db
    .prepare('SELECT * FROM product_reviews WHERE product_id = ? ORDER BY updated_at DESC')
    .all(pRow.id)

  const reviews = rows.map((r) => hydrateReview(r, user?.id))
  const myReview = reviews.find((r) => r.isMine) ?? null

  res.json({
    summary: buildReviewSummary(pRow.id),
    canReview: Boolean(purchase),
    purchasedVariant: purchase ? `${purchase.color} · Cỡ ${purchase.size}` : null,
    myReview,
    reviews,
  })
})

app.post('/api/products/:id/reviews', requireAuth, (req, res) => {
  const pRow = db.prepare('SELECT id FROM products WHERE id = ? OR slug = ?').get(req.params.id, req.params.id)
  if (!pRow) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' })

  const purchase = findVerifiedPurchase(req.user.id, pRow.id)
  if (!purchase) {
    return res.status(403).json({
      error: 'Chỉ khách hàng đã mua và nhận thành công sản phẩm này mới có thể viết đánh giá.',
    })
  }

  const rating = Math.trunc(Number(req.body?.rating))
  const comment = String(req.body?.comment || '').trim()
  const rawPhotos = Array.isArray(req.body?.photos) ? req.body.photos : []

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Điểm đánh giá phải từ 1 đến 5 sao.' })
  }
  if (comment.length < 5 || comment.length > 1200) {
    return res.status(400).json({ error: 'Nội dung đánh giá cần từ 5 đến 1.200 ký tự.' })
  }
  if (rawPhotos.length > 3) {
    return res.status(400).json({ error: 'Mỗi đánh giá chỉ đính kèm tối đa 3 ảnh thực tế.' })
  }

  const photos = []
  for (const rawUrl of rawPhotos) {
    const clean = String(rawUrl || '').trim()
    if (!clean) continue
    if (!/^\/uploads\/[a-zA-Z0-9._-]+$/.test(clean)) {
      return res.status(400).json({ error: 'Đường dẫn ảnh đánh giá không hợp lệ. Vui lòng tải ảnh trực tiếp từ thiết bị.' })
    }
    photos.push(clean)
  }

  const now = new Date().toISOString()
  const variantLabel = `${purchase.color} · Cỡ ${purchase.size}`
  const existing = db
    .prepare('SELECT id FROM product_reviews WHERE product_id = ? AND user_id = ?')
    .get(pRow.id, req.user.id)

  let reviewId = existing?.id
  if (existing) {
    db.prepare(`
      UPDATE product_reviews
      SET author_name = ?, rating = ?, comment = ?, purchased_variant = ?, photos_json = ?, updated_at = ?
      WHERE id = ?
    `).run(req.user.full_name, rating, comment, variantLabel, JSON.stringify(photos), now, existing.id)
  } else {
    reviewId = `rev-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`
    db.prepare(`
      INSERT INTO product_reviews (id, product_id, user_id, order_id, author_name, rating, comment, purchased_variant, photos_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(reviewId, pRow.id, req.user.id, purchase.order_id, req.user.full_name, rating, comment, variantLabel, JSON.stringify(photos), now, now)
  }

  const saved = db.prepare('SELECT * FROM product_reviews WHERE id = ?').get(reviewId)
  res.status(existing ? 200 : 201).json({
    review: hydrateReview(saved, req.user.id),
    summary: buildReviewSummary(pRow.id),
  })
})

app.delete('/api/admin/reviews/:id', requireAdmin, (req, res) => {
  const existing = db.prepare('SELECT id FROM product_reviews WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy đánh giá.' })
  db.prepare('DELETE FROM product_reviews WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ---------- Back-in-Stock Alerts (B6: Powered by A1 Variant Stock + A3 Mailer) ----------
function notifyRestockSubscribers(productIds) {
  const ids = Array.from(new Set((Array.isArray(productIds) ? productIds : [productIds]).filter(Boolean)))
  if (ids.length === 0) return 0

  let notified = 0
  const now = new Date().toISOString()
  for (const pid of ids) {
    const prod = db.prepare('SELECT id, name, slug, price FROM products WHERE id = ?').get(pid)
    if (!prod) continue
    const pendingSubs = db
      .prepare(`
        SELECT rs.id, rs.email, rs.color_name, rs.size
        FROM restock_subscriptions rs
        JOIN product_variant_stocks pvs
          ON pvs.product_id = rs.product_id
         AND pvs.color_name = rs.color_name
         AND pvs.size = rs.size
        WHERE rs.product_id = ? AND rs.notified_at IS NULL AND pvs.stock > 0
      `)
      .all(pid)

    const markSent = db.prepare('UPDATE restock_subscriptions SET notified_at = ? WHERE id = ? AND notified_at IS NULL')
    for (const sub of pendingSubs) {
      const upd = markSent.run(now, sub.id)
      if (!upd.changes) continue
      notified += 1
      void sendRestockAlertEmail({
        to: sub.email,
        productName: prod.name,
        productSlug: prod.slug,
        colorName: sub.color_name,
        size: sub.size,
        price: prod.price,
      })
    }
  }
  return notified
}

app.post('/api/products/:id/restock-alert', (req, res) => {
  const ip = getClientIp(req)
  const limit = hitRateLimit('restock:ip', ip, 12, AUTH_WINDOW_MS)
  if (limit.blocked) {
    return res.status(429).json({ error: 'Bạn đã gửi quá nhiều yêu cầu đăng ký. Vui lòng thử lại sau 15 phút.' })
  }

  const pRow = db.prepare('SELECT id, name, sizes_json FROM products WHERE id = ? OR slug = ?').get(req.params.id, req.params.id)
  if (!pRow) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' })

  const user = getAuthUser(req)
  const color = String(req.body?.color || '').trim()
  const size = String(req.body?.size || '').trim()
  const email = String(req.body?.email || user?.email || '').trim().toLowerCase()

  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Vui lòng nhập địa chỉ email hợp lệ.' })
  }

  let allowedSizes = []
  try { allowedSizes = JSON.parse(pRow.sizes_json || '[]') } catch { allowedSizes = [] }
  if (!size || !allowedSizes.includes(size)) {
    return res.status(400).json({ error: 'Kích cỡ không hợp lệ cho sản phẩm này.' })
  }

  const variant = db
    .prepare('SELECT color_name FROM product_variants WHERE product_id = ? AND color_name = ?')
    .get(pRow.id, color)
  if (!variant) {
    return res.status(400).json({ error: 'Màu sắc không tồn tại trên sản phẩm này.' })
  }

  const currentStock = getVariantStock(pRow.id, variant.color_name, size)
  if (currentStock > 0) {
    return res.status(400).json({ error: `Phiên bản ${variant.color_name} · cỡ ${size} hiện đang có sẵn (${currentStock} sản phẩm), bạn có thể đặt mua ngay.` })
  }

  const existing = db
    .prepare(`
      SELECT id FROM restock_subscriptions
      WHERE product_id = ? AND color_name = ? AND size = ? AND email = ? AND notified_at IS NULL
    `)
    .get(pRow.id, variant.color_name, size, email)

  if (existing) {
    return res.json({
      id: existing.id,
      alreadySubscribed: true,
      message: `Email ${email} đã đăng ký nhận thông báo khi ${variant.color_name} · cỡ ${size} có hàng trở lại.`,
    })
  }

  const id = `rst-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`
  db.prepare(`
    INSERT INTO restock_subscriptions (id, product_id, color_name, size, email, user_id, notified_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
  `).run(id, pRow.id, variant.color_name, size, email, user?.id ?? null, new Date().toISOString())

  res.status(201).json({
    id,
    alreadySubscribed: false,
    message: `Đã đăng ký! Chúng tôi sẽ gửi email tới ${email} ngay khi ${variant.color_name} · cỡ ${size} có hàng lại.`,
  })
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

// ---------- Shipping Quote (C3: GHN / GHTK / Quảng Ngãi Zone Matrix) ----------
app.post('/api/shipping/quote', async (req, res) => {
  const { city = 'Quảng Ngãi', district = '', subtotal = 0, itemCount = 1 } = req.body || {}
  const quote = await calculateShippingQuote({ city, district, subtotal, itemCount })
  res.json(quote)
})

// ---------- Orders ----------
// SECURITY: Only return orders belonging to the authenticated user_id (never leak guest orders by email!)
app.get('/api/orders/mine', requireAuth, (req, res) => {
  expireOverdueQrOrders()
  const rows = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user.id)
  res.json(rows.map(hydrateOrder))
})

// Collision-proof order code generator (never collides even if older rows are deleted)
function generateUniqueOrderCode() {
  const year = new Date().getFullYear()
  const rows = db.prepare('SELECT code FROM orders WHERE code LIKE ?').all(`NR-${year}-%`)
  let maxSeq = 842
  for (const r of rows) {
    const m = String(r.code || '').match(/(\d+)$/)
    if (m) maxSeq = Math.max(maxSeq, Number(m[1]))
  }
  for (let offset = 1; offset <= 20; offset++) {
    const candidate = `NR-${year}-${String(maxSeq + offset).padStart(4, '0')}`
    const exists = db.prepare('SELECT 1 FROM orders WHERE code = ?').get(candidate)
    if (!exists) return candidate
  }
  return `NR-${year}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
}

// Atomically cancel an order and restore exact (product, color, size) variant stock, sold_count, discount used_count & user total_spent
function rollbackOrderToCancelled(existing) {
  const items = db.prepare('SELECT product_id, color, size, quantity FROM order_items WHERE order_id = ?').all(existing.id)
  const restoreVariant = db.prepare(`
    INSERT INTO product_variant_stocks (product_id, color_name, size, stock)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(product_id, color_name, size) DO UPDATE SET stock = stock + excluded.stock
  `)
  const decSold = db.prepare('UPDATE products SET sold_count = MAX(0, sold_count - ?) WHERE id = ?')
  const prodExists = db.prepare('SELECT 1 FROM products WHERE id = ?')
  const touchedProducts = new Set()

  for (const it of items) {
    if (prodExists.get(it.product_id)) {
      restoreVariant.run(it.product_id, it.color, it.size, it.quantity)
      decSold.run(it.quantity, it.product_id)
      touchedProducts.add(it.product_id)
    }
  }
  for (const pid of touchedProducts) {
    syncProductTotalStock(pid)
  }

  if (existing.promo_code) {
    db.prepare('UPDATE discounts SET used_count = MAX(0, used_count - 1) WHERE UPPER(code) = UPPER(?)').run(existing.promo_code)
  }
  const nextPayStatus = existing.payment_status === 'Paid' ? 'Refunded' : 'Cancelled'
  db.prepare("UPDATE orders SET status = 'Cancelled', payment_status = ? WHERE id = ?").run(nextPayStatus, existing.id)

  if (existing.user_id) {
    recalculateUserTotalSpent(existing.user_id)
  }
  return Array.from(touchedProducts)
}

// Automatically cancel unpaid QR BankTransfer orders older than QR_EXPIRY_MINUTES (default 15m) & restore variant stock
export function expireOverdueQrOrders(nowMs = Date.now()) {
  const ttlMinutes = getQrExpiryMinutes()
  const ttlMs = ttlMinutes * 60 * 1000
  const pendingQrRows = db
    .prepare("SELECT * FROM orders WHERE payment_method IN ('BankTransfer', 'VNPay', 'MoMo') AND payment_status = 'Unpaid' AND status = 'Pending'")
    .all()

  const cancelledOrders = []
  const restockedProductIds = []
  for (const row of pendingQrRows) {
    const createdMs = new Date(row.created_at).getTime()
    if (!Number.isFinite(createdMs) || createdMs + ttlMs > nowMs) continue
    try {
      db.exec('BEGIN')
      const fresh = db.prepare('SELECT * FROM orders WHERE id = ?').get(row.id)
      if (!fresh || fresh.status !== 'Pending' || fresh.payment_status !== 'Unpaid') {
        db.exec('ROLLBACK')
        continue
      }
      const touched = rollbackOrderToCancelled(fresh)
      recordOrderEvent(fresh.id, {
        status: 'Cancelled',
        title: 'Tự động huỷ đơn QR quá hạn',
        note: `Quá thời hạn ${ttlMinutes} phút chưa thanh toán — đã hoàn lại tồn kho.`,
        actor: 'system',
      })
      db.exec('COMMIT')
      restockedProductIds.push(...touched)
      const cancelledRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(row.id)
      cancelledOrders.push(hydrateOrder(cancelledRow))
    } catch {
      try { db.exec('ROLLBACK') } catch { /* ignore */ }
    }
  }

  if (restockedProductIds.length > 0) {
    notifyRestockSubscribers(restockedProductIds)
  }
  for (const ord of cancelledOrders) {
    void sendOrderStatusEmail(
      ord,
      `Phiên thanh toán QR đã quá thời hạn ${ttlMinutes} phút chưa hoàn tất nên hệ thống tự động huỷ đơn và hoàn lại tồn kho.`,
    )
  }
  return cancelledOrders
}

// Safe guest order lookup requiring BOTH order code AND matching phone or email (rate-limited)
app.post('/api/orders/lookup', (req, res) => {
  expireOverdueQrOrders()
  const ip = getClientIp(req)
  const limit = hitRateLimit('lookup:ip', ip, 15, AUTH_WINDOW_MS)
  if (limit.blocked) {
    return res.status(429).json({ error: 'Bạn đã tra cứu quá nhiều lần. Vui lòng thử lại sau 15 phút.' })
  }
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

// Retrieve a single pending/paid order securely (prefers X-Payment-Token header, uses timing-safe compare)
app.get('/api/orders/:id', (req, res) => {
  expireOverdueQrOrders()
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!row) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' })
  const user = getAuthUser(req)
  const reqToken = String(req.headers['x-payment-token'] || '')
  const isOwner = user && (row.user_id === user.id || user.role === 'Admin' || user.role === 'Staff')
  const hasValidToken = Boolean(row.payment_token && reqToken && safeTokenEqual(row.payment_token, reqToken))
  if (!isOwner && !hasValidToken) {
    return res.status(403).json({ error: 'Không có quyền xem đơn hàng này.' })
  }
  const hydrated = hydrateOrder(row)
  if (hasValidToken || isOwner) hydrated.paymentToken = row.payment_token || undefined
  res.json(hydrated)
})

app.post('/api/orders', async (req, res) => {
  expireOverdueQrOrders()
  const user = getAuthUser(req)
  const {
    customerName, customerEmail, customerPhone, address, district = '', city,
    paymentMethod, promoCode, deliverySlot, giftWrap, cardLast4, items,
  } = req.body || {}
  if (!customerName || !String(customerName).trim() || !customerEmail || !customerPhone || !address || !String(address).trim() || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Thiếu thông tin giao nhận hoặc giỏ hàng trống.' })
  }
  if (!isValidEmail(customerEmail)) {
    return res.status(400).json({ error: 'Địa chỉ email nhận biên lai không hợp lệ.' })
  }
  if (!isValidVnPhone(customerPhone)) {
    return res.status(400).json({ error: 'Số điện thoại nhận hàng không hợp lệ (số di động hoặc máy bàn Việt Nam).' })
  }

  const method = ['COD', 'BankTransfer', 'Card', 'VNPay', 'MoMo'].includes(paymentMethod) ? paymentMethod : 'COD'
  if (method === 'Card') {
    if (!ALLOW_DEMO_PAYMENT) {
      return res.status(400).json({ error: 'Thanh toán thẻ trực tuyến chưa được kích hoạt trong môi trường thực tế.' })
    }
    if (!/^\d{4}$/.test(String(cardLast4 || '').trim())) {
      return res.status(400).json({ error: 'Thông tin thẻ thanh toán không hợp lệ.' })
    }
  }

  // Compute shipping quote BEFORE opening SQLite transaction (never hold BEGIN across async I/O)
  let estSubtotal = 0
  let estItemCount = 0
  for (const reqItem of items) {
    const pRow = db.prepare('SELECT price FROM products WHERE id = ?').get(reqItem.productId)
    const qty = Math.max(1, Math.trunc(Number(reqItem.quantity) || 1))
    if (pRow) estSubtotal += Number(pRow.price) * qty
    estItemCount += qty
  }
  const shippingQuote = await calculateShippingQuote({
    city: String(city || 'Quảng Ngãi').trim(),
    district: String(district || address || '').trim(),
    subtotal: estSubtotal,
    itemCount: estItemCount,
  })

  try {
    db.exec('BEGIN')
    const resolvedItems = []
    const requestedByVariant = new Map()
    const touchedProducts = new Set()
    let subtotal = 0

    // Strictly validate product, color, size, integer qty >= 1 and exact (color, size) variant stock BEFORE deducting
    for (const reqItem of items) {
      const pRow = db.prepare('SELECT * FROM products WHERE id = ?').get(reqItem.productId)
      if (!pRow) throw new Error(`Sản phẩm không còn tồn tại trong hệ thống (${reqItem.productId}).`)

      const rawQty = Number(reqItem.quantity)
      if (!Number.isInteger(rawQty) || rawQty < 1 || rawQty > 50) {
        throw new Error(`Số lượng sản phẩm "${pRow.name}" phải là số nguyên từ 1 đến 50.`)
      }

      let allowedSizes = []
      try { allowedSizes = JSON.parse(pRow.sizes_json || '[]') } catch { allowedSizes = [] }
      const reqSize = String(reqItem.size || '').trim()
      if (!reqSize || !allowedSizes.includes(reqSize)) {
        throw new Error(`Kích cỡ "${reqSize || '(trống)'}" không hợp lệ cho "${pRow.name}" (chỉ hỗ trợ: ${allowedSizes.join(', ')}).`)
      }

      const reqColor = String(reqItem.color || '').trim()
      const variant = db
        .prepare('SELECT color_name, image_url FROM product_variants WHERE product_id = ? AND color_name = ?')
        .get(pRow.id, reqColor)
      if (!variant) {
        const validColors = db
          .prepare('SELECT color_name FROM product_variants WHERE product_id = ? ORDER BY sort_order ASC')
          .all(pRow.id)
          .map((v) => v.color_name)
        throw new Error(`Màu sắc "${reqColor || '(trống)'}" không tồn tại cho "${pRow.name}" (màu hợp lệ: ${validColors.join(', ')}).`)
      }

      const available = getVariantStock(pRow.id, variant.color_name, reqSize)
      const variantKey = `${pRow.id}__${variant.color_name}__${reqSize}`
      const prevTotal = requestedByVariant.get(variantKey) || 0
      const nextTotal = prevTotal + rawQty
      if (nextTotal > available) {
        throw new Error(`"${pRow.name}" (${variant.color_name} · cỡ ${reqSize}) chỉ còn ${available} sản phẩm trong kho (bạn đang đặt ${nextTotal}).`)
      }
      requestedByVariant.set(variantKey, nextTotal)
      touchedProducts.add(pRow.id)

      subtotal += pRow.price * rawQty
      resolvedItems.push({
        productId: pRow.id,
        name: pRow.name,
        image: variant.image_url || '',
        size: reqSize,
        color: variant.color_name,
        price: pRow.price,
        quantity: rawQty,
      })
    }

    const promoCheck = evaluateDiscount(promoCode, subtotal)
    if (promoCode && String(promoCode).trim() && promoCheck.error) {
      throw new Error(promoCheck.error)
    }
    const { discount, amount: discountAmount } = promoCheck
    const shippingFee = subtotal >= shippingQuote.freeShipThreshold ? 0 : shippingQuote.baseFee
    const total = Math.max(0, subtotal - discountAmount + shippingFee)

    const orderId = `ord-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`
    const orderCode = generateUniqueOrderCode()
    const createdAt = new Date().toISOString()
    const paymentToken = crypto.randomBytes(24).toString('hex')

    const paymentStatus = method === 'Card' ? 'Paid' : (method === 'BankTransfer' || method === 'VNPay' || method === 'MoMo') ? 'Unpaid' : 'COD'
    const initialStatus = method === 'Card' ? 'Processing' : 'Pending'
    const transactionId = method === 'Card'
      ? `DEMO-CARD-${String(cardLast4).trim()}-${Date.now().toString().slice(-5)}`
      : null

    db.prepare(`
      INSERT INTO orders (
        id, code, user_id, customer_name, customer_email, customer_phone, address, city,
        payment_method, payment_status, transaction_id, payment_token, shipping_carrier, delivery_slot, gift_wrap,
        subtotal, discount_amount, shipping_fee, total, promo_code, status, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      orderId, orderCode, user?.id ?? null,
      String(customerName).trim().slice(0, 120), String(customerEmail).trim().slice(0, 160), String(customerPhone).trim().slice(0, 30),
      String(address).trim().slice(0, 240), String(city || 'Quảng Ngãi').trim().slice(0, 80),
      method, paymentStatus, transactionId, paymentToken, shippingQuote.carrier,
      String(deliverySlot || 'Sáng (08:30 – 12:00)').slice(0, 80), giftWrap ? 1 : 0,
      subtotal, discountAmount, shippingFee, total, discount?.code ?? null, initialStatus, createdAt,
    )

    const insItem = db.prepare(`
      INSERT INTO order_items (order_id, product_id, name, image, size, color, price, quantity)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const decVariantStock = db.prepare(`
      UPDATE product_variant_stocks
      SET stock = stock - ?
      WHERE product_id = ? AND color_name = ? AND size = ? AND stock >= ?
    `)
    const incSold = db.prepare('UPDATE products SET sold_count = sold_count + ? WHERE id = ?')

    for (const it of resolvedItems) {
      insItem.run(orderId, it.productId, it.name, it.image, it.size, it.color, it.price, it.quantity)
      const resUpd = decVariantStock.run(it.quantity, it.productId, it.color, it.size, it.quantity)
      if (!resUpd.changes) {
        throw new Error(`Không đủ tồn kho cho "${it.name}" (${it.color} · cỡ ${it.size}).`)
      }
      incSold.run(it.quantity, it.productId)
    }
    for (const pid of touchedProducts) {
      syncProductTotalStock(pid)
    }

    if (discount) {
      db.prepare('UPDATE discounts SET used_count = used_count + 1 WHERE id = ?').run(discount.id)
    }
    recordOrderEvent(orderId, {
      status: initialStatus,
      title: `Đặt hàng thành công (${orderCode})`,
      note:
        method === 'Card'
          ? 'Đã thanh toán thẻ — đơn hàng chuyển sang bước chuẩn bị tại Atelier.'
          : method === 'BankTransfer'
            ? 'Đang chờ xác nhận chuyển khoản QR (giữ kho 15 phút).'
            : 'Thanh toán khi nhận hàng (COD) — đang chờ xác nhận.',
      actor: user ? user.email : 'guest',
      createdAt,
    })
    // Note (A4): users.total_spent is ONLY accumulated once an order transitions to 'Delivered'

    db.exec('COMMIT')
    const saved = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)
    const hydrated = hydrateOrder(saved)
    hydrated.paymentToken = paymentToken
    if (method === 'BankTransfer') {
      hydrated.vietQr = buildVietQr(orderCode, total, createdAt)
    } else if (method === 'VNPay') {
      hydrated.paymentGateway = buildVnPaySession({ order: hydrated, clientIp: getClientIp(req) })
    } else if (method === 'MoMo') {
      hydrated.paymentGateway = await buildMoMoSession({ order: hydrated })
    }
    void sendOrderConfirmationEmail(hydrated)
    res.status(201).json(hydrated)
  } catch (err) {
    db.exec('ROLLBACK')
    res.status(400).json({ error: err.message || 'Không thể tạo đơn hàng.' })
  }
})

// Protected payment confirmation:
// - Real VietQR (VIETQR_ACCOUNT_NO configured): ONLY Admin/Staff (or verified bank webhook) can mark Paid
// - Sandbox/Demo mode: requires timing-safe paymentToken OR Owner/Admin + checks QR expiry
app.post('/api/orders/:id/verify-payment', (req, res) => {
  expireOverdueQrOrders()
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!row) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' })

  const user = getAuthUser(req)
  const reqToken = String(req.headers['x-payment-token'] || req.body?.paymentToken || '')
  const isAdmin = Boolean(user && (user.role === 'Admin' || user.role === 'Staff'))
  const isOwner = Boolean(user && row.user_id && row.user_id === user.id)
  const hasToken = Boolean(row.payment_token && reqToken && safeTokenEqual(row.payment_token, reqToken))
  const isRealBankMode = Boolean(process.env.VIETQR_ACCOUNT_NO?.trim())

  if (isRealBankMode && !isAdmin) {
    return res.status(403).json({
      error: 'Giao dịch chuyển khoản ngân hàng thật sẽ được cửa hàng/đối soát ngân hàng tự động xác nhận sau khi nhận tiền.',
    })
  }
  if (!isRealBankMode && !ALLOW_DEMO_PAYMENT && !isAdmin) {
    return res.status(403).json({ error: 'Chế độ xác nhận thanh toán demo đã tắt trong môi trường thực tế.' })
  }
  if (!isAdmin && !isOwner && !hasToken) {
    return res.status(403).json({ error: 'Thiếu mã xác thực phiên thanh toán hợp lệ.' })
  }
  if (row.status === 'Cancelled') {
    return res.status(400).json({ error: 'Đơn hàng đã bị huỷ (hoặc quá hạn QR 15 phút), không thể xác nhận thanh toán.' })
  }
  if (row.payment_status === 'Paid') {
    return res.json(hydrateOrder(row))
  }

  const createdMs = new Date(row.created_at).getTime()
  const expired = Date.now() > createdMs + getQrExpiryMinutes() * 60 * 1000
  if (expired && !isAdmin) {
    return res.status(400).json({ error: `Phiên QR đã hết hạn (quá ${getQrExpiryMinutes()} phút) và đơn đã tự huỷ. Vui lòng đặt lại đơn mới.` })
  }

  const txnId = isRealBankMode
    ? `BANK-CONFIRMED-${Date.now().toString().slice(-6)}`
    : `DEMO-QR-${Date.now().toString().slice(-6)}`
  db.prepare("UPDATE orders SET payment_status = 'Paid', status = 'Processing', transaction_id = ? WHERE id = ?").run(txnId, row.id)
  recordOrderEvent(row.id, {
    status: 'Processing',
    title: 'Xác nhận thanh toán QR thành công',
    note: `Mã giao dịch: ${txnId}. Atelier bắt đầu chuẩn bị đơn hàng.`,
    actor: isAdmin ? req.user.email : 'payment',
  })
  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(row.id)
  const hydrated = hydrateOrder(updated)
  void sendOrderStatusEmail(hydrated, 'Thanh toán đã được xác nhận. Atelier đang tiến hành chuẩn bị đơn hàng của bạn.')
  res.json(hydrated)
})

// Allow customer (with valid paymentToken or logged-in owner) to cancel a Pending unpaid order and restore stock
app.post('/api/orders/:id/cancel-pending', (req, res) => {
  expireOverdueQrOrders()
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!row) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' })

  const user = getAuthUser(req)
  const reqToken = String(req.headers['x-payment-token'] || req.body?.paymentToken || '')
  const isAdmin = Boolean(user && (user.role === 'Admin' || user.role === 'Staff'))
  const isOwner = Boolean(user && row.user_id && row.user_id === user.id)
  const hasToken = Boolean(row.payment_token && reqToken && safeTokenEqual(row.payment_token, reqToken))

  if (!isAdmin && !isOwner && !hasToken) {
    return res.status(403).json({ error: 'Không có quyền huỷ đơn hàng này.' })
  }
  if (row.status === 'Cancelled') {
    return res.json(hydrateOrder(row))
  }
  if (row.status !== 'Pending') {
    return res.status(400).json({ error: 'Chỉ có thể tự huỷ đơn hàng đang ở trạng thái Chờ xác nhận.' })
  }

  try {
    db.exec('BEGIN')
    const touched = rollbackOrderToCancelled(row)
    recordOrderEvent(row.id, {
      status: 'Cancelled',
      title: 'Khách hàng tự huỷ đơn chờ thanh toán',
      note: 'Toàn bộ sản phẩm đã được hoàn lại kho.',
      actor: user ? user.email : 'customer',
    })
    db.exec('COMMIT')
    notifyRestockSubscribers(touched)
    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(row.id)
    const hydrated = hydrateOrder(updated)
    void sendOrderStatusEmail(hydrated, 'Đơn hàng đã được huỷ theo yêu cầu của quý khách và hoàn lại tồn kho.')
    res.json(hydrated)
  } catch (err) {
    db.exec('ROLLBACK')
    res.status(400).json({ error: err.message || 'Không thể huỷ đơn hàng.' })
  }
})

// ---------- Bank Transfer Auto-Reconciliation Webhooks (C1: SePay & Casso) ----------
function extractOrderCodeFromMemo(memo) {
  const raw = String(memo || '').toUpperCase()
  const match = raw.match(/NR[\s-]?(\d{4})[\s-]?([A-Z0-9]{4,8})/)
  if (!match) return null
  return `NR-${match[1]}-${match[2]}`
}

function reconcileBankTransfer({ provider, externalId, amount, memo }) {
  const safeProvider = provider === 'casso' ? 'casso' : 'sepay'
  const extId = String(externalId || '').trim()
  const safeAmount = Math.round(Number(amount) || 0)
  const safeMemo = String(memo || '').slice(0, 400)

  if (!extId) {
    return { matched: false, outcome: 'invalid_id' }
  }

  const dup = db
    .prepare('SELECT id, order_id, order_code, outcome FROM webhook_transactions WHERE provider = ? AND external_id = ?')
    .get(safeProvider, extId)
  if (dup) {
    return { matched: dup.outcome === 'matched', duplicate: true, outcome: dup.outcome, orderCode: dup.order_code }
  }

  const extractedCode = extractOrderCodeFromMemo(safeMemo)
  const compactCode = extractedCode ? extractedCode.replace(/-/g, '') : ''
  const orderRow = compactCode
    ? db.prepare("SELECT * FROM orders WHERE UPPER(REPLACE(code, '-', '')) = ?").get(compactCode)
    : null

  const logId = `wh-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`
  const now = new Date().toISOString()

  if (!orderRow) {
    db.prepare(`
      INSERT INTO webhook_transactions (id, provider, external_id, order_id, order_code, amount, memo, outcome, created_at)
      VALUES (?, ?, ?, NULL, ?, ?, ?, 'unmatched', ?)
    `).run(logId, safeProvider, extId, extractedCode, safeAmount, safeMemo, now)
    return { matched: false, outcome: 'unmatched', orderCode: extractedCode }
  }

  if (orderRow.status === 'Cancelled') {
    db.prepare(`
      INSERT INTO webhook_transactions (id, provider, external_id, order_id, order_code, amount, memo, outcome, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'order_cancelled', ?)
    `).run(logId, safeProvider, extId, orderRow.id, orderRow.code, safeAmount, safeMemo, now)
    return { matched: false, outcome: 'order_cancelled', orderCode: orderRow.code }
  }

  if (orderRow.payment_status === 'Paid') {
    db.prepare(`
      INSERT INTO webhook_transactions (id, provider, external_id, order_id, order_code, amount, memo, outcome, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'already_paid', ?)
    `).run(logId, safeProvider, extId, orderRow.id, orderRow.code, safeAmount, safeMemo, now)
    return { matched: false, outcome: 'already_paid', orderCode: orderRow.code }
  }

  if (safeAmount < orderRow.total) {
    db.exec('BEGIN')
    try {
      db.prepare(`
        INSERT INTO webhook_transactions (id, provider, external_id, order_id, order_code, amount, memo, outcome, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'underpaid', ?)
      `).run(logId, safeProvider, extId, orderRow.id, orderRow.code, safeAmount, safeMemo, now)
      recordOrderEvent(orderRow.id, {
        status: orderRow.status,
        title: `Chuyển khoản chưa đủ số tiền (${safeProvider.toUpperCase()})`,
        note: `Nhận ${new Intl.NumberFormat('vi-VN').format(safeAmount)}₫ / cần ${new Intl.NumberFormat('vi-VN').format(orderRow.total)}₫ (Mã GD ${extId}).`,
        actor: safeProvider,
        createdAt: now,
      })
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
    return { matched: false, outcome: 'underpaid', orderCode: orderRow.code }
  }

  const txnId = `${safeProvider.toUpperCase()}-${extId}`.slice(0, 64)
  const nextStatus = orderRow.status === 'Pending' ? 'Processing' : orderRow.status

  db.exec('BEGIN')
  try {
    db.prepare("UPDATE orders SET payment_status = 'Paid', status = ?, transaction_id = ? WHERE id = ?").run(
      nextStatus,
      txnId,
      orderRow.id,
    )
    db.prepare(`
      INSERT INTO webhook_transactions (id, provider, external_id, order_id, order_code, amount, memo, outcome, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'matched', ?)
    `).run(logId, safeProvider, extId, orderRow.id, orderRow.code, safeAmount, safeMemo, now)
    recordOrderEvent(orderRow.id, {
      status: nextStatus,
      title: `Tự động xác nhận chuyển khoản (${safeProvider.toUpperCase()})`,
      note: `Đã nhận đủ ${new Intl.NumberFormat('vi-VN').format(safeAmount)}₫ · Mã giao dịch: ${txnId}.`,
      actor: safeProvider,
      createdAt: now,
    })
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderRow.id)
  const hydrated = hydrateOrder(updated)
  void sendOrderStatusEmail(
    hydrated,
    `Hệ thống đã tự động đối soát chuyển khoản thành công qua ${safeProvider.toUpperCase()} (Mã GD: ${txnId}).`,
  )
  return { matched: true, outcome: 'matched', orderId: orderRow.id, orderCode: orderRow.code, transactionId: txnId }
}

function handleSePayWebhook(req, res) {
  const expectedKey = process.env.SEPAY_WEBHOOK_API_KEY?.trim()
  if (!expectedKey) {
    return res.status(503).json({ error: 'Webhook SePay chưa được cấu hình (thiếu SEPAY_WEBHOOK_API_KEY trong .env).' })
  }
  const authHeader = String(req.headers.authorization || '').trim()
  const supplied = authHeader.toLowerCase().startsWith('apikey ')
    ? authHeader.slice(7).trim()
    : String(req.headers['x-webhook-secret'] || '').trim()
  if (!supplied || !safeTokenEqual(supplied, expectedKey)) {
    return res.status(401).json({ error: 'Xác thực webhook SePay không hợp lệ.' })
  }

  const payload = req.body || {}
  if (payload.transferType && String(payload.transferType).toLowerCase() !== 'in') {
    return res.json({ success: true, ignored: true, reason: 'outbound_transfer' })
  }
  const result = reconcileBankTransfer({
    provider: 'sepay',
    externalId: payload.id || payload.referenceCode || payload.transactionCode,
    amount: payload.transferAmount ?? payload.amount,
    memo: payload.content || payload.description || payload.code || '',
  })
  res.json({ success: true, provider: 'sepay', ...result })
}

function handleCassoWebhook(req, res) {
  const expectedToken = process.env.CASSO_SECURE_TOKEN?.trim()
  if (!expectedToken) {
    return res.status(503).json({ error: 'Webhook Casso chưa được cấu hình (thiếu CASSO_SECURE_TOKEN trong .env).' })
  }
  const supplied = String(req.headers['secure-token'] || req.headers['x-webhook-secret'] || '').trim()
  if (!supplied || !safeTokenEqual(supplied, expectedToken)) {
    return res.status(401).json({ error: 'Xác thực webhook Casso không hợp lệ.' })
  }

  const txns = Array.isArray(req.body?.data) ? req.body.data : []
  const results = []
  for (const tx of txns) {
    const amt = Number(tx?.amount || 0)
    if (amt <= 0) continue
    results.push(
      reconcileBankTransfer({
        provider: 'casso',
        externalId: tx.tid || tx.id,
        amount: amt,
        memo: tx.description || tx.content || '',
      }),
    )
  }
  res.json({ success: true, provider: 'casso', processed: results.length, results })
}

app.post('/api/webhooks/sepay', handleSePayWebhook)
app.post('/api/webhooks/casso', handleCassoWebhook)
app.post('/api/webhooks/bank-transfer', (req, res) => {
  if (req.headers['secure-token'] || Array.isArray(req.body?.data)) {
    return handleCassoWebhook(req, res)
  }
  return handleSePayWebhook(req, res)
})

// ---------- Payment Gateways (C2: VNPay HMAC-SHA512, MoMo HMAC-SHA256 & Safe Sandbox) ----------
app.get('/api/payments/config', (_req, res) => {
  res.json({
    vnpayMode: isVnPayConfigured() ? 'live' : 'sandbox',
    momoMode: isMoMoConfigured() ? 'live' : 'sandbox',
    vietQrMode: process.env.VIETQR_ACCOUNT_NO?.trim() ? 'live' : 'sandbox',
    bankWebhookEnabled: Boolean(process.env.SEPAY_WEBHOOK_API_KEY?.trim() || process.env.CASSO_SECURE_TOKEN?.trim()),
  })
})

function finalizeGatewayOrder({ orderRow, provider, txnId, amount, actor }) {
  if (orderRow.status === 'Cancelled') return { ok: false, code: 'order_cancelled' }
  if (orderRow.payment_status === 'Paid') return { ok: true, alreadyPaid: true, order: hydrateOrder(orderRow) }
  if (Number(amount) < Number(orderRow.total)) return { ok: false, code: 'invalid_amount' }

  const nextStatus = orderRow.status === 'Pending' ? 'Processing' : orderRow.status
  db.exec('BEGIN')
  try {
    db.prepare("UPDATE orders SET payment_status = 'Paid', status = ?, transaction_id = ? WHERE id = ?").run(
      nextStatus,
      txnId,
      orderRow.id,
    )
    recordOrderEvent(orderRow.id, {
      status: nextStatus,
      title: `Thanh toán ${provider} thành công`,
      note: `Mã giao dịch: ${txnId} · Số tiền: ${new Intl.NumberFormat('vi-VN').format(amount)}₫.`,
      actor,
    })
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderRow.id)
  const hydrated = hydrateOrder(updated)
  void sendOrderStatusEmail(hydrated, `Thanh toán qua cổng ${provider} thành công (Mã GD: ${txnId}).`)
  return { ok: true, alreadyPaid: false, order: hydrated }
}

app.get('/api/payments/vnpay-ipn', (req, res) => {
  const check = verifyVnPayCallback(req.query)
  if (!check.valid) return res.json({ RspCode: '97', Message: 'Invalid signature' })

  const orderRow = db.prepare('SELECT * FROM orders WHERE UPPER(code) = UPPER(?)').get(check.orderCode)
  if (!orderRow) return res.json({ RspCode: '01', Message: 'Order not found' })
  if (check.amount !== orderRow.total) return res.json({ RspCode: '04', Message: 'Invalid amount' })
  if (orderRow.payment_status === 'Paid') return res.json({ RspCode: '02', Message: 'Order already confirmed' })

  if (check.responseCode !== '00' || check.transactionStatus !== '00') {
    recordOrderEvent(orderRow.id, {
      status: orderRow.status,
      title: 'Thanh toán VNPay không thành công',
      note: `Mã phản hồi VNPay: ${check.responseCode || 'unknown'}`,
      actor: 'vnpay',
    })
    return res.json({ RspCode: '00', Message: 'Confirm failed status recorded' })
  }

  const txnId = `VNPAY-${check.transactionNo || Date.now()}`
  const outcome = finalizeGatewayOrder({ orderRow, provider: 'VNPay', txnId, amount: check.amount, actor: 'vnpay' })
  if (!outcome.ok) return res.json({ RspCode: '02', Message: outcome.code })
  res.json({ RspCode: '00', Message: 'Confirm Success' })
})

app.get('/api/payments/vnpay-return', (req, res) => {
  const siteUrl = (process.env.SITE_URL || 'http://localhost:5174').replace(/\/$/, '')
  const check = verifyVnPayCallback(req.query)
  if (!check.valid) {
    return res.redirect(`${siteUrl}/checkout?gatewayResult=invalid`)
  }
  const orderRow = db.prepare('SELECT * FROM orders WHERE UPPER(code) = UPPER(?)').get(check.orderCode)
  if (!orderRow) {
    return res.redirect(`${siteUrl}/checkout?gatewayResult=notfound`)
  }
  if (check.responseCode === '00' && check.amount === orderRow.total) {
    const txnId = `VNPAY-${check.transactionNo || Date.now()}`
    finalizeGatewayOrder({ orderRow, provider: 'VNPay', txnId, amount: check.amount, actor: 'vnpay' })
    return res.redirect(`${siteUrl}/checkout?gatewayResult=success&orderId=${encodeURIComponent(orderRow.id)}&token=${encodeURIComponent(orderRow.payment_token || '')}`)
  }
  return res.redirect(`${siteUrl}/checkout?gatewayResult=failed&orderId=${encodeURIComponent(orderRow.id)}&token=${encodeURIComponent(orderRow.payment_token || '')}`)
})

app.post('/api/payments/momo-ipn', (req, res) => {
  const check = verifyMoMoCallback(req.body)
  if (!check.valid) return res.status(400).json({ error: 'Chữ ký MoMo không hợp lệ.' })

  const orderRow = db.prepare('SELECT * FROM orders WHERE UPPER(code) = UPPER(?)').get(check.orderCode)
  if (!orderRow) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' })
  if (check.amount !== orderRow.total) return res.status(400).json({ error: 'Số tiền không khớp.' })

  if (check.resultCode !== 0) {
    recordOrderEvent(orderRow.id, {
      status: orderRow.status,
      title: 'Thanh toán MoMo chưa hoàn tất',
      note: `Mã phản hồi MoMo: ${check.resultCode}`,
      actor: 'momo',
    })
    return res.status(200).json({ ok: true, paid: false })
  }

  const txnId = `MOMO-${check.transId || Date.now()}`
  const outcome = finalizeGatewayOrder({ orderRow, provider: 'MoMo', txnId, amount: check.amount, actor: 'momo' })
  if (!outcome.ok) return res.status(400).json({ error: outcome.code })
  res.json({ ok: true, paid: true, transactionId: txnId })
})

app.get('/api/payments/momo-return', (req, res) => {
  const siteUrl = (process.env.SITE_URL || 'http://localhost:5174').replace(/\/$/, '')
  const check = verifyMoMoCallback(req.query)
  const orderRow = check.orderCode
    ? db.prepare('SELECT * FROM orders WHERE UPPER(code) = UPPER(?)').get(check.orderCode)
    : null
  if (check.valid && orderRow && check.resultCode === 0 && check.amount === orderRow.total) {
    const txnId = `MOMO-${check.transId || Date.now()}`
    finalizeGatewayOrder({ orderRow, provider: 'MoMo', txnId, amount: check.amount, actor: 'momo' })
    return res.redirect(`${siteUrl}/checkout?gatewayResult=success&orderId=${encodeURIComponent(orderRow.id)}&token=${encodeURIComponent(orderRow.payment_token || '')}`)
  }
  return res.redirect(`${siteUrl}/checkout?gatewayResult=failed${orderRow ? `&orderId=${encodeURIComponent(orderRow.id)}&token=${encodeURIComponent(orderRow.payment_token || '')}` : ''}`)
})

app.post('/api/payments/sandbox-complete', (req, res) => {
  expireOverdueQrOrders()
  const { orderId, result = 'success' } = req.body || {}
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)
  if (!row) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' })
  if (!['VNPay', 'MoMo'].includes(row.payment_method)) {
    return res.status(400).json({ error: 'Đơn hàng không thuộc cổng VNPay hoặc MoMo.' })
  }
  const isLive = row.payment_method === 'VNPay' ? isVnPayConfigured() : isMoMoConfigured()
  if (isLive || !ALLOW_DEMO_PAYMENT) {
    return res.status(403).json({ error: 'Cổng thanh toán đang ở chế độ thực tế — không thể xác nhận bằng chế độ Sandbox.' })
  }

  const user = getAuthUser(req)
  const reqToken = String(req.headers['x-payment-token'] || req.body?.paymentToken || '')
  const isAdmin = Boolean(user && (user.role === 'Admin' || user.role === 'Staff'))
  const isOwner = Boolean(user && row.user_id && row.user_id === user.id)
  const hasToken = Boolean(row.payment_token && reqToken && safeTokenEqual(row.payment_token, reqToken))
  if (!isAdmin && !isOwner && !hasToken) {
    return res.status(403).json({ error: 'Thiếu mã xác thực phiên thanh toán hợp lệ.' })
  }
  if (row.status === 'Cancelled') {
    return res.status(400).json({ error: 'Đơn hàng đã bị huỷ, không thể hoàn tất thanh toán.' })
  }

  if (result === 'cancel') {
    db.exec('BEGIN')
    let touched = []
    try {
      touched = rollbackOrderToCancelled(row)
      recordOrderEvent(row.id, {
        status: 'Cancelled',
        title: `Huỷ thanh toán ${row.payment_method} (Sandbox)`,
        note: 'Khách huỷ tại cổng thanh toán — đã hoàn kho.',
        actor: user ? user.email : 'customer',
      })
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      return res.status(400).json({ error: err.message })
    }
    notifyRestockSubscribers(touched)
    const cancelled = hydrateOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(row.id))
    void sendOrderStatusEmail(cancelled, `Giao dịch ${row.payment_method} đã được huỷ và hoàn lại tồn kho.`)
    return res.json(cancelled)
  }

  const txnId = `DEMO-${row.payment_method.toUpperCase()}-${Date.now().toString().slice(-6)}`
  const outcome = finalizeGatewayOrder({
    orderRow: row,
    provider: `${row.payment_method} (Sandbox)`,
    txnId,
    amount: row.total,
    actor: user ? user.email : 'sandbox',
  })
  if (!outcome.ok) return res.status(400).json({ error: 'Không thể hoàn tất thanh toán.' })
  res.json(outcome.order)
})

// ---------- Return & Exchange Requests (C5: Customer photo request + Admin review) ----------
function hydrateReturnRequest(row) {
  let photos = []
  try { photos = JSON.parse(row.photos_json || '[]') } catch { photos = [] }
  return {
    id: row.id,
    orderId: row.order_id,
    orderCode: row.order_code,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    type: row.type === 'refund' ? 'refund' : 'exchange',
    reason: row.reason,
    photos: Array.isArray(photos) ? photos : [],
    status: row.status,
    adminNote: row.admin_note || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

app.post('/api/returns/upload', requireAuth, (req, res, next) => {
  const limit = hitRateLimit('return-upload:user', req.user.id, 15, AUTH_WINDOW_MS)
  if (limit.blocked) {
    return res.status(429).json({ error: 'Bạn đã tải quá nhiều ảnh. Vui lòng thử lại sau 15 phút.' })
  }
  upload.single('image')(req, res, (err) => {
    if (err) return next(err)
    if (!req.file) return res.status(400).json({ error: 'Không có tệp ảnh được tải lên.' })
    res.status(201).json({ url: `/uploads/${req.file.filename}` })
  })
})

app.get('/api/returns/mine', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM return_requests WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user.id)
  res.json(rows.map(hydrateReturnRequest))
})

app.post('/api/orders/:id/return-request', requireAuth, (req, res) => {
  const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!orderRow) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' })
  if (orderRow.user_id !== req.user.id) {
    return res.status(403).json({ error: 'Bạn không có quyền gửi yêu cầu đổi trả cho đơn hàng này.' })
  }
  if (orderRow.status !== 'Delivered') {
    return res.status(400).json({ error: 'Chỉ có thể gửi yêu cầu đổi/trả cho đơn hàng đã giao thành công.' })
  }

  const activeReq = db
    .prepare("SELECT id FROM return_requests WHERE order_id = ? AND status IN ('Pending', 'Approved')")
    .get(orderRow.id)
  if (activeReq) {
    return res.status(409).json({ error: 'Đơn hàng này đã có yêu cầu đổi trả đang được xử lý.' })
  }

  const type = req.body?.type === 'refund' ? 'refund' : 'exchange'
  const reason = String(req.body?.reason || '').trim()
  const rawPhotos = Array.isArray(req.body?.photos) ? req.body.photos : []
  if (reason.length < 10 || reason.length > 1500) {
    return res.status(400).json({ error: 'Vui lòng mô tả lý do đổi/trả rõ ràng (từ 10 đến 1.500 ký tự).' })
  }
  if (rawPhotos.length > 4) {
    return res.status(400).json({ error: 'Chỉ đính kèm tối đa 4 ảnh minh hoạ.' })
  }
  const photos = []
  for (const u of rawPhotos) {
    const clean = String(u || '').trim()
    if (!clean) continue
    if (!/^\/uploads\/[a-zA-Z0-9._-]+$/.test(clean)) {
      return res.status(400).json({ error: 'Đường dẫn ảnh không hợp lệ. Vui lòng tải ảnh trực tiếp từ thiết bị.' })
    }
    photos.push(clean)
  }

  const id = `ret-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`
  const now = new Date().toISOString()
  db.exec('BEGIN')
  try {
    db.prepare(`
      INSERT INTO return_requests (
        id, order_id, order_code, user_id, customer_name, customer_email,
        type, reason, photos_json, status, admin_note, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', '', ?, ?)
    `).run(id, orderRow.id, orderRow.code, req.user.id, req.user.full_name, req.user.email, type, reason, JSON.stringify(photos), now, now)

    recordOrderEvent(orderRow.id, {
      status: orderRow.status,
      title: type === 'refund' ? 'Khách gửi yêu cầu trả hàng & hoàn tiền' : 'Khách gửi yêu cầu đổi size / sản phẩm',
      note: reason.slice(0, 220),
      actor: req.user.email,
      createdAt: now,
    })
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    return res.status(400).json({ error: err.message || 'Không thể gửi yêu cầu đổi trả.' })
  }

  const saved = db.prepare('SELECT * FROM return_requests WHERE id = ?').get(id)
  res.status(201).json(hydrateReturnRequest(saved))
})

app.get('/api/admin/returns', requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT * FROM return_requests ORDER BY created_at DESC').all()
  res.json(rows.map(hydrateReturnRequest))
})

app.patch('/api/admin/returns/:id', requireAdmin, (req, res) => {
  const existing = db.prepare('SELECT * FROM return_requests WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy yêu cầu đổi trả.' })

  const nextStatus = String(req.body?.status || '')
  if (!['Pending', 'Approved', 'Rejected', 'Completed'].includes(nextStatus)) {
    return res.status(400).json({ error: 'Trạng thái đổi trả không hợp lệ.' })
  }
  const adminNote = String(req.body?.adminNote ?? existing.admin_note ?? '').trim().slice(0, 800)
  const now = new Date().toISOString()

  const titles = {
    Pending: 'Yêu cầu đổi trả chuyển về Chờ duyệt',
    Approved: 'Đã duyệt yêu cầu đổi / trả hàng',
    Rejected: 'Từ chối yêu cầu đổi / trả hàng',
    Completed: 'Hoàn tất xử lý đổi / trả hàng',
  }

  db.exec('BEGIN')
  try {
    db.prepare('UPDATE return_requests SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?').run(
      nextStatus,
      adminNote,
      now,
      existing.id,
    )
    recordOrderEvent(existing.order_id, {
      status: 'Delivered',
      title: titles[nextStatus] || nextStatus,
      note: adminNote,
      actor: req.user.email,
      createdAt: now,
    })
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    return res.status(400).json({ error: err.message })
  }

  const updated = db.prepare('SELECT * FROM return_requests WHERE id = ?').get(existing.id)
  const hydrated = hydrateReturnRequest(updated)
  if (nextStatus !== existing.status) {
    void sendReturnStatusEmail({
      to: hydrated.customerEmail,
      customerName: hydrated.customerName,
      orderCode: hydrated.orderCode,
      type: hydrated.type,
      status: hydrated.status,
      adminNote: hydrated.adminNote,
    })
  }
  res.json(hydrated)
})

// ---------- Contact & Newsletter ----------
app.post('/api/contact', (req, res) => {
  const ip = getClientIp(req)
  const limit = hitRateLimit('contact:ip', ip, 10, AUTH_WINDOW_MS)
  if (limit.blocked) {
    return res.status(429).json({ error: 'Bạn đã gửi quá nhiều yêu cầu liên hệ. Vui lòng thử lại sau 15 phút.' })
  }
  const { name, email, phone, topic, message } = req.body || {}
  if (!name || !String(name).trim() || !email || !message || !String(message).trim()) {
    return res.status(400).json({ error: 'Vui lòng nhập đầy đủ thông tin.' })
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Địa chỉ email không hợp lệ.' })
  }
  if (phone && !isValidVnPhone(phone)) {
    return res.status(400).json({ error: 'Số điện thoại không đúng định dạng Việt Nam.' })
  }
  const id = `inq-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`
  db.prepare(`
    INSERT INTO contact_inquiries (id, name, email, phone, topic, message, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'New', ?)
  `).run(
    id,
    String(name).trim().slice(0, 120),
    String(email).trim().slice(0, 160),
    String(phone || '').trim().slice(0, 30),
    String(topic || 'Tư vấn').trim().slice(0, 120),
    String(message).trim().slice(0, 2000),
    new Date().toISOString(),
  )
  res.status(201).json({ id, message: 'Đã ghi nhận yêu cầu tư vấn.' })
})

app.post('/api/newsletter', (req, res) => {
  const ip = getClientIp(req)
  const limit = hitRateLimit('newsletter:ip', ip, 10, AUTH_WINDOW_MS)
  if (limit.blocked) {
    return res.status(429).json({ error: 'Bạn đã thao tác quá nhanh. Vui lòng thử lại sau.' })
  }
  const email = String(req.body?.email || '').trim().toLowerCase()
  if (!isValidEmail(email)) return res.status(400).json({ error: 'Địa chỉ email không hợp lệ.' })
  db.prepare('INSERT OR IGNORE INTO newsletter_subscribers (email, created_at) VALUES (?, ?)').run(email, new Date().toISOString())
  res.status(201).json({ message: 'Đăng ký nhận tin thành công. Mã ưu đãi NOIRE10 đã sẵn sàng!' })
})

// ---------- Admin Routes (Role Protected) ----------
app.get('/api/admin/dashboard', requireAdmin, (_req, res) => {
  expireOverdueQrOrders()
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
  const outOfStockVariants = db.prepare('SELECT COUNT(*) AS c FROM product_variant_stocks WHERE stock = 0').get().c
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

  res.json({
    totalRevenue: rev,
    orderCount,
    totalUnitsSold: sold,
    lowStockCount: lowStock,
    outOfStockVariants,
    inquiryCount,
    monthlySeries,
  })
})

app.post('/api/admin/upload', requireAdmin, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Không có tệp ảnh được tải lên.' })
  res.status(201).json({ url: `/uploads/${req.file.filename}` })
})

app.post('/api/admin/products', requireAdmin, (req, res) => {
  const p = req.body || {}
  if (!p.name || !String(p.name).trim() || !p.sku || !String(p.sku).trim() || !p.category) {
    return res.status(400).json({ error: 'Thiếu tên, SKU hoặc danh mục.' })
  }
  const catExists = db.prepare('SELECT 1 FROM categories WHERE slug = ?').get(p.category)
  if (!catExists) return res.status(400).json({ error: 'Danh mục sản phẩm không tồn tại.' })
  const price = Number(p.price)
  const stock = Number(p.stock ?? 0)
  const compareAt = p.compareAtPrice ? Number(p.compareAtPrice) : null
  if (!Number.isFinite(price) || price <= 0) return res.status(400).json({ error: 'Giá bán phải lớn hơn 0.' })
  if (!Number.isInteger(stock) || stock < 0) return res.status(400).json({ error: 'Tồn kho phải là số nguyên không âm.' })
  if (compareAt !== null && (!Number.isFinite(compareAt) || compareAt <= 0)) {
    return res.status(400).json({ error: 'Giá gốc không hợp lệ.' })
  }

  const id = `p-${Date.now()}`
  const slug = normalizeVi(p.slug || p.name).replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Date.now().toString().slice(-3)
  const sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes.map((s) => String(s).trim()).filter(Boolean) : ['S', 'M', 'L', 'XL']
  const colors = Array.isArray(p.colors) && p.colors.length
    ? p.colors
    : [{ name: 'Đen Obsidian', hex: '#15171E', image: String(p.image || '').trim(), hoverImage: String(p.image || '').trim(), gallery: p.image ? [String(p.image).trim()] : [] }]

  try {
    db.exec('BEGIN')
    db.prepare(`
      INSERT INTO products (id, slug, sku, name, subtitle, category, price, compare_at_price, sizes_json, material, origin, care, description, stock, featured, is_new, best_seller, sold_count, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      id, slug, String(p.sku).trim(), String(p.name).trim(), String(p.subtitle || 'Atelier Edition'),
      p.category, Math.round(price), compareAt ? Math.round(compareAt) : null,
      JSON.stringify(sizes), String(p.material || '100% Virgin Wool Ý'), String(p.origin || 'NOIRÉ Atelier'),
      String(p.care || 'Giặt khô chuyên nghiệp.'), String(p.description || ''), stock,
      p.featured ? 1 : 0, p.isNew ? 1 : 0, p.bestSeller ? 1 : 0, new Date().toISOString(),
    )
    const insVar = db.prepare(`
      INSERT INTO product_variants (id, product_id, color_name, color_hex, image_url, hover_image_url, gallery_json, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    colors.forEach((c, idx) => {
      const img = String(c.image || '').trim()
      const hover = String(c.hoverImage || img).trim()
      const gallery = Array.isArray(c.gallery) ? c.gallery.map((g) => String(g || '').trim()).filter(Boolean) : (img ? [img] : [])
      insVar.run(`${id}-v${idx + 1}`, id, String(c.name || 'Mặc định').trim(), c.hex || '#111111', img, hover, JSON.stringify(gallery), idx)
    })
    replaceProductVariantStocks(id, colors, sizes, stock, true)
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

  const nextCategory = p.category ?? existing.category
  const catExists = db.prepare('SELECT 1 FROM categories WHERE slug = ?').get(nextCategory)
  if (!catExists) return res.status(400).json({ error: 'Danh mục sản phẩm không tồn tại.' })

  const nextPrice = Number(p.price ?? existing.price)
  const nextStock = Number(p.stock ?? existing.stock)
  const nextCompare = p.compareAtPrice ? Number(p.compareAtPrice) : null
  if (!Number.isFinite(nextPrice) || nextPrice <= 0) return res.status(400).json({ error: 'Giá bán phải lớn hơn 0.' })
  if (!Number.isInteger(nextStock) || nextStock < 0) return res.status(400).json({ error: 'Tồn kho phải là số nguyên không âm.' })
  if (nextCompare !== null && (!Number.isFinite(nextCompare) || nextCompare <= 0)) {
    return res.status(400).json({ error: 'Giá gốc không hợp lệ.' })
  }

  const sizes = Array.isArray(p.sizes) && p.sizes.length
    ? p.sizes.map((s) => String(s).trim()).filter(Boolean)
    : JSON.parse(existing.sizes_json)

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
      nextCategory,
      Math.round(nextPrice),
      nextCompare ? Math.round(nextCompare) : null,
      JSON.stringify(sizes),
      nextStock,
      String(p.material ?? existing.material),
      String(p.origin ?? existing.origin),
      String(p.care ?? existing.care),
      String(p.description ?? existing.description),
      p.isNew ? 1 : 0,
      p.bestSeller ? 1 : 0,
      req.params.id,
    )
    let activeColors = null
    if (Array.isArray(p.colors) && p.colors.length > 0) {
      db.prepare('DELETE FROM product_variants WHERE product_id = ?').run(req.params.id)
      const insVar = db.prepare(`
        INSERT INTO product_variants (id, product_id, color_name, color_hex, image_url, hover_image_url, gallery_json, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      p.colors.forEach((c, idx) => {
        const img = String(c.image || '').trim()
        const hover = String(c.hoverImage || img).trim()
        const gallery = Array.isArray(c.gallery) ? c.gallery.map((g) => String(g || '').trim()).filter(Boolean) : (img ? [img] : [])
        insVar.run(`${req.params.id}-v${idx + 1}`, req.params.id, String(c.name || 'Mặc định').trim(), c.hex || '#111111', img, hover, JSON.stringify(gallery), idx)
      })
      activeColors = p.colors
    } else {
      activeColors = db
        .prepare('SELECT color_name AS name FROM product_variants WHERE product_id = ? ORDER BY sort_order ASC')
        .all(req.params.id)
    }
    replaceProductVariantStocks(req.params.id, activeColors, sizes, nextStock, false)
    db.exec('COMMIT')
    notifyRestockSubscribers(req.params.id)
    res.json(hydrateProduct(db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id)))
  } catch (err) {
    db.exec('ROLLBACK')
    res.status(400).json({ error: err.message })
  }
})

app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
  const exists = db.prepare('SELECT 1 FROM products WHERE id = ?').get(req.params.id)
  if (!exists) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' })
  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

app.patch('/api/admin/products/:id/stock', requireAdmin, (req, res) => {
  const existing = db.prepare('SELECT id, sizes_json FROM products WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' })

  const color = req.body?.color ? String(req.body.color).trim() : ''
  const size = req.body?.size ? String(req.body.size).trim() : ''

  try {
    db.exec('BEGIN')
    if (color || size) {
      let allowedSizes = []
      try { allowedSizes = JSON.parse(existing.sizes_json || '[]') } catch { allowedSizes = [] }
      const varRow = db.prepare('SELECT color_name FROM product_variants WHERE product_id = ? AND color_name = ?').get(existing.id, color)
      if (!varRow) throw new Error('Màu sắc không tồn tại trên sản phẩm này.')
      if (!allowedSizes.includes(size)) throw new Error('Kích cỡ không tồn tại trên sản phẩm này.')

      if (req.body?.stock !== undefined && req.body?.stock !== null) {
        const exact = Math.max(0, Math.trunc(Number(req.body.stock)))
        if (!Number.isFinite(exact)) throw new Error('Số lượng tồn kho không hợp lệ.')
        db.prepare(`
          INSERT INTO product_variant_stocks (product_id, color_name, size, stock)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(product_id, color_name, size) DO UPDATE SET stock = excluded.stock
        `).run(existing.id, varRow.color_name, size, exact)
      } else {
        const delta = Math.trunc(Number(req.body?.delta) || 0)
        const current = getVariantStock(existing.id, varRow.color_name, size)
        const nextVal = Math.max(0, current + delta)
        db.prepare(`
          INSERT INTO product_variant_stocks (product_id, color_name, size, stock)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(product_id, color_name, size) DO UPDATE SET stock = excluded.stock
        `).run(existing.id, varRow.color_name, size, nextVal)
      }
      syncProductTotalStock(existing.id)
    } else {
      // Quick whole-product adjustment: distribute delta across variants so variant sum stays strictly synced
      const delta = Math.trunc(Number(req.body?.delta) || 0)
      const cells = db
        .prepare('SELECT color_name, size, stock FROM product_variant_stocks WHERE product_id = ? ORDER BY stock DESC, color_name ASC, size ASC')
        .all(existing.id)
      if (cells.length === 0) {
        db.prepare('UPDATE products SET stock = MAX(0, stock + ?) WHERE id = ?').run(delta, existing.id)
      } else if (delta > 0) {
        // Add round-robin to lowest-stock variants first so replenishment balances sizes
        const asc = [...cells].reverse()
        const upd = db.prepare('UPDATE product_variant_stocks SET stock = stock + 1 WHERE product_id = ? AND color_name = ? AND size = ?')
        for (let i = 0; i < delta; i++) {
          const target = asc[i % asc.length]
          upd.run(existing.id, target.color_name, target.size)
        }
        syncProductTotalStock(existing.id)
      } else if (delta < 0) {
        let remaining = Math.abs(delta)
        const upd = db.prepare('UPDATE product_variant_stocks SET stock = ? WHERE product_id = ? AND color_name = ? AND size = ?')
        for (const c of cells) {
          if (remaining <= 0) break
          const take = Math.min(c.stock, remaining)
          if (take > 0) {
            upd.run(c.stock - take, existing.id, c.color_name, c.size)
            remaining -= take
          }
        }
        syncProductTotalStock(existing.id)
      }
    }
    db.exec('COMMIT')
    notifyRestockSubscribers(existing.id)
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(existing.id)
    res.json(hydrateProduct(row))
  } catch (err) {
    db.exec('ROLLBACK')
    res.status(400).json({ error: err.message || 'Không thể cập nhật tồn kho.' })
  }
})

app.get('/api/admin/orders', requireAdmin, (_req, res) => {
  expireOverdueQrOrders()
  const rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all()
  res.json(rows.map(hydrateOrder))
})

// Atomically update status, restore/re-deduct exact variant stock, recalculate total_spent on Delivered & email customer
app.patch('/api/admin/orders/:id/status', requireAdmin, (req, res) => {
  expireOverdueQrOrders()
  const nextStatus = String(req.body?.status || '')
  if (!['Pending', 'Processing', 'Shipping', 'Delivered', 'Cancelled'].includes(nextStatus)) {
    return res.status(400).json({ error: 'Trạng thái không hợp lệ.' })
  }
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' })

  try {
    db.exec('BEGIN')
    let restockedIds = []
    if (existing.status !== 'Cancelled' && nextStatus === 'Cancelled') {
      restockedIds = rollbackOrderToCancelled(existing)
    } else if (existing.status === 'Cancelled' && nextStatus !== 'Cancelled') {
      const items = db.prepare('SELECT product_id, name, color, size, quantity FROM order_items WHERE order_id = ?').all(existing.id)
      const neededByVariant = new Map()
      for (const it of items) {
        const k = `${it.product_id}__${it.color}__${it.size}`
        const cur = neededByVariant.get(k) || { productId: it.product_id, name: it.name, color: it.color, size: it.size, qty: 0 }
        cur.qty += it.quantity
        neededByVariant.set(k, cur)
      }
      for (const reqV of neededByVariant.values()) {
        const avail = getVariantStock(reqV.productId, reqV.color, reqV.size)
        if (avail < reqV.qty) {
          throw new Error(`Không đủ tồn kho để khôi phục đơn: "${reqV.name}" (${reqV.color} · cỡ ${reqV.size}) chỉ còn ${avail}.`)
        }
      }

      const decVariant = db.prepare('UPDATE product_variant_stocks SET stock = stock - ? WHERE product_id = ? AND color_name = ? AND size = ?')
      const incSold = db.prepare('UPDATE products SET sold_count = sold_count + ? WHERE id = ?')
      const touchedProducts = new Set()
      for (const it of items) {
        decVariant.run(it.quantity, it.product_id, it.color, it.size)
        incSold.run(it.quantity, it.product_id)
        touchedProducts.add(it.product_id)
      }
      for (const pid of touchedProducts) {
        syncProductTotalStock(pid)
      }

      if (existing.promo_code) {
        db.prepare('UPDATE discounts SET used_count = used_count + 1 WHERE UPPER(code) = UPPER(?)').run(existing.promo_code)
      }
      const restoredPayStatus = existing.payment_status === 'Refunded'
        ? 'Paid'
        : existing.payment_method === 'COD'
          ? 'COD'
          : 'Unpaid'
      db.prepare('UPDATE orders SET status = ?, payment_status = ? WHERE id = ?').run(nextStatus, restoredPayStatus, existing.id)
      if (existing.user_id) {
        recalculateUserTotalSpent(existing.user_id)
      }
    } else {
      db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(nextStatus, existing.id)
      if (existing.user_id) {
        recalculateUserTotalSpent(existing.user_id)
      }
    }
    const trackingCodeInput = req.body?.trackingCode !== undefined ? String(req.body.trackingCode || '').trim().slice(0, 80) : null
    const shippingCarrierInput = req.body?.shippingCarrier !== undefined ? String(req.body.shippingCarrier || '').trim().slice(0, 80) : null
    if (trackingCodeInput !== null || shippingCarrierInput !== null) {
      db.prepare('UPDATE orders SET tracking_code = COALESCE(?, tracking_code), shipping_carrier = COALESCE(?, shipping_carrier) WHERE id = ?').run(
        trackingCodeInput,
        shippingCarrierInput,
        existing.id,
      )
    }
    const statusTitles = {
      Pending: 'Chuyển về Chờ xác nhận',
      Processing: 'Atelier đang chuẩn bị & đóng gói',
      Shipping: 'Đã bàn giao cho đơn vị vận chuyển',
      Delivered: 'Giao hàng thành công',
      Cancelled: 'Quản trị viên đã huỷ đơn & hoàn kho',
    }
    if (nextStatus !== existing.status) {
      const noteText = String(req.body?.note || '').trim()
        || (trackingCodeInput ? `Mã vận đơn: ${trackingCodeInput}${shippingCarrierInput ? ` (${shippingCarrierInput})` : ''}` : '')
      recordOrderEvent(existing.id, {
        status: nextStatus,
        title: statusTitles[nextStatus] || nextStatus,
        note: noteText,
        actor: req.user.email,
      })
    }
    db.exec('COMMIT')
    if (restockedIds.length > 0) notifyRestockSubscribers(restockedIds)
    const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(existing.id)
    const hydrated = hydrateOrder(row)
    if (nextStatus !== existing.status) {
      void sendOrderStatusEmail(
        hydrated,
        nextStatus === 'Cancelled' ? 'Đơn hàng đã được huỷ và hoàn lại sản phẩm vào kho.' : '',
      )
    }
    res.json(hydrated)
  } catch (err) {
    db.exec('ROLLBACK')
    res.status(400).json({ error: err.message })
  }
})

// Admin manual payment confirmation (e.g., after verifying real bank transfer or receiving COD cash)
app.patch('/api/admin/orders/:id/payment-status', requireAdmin, (req, res) => {
  expireOverdueQrOrders()
  const nextPay = String(req.body?.paymentStatus || '')
  if (!['Paid', 'Unpaid', 'COD', 'Refunded'].includes(nextPay)) {
    return res.status(400).json({ error: 'Trạng thái thanh toán không hợp lệ.' })
  }
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' })
  const txnId = nextPay === 'Paid' && !existing.transaction_id
    ? `ADMIN-CONFIRMED-${Date.now().toString().slice(-6)}`
    : existing.transaction_id
  const nextOrderStatus = nextPay === 'Paid' && existing.status === 'Pending' ? 'Processing' : existing.status
  db.prepare('UPDATE orders SET payment_status = ?, transaction_id = ?, status = ? WHERE id = ?').run(
    nextPay,
    txnId,
    nextOrderStatus,
    existing.id,
  )
  if (nextPay !== existing.payment_status) {
    recordOrderEvent(existing.id, {
      status: nextOrderStatus,
      title: nextPay === 'Paid' ? 'Xác nhận thanh toán thành công' : nextPay === 'Refunded' ? 'Đã hoàn tiền đơn hàng' : `Cập nhật thanh toán: ${nextPay}`,
      note: txnId ? `Mã giao dịch: ${txnId}` : '',
      actor: req.user.email,
    })
  }
  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(existing.id)
  const hydrated = hydrateOrder(updated)
  if (nextPay !== existing.payment_status) {
    void sendOrderStatusEmail(
      hydrated,
      nextPay === 'Paid'
        ? 'Cửa hàng đã xác nhận thanh toán thành công cho đơn hàng của bạn.'
        : nextPay === 'Refunded'
          ? 'Cửa hàng đã cập nhật trạng thái hoàn tiền cho đơn hàng của bạn.'
          : '',
    )
  }
  res.json(hydrated)
})

// Admin shipping & tracking code update (C4)
app.patch('/api/admin/orders/:id/shipping', requireAdmin, (req, res) => {
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' })

  const shippingCarrier = String(req.body?.shippingCarrier || '').trim().slice(0, 80)
  const trackingCode = String(req.body?.trackingCode || '').trim().slice(0, 80)
  const note = String(req.body?.note || '').trim().slice(0, 400)
  if (!trackingCode && !shippingCarrier) {
    return res.status(400).json({ error: 'Vui lòng nhập đơn vị vận chuyển hoặc mã vận đơn.' })
  }

  db.prepare('UPDATE orders SET shipping_carrier = ?, tracking_code = ? WHERE id = ?').run(
    shippingCarrier || existing.shipping_carrier || null,
    trackingCode || existing.tracking_code || null,
    existing.id,
  )
  recordOrderEvent(existing.id, {
    status: existing.status,
    title: 'Cập nhật thông tin vận chuyển',
    note: [
      shippingCarrier ? `Đơn vị: ${shippingCarrier}` : null,
      trackingCode ? `Mã vận đơn: ${trackingCode}` : null,
      note || null,
    ].filter(Boolean).join(' · '),
    actor: req.user.email,
  })
  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(existing.id)
  const hydrated = hydrateOrder(updated)
  if (trackingCode && trackingCode !== existing.tracking_code) {
    void sendOrderStatusEmail(
      hydrated,
      `Đơn vị vận chuyển: ${shippingCarrier || 'Đối tác giao nhận NOIRÉ'} · Mã vận đơn: ${trackingCode}.`,
    )
  }
  res.json(hydrated)
})

app.get('/api/admin/customers', requireAdmin, (_req, res) => {
  const rows = db.prepare("SELECT * FROM users WHERE role = 'Customer' ORDER BY total_spent DESC").all()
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
  if (!code || !String(code).trim()) return res.status(400).json({ error: 'Vui lòng nhập mã giảm giá.' })
  const discType = type === 'fixed' ? 'fixed' : 'percent'
  const numVal = Number(value)
  const numMin = Number(minOrder ?? 0)
  if (!Number.isFinite(numVal) || numVal <= 0) return res.status(400).json({ error: 'Giá trị giảm phải lớn hơn 0.' })
  if (discType === 'percent' && numVal > 100) return res.status(400).json({ error: 'Mã giảm phần trăm không được vượt quá 100%.' })
  if (!Number.isFinite(numMin) || numMin < 0) return res.status(400).json({ error: 'Đơn tối thiểu không được âm.' })

  const id = `d-${Date.now()}`
  const upper = String(code).trim().toUpperCase().replace(/\s+/g, '')
  try {
    db.prepare(`
      INSERT INTO discounts (id, code, type, value, min_order, active, used_count, description)
      VALUES (?, ?, ?, ?, ?, 1, 0, ?)
    `).run(id, upper, discType, Math.round(numVal), Math.round(numMin), String(description || `Ưu đãi ${upper}`).trim())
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
  const existing = db.prepare('SELECT id FROM discounts WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy mã giảm giá.' })
  db.prepare('UPDATE discounts SET active = CASE WHEN active = 1 THEN 0 ELSE 1 END WHERE id = ?').run(req.params.id)
  const d = db.prepare('SELECT * FROM discounts WHERE id = ?').get(req.params.id)
  res.json({
    id: d.id, code: d.code, type: d.type, value: d.value, minOrder: d.min_order,
    active: Boolean(d.active), usedCount: d.used_count, description: d.description,
  })
})

app.delete('/api/admin/discounts/:id', requireAdmin, (req, res) => {
  const existing = db.prepare('SELECT id FROM discounts WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy mã giảm giá.' })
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
  const target = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id)
  if (!target) return res.status(404).json({ error: 'Không tìm thấy người dùng.' })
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
  const existing = db.prepare('SELECT id FROM contact_inquiries WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy yêu cầu liên hệ.' })
  const status = req.body?.status === 'Replied' ? 'Replied' : 'New'
  db.prepare('UPDATE contact_inquiries SET status = ? WHERE id = ?').run(status, req.params.id)
  const r = db.prepare('SELECT * FROM contact_inquiries WHERE id = ?').get(req.params.id)
  res.json({ id: r.id, name: r.name, email: r.email, phone: r.phone, topic: r.topic, message: r.message, status: r.status, createdAt: r.created_at })
})

app.get('/api/admin/emails', requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT * FROM email_logs ORDER BY created_at DESC LIMIT 100').all()
  res.json({
    smtpConfigured: isSmtpConfigured(),
    logs: rows.map((r) => ({
      id: r.id,
      toEmail: r.to_email,
      subject: r.subject,
      kind: r.kind,
      previewText: r.preview_text,
      status: r.status,
      provider: r.provider,
      errorMessage: r.error_message ?? undefined,
      createdAt: r.created_at,
    })),
  })
})

// Serve built frontend in production if dist/ exists
if (IS_PROD && fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir))
  app.get(/^\/(?!api\/|uploads\/).*/, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'))
  })
}

// Express error handler (e.g., Multer MIME / file size errors)
app.use((err, _req, res, _next) => {
  if (err) {
    return res.status(400).json({ error: err.message || 'Yêu cầu không hợp lệ.' })
  }
  res.status(500).json({ error: 'Lỗi hệ thống.' })
})

export { app }

export function startServer(port = PORT) {
  expireOverdueQrOrders()
  const qrSweepTimer = setInterval(() => {
    expireOverdueQrOrders()
  }, 60 * 1000)
  qrSweepTimer.unref()

  const server = app.listen(port, () => {
    if (process.env.NOIRE_SILENT_LOGS !== '1') {
      const addr = server.address()
      const boundPort = typeof addr === 'object' && addr ? addr.port : port
      console.log(
        `[NOIRÉ API] Express + SQLite running at http://localhost:${boundPort} (DB: ${dbPath} · Mail: ${isSmtpConfigured() ? 'SMTP' : 'Sandbox'})`,
      )
    }
  })

  server.on('close', () => clearInterval(qrSweepTimer))
  return server
}

const isEntryPoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isEntryPoint && process.env.NOIRE_NO_LISTEN !== '1') {
  startServer(PORT)
}
