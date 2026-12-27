import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import bcrypt from 'bcryptjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const dataDir = path.join(__dirname, 'data')
fs.mkdirSync(dataDir, { recursive: true })

// Load .env from project root without external dependencies
function loadEnvFile() {
  const envPath = path.join(rootDir, '.env')
  if (!fs.existsSync(envPath)) return
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/)
  for (const raw of lines) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    let val = line.slice(eq + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    if (!(key in process.env) && val !== '') {
      process.env[key] = val
    }
  }
}
loadEnvFile()

export function getJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16) {
    return process.env.JWT_SECRET.trim()
  }
  const secretPath = path.join(dataDir, '.jwt_secret')
  if (fs.existsSync(secretPath)) {
    const existing = fs.readFileSync(secretPath, 'utf8').trim()
    if (existing.length >= 32) return existing
  }
  const generated = crypto.randomBytes(48).toString('hex')
  fs.writeFileSync(secretPath, generated, { mode: 0o600 })
  return generated
}

export function normalizeVi(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim()
}

export const dbPath = process.env.NOIRE_DB_PATH?.trim()
  ? path.resolve(process.env.NOIRE_DB_PATH.trim())
  : path.join(dataDir, 'noire.db')
fs.mkdirSync(path.dirname(dbPath), { recursive: true })
export const db = new DatabaseSync(dbPath)

db.exec('PRAGMA foreign_keys = ON;')

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    phone TEXT DEFAULT '',
    address TEXT DEFAULT '',
    city TEXT DEFAULT 'TP. Hồ Chí Minh',
    role TEXT NOT NULL DEFAULT 'Customer',
    tier TEXT NOT NULL DEFAULT 'Member',
    total_spent INTEGER NOT NULL DEFAULT 0,
    token_version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS categories (
    slug TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    tagline TEXT NOT NULL,
    image TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    sku TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    category TEXT NOT NULL REFERENCES categories(slug),
    price INTEGER NOT NULL,
    compare_at_price INTEGER,
    sizes_json TEXT NOT NULL,
    material TEXT NOT NULL,
    origin TEXT NOT NULL,
    care TEXT NOT NULL,
    description TEXT NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0,
    featured INTEGER NOT NULL DEFAULT 0,
    is_new INTEGER NOT NULL DEFAULT 0,
    best_seller INTEGER NOT NULL DEFAULT 0,
    sold_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS product_variants (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    color_name TEXT NOT NULL,
    color_hex TEXT NOT NULL,
    image_url TEXT NOT NULL,
    hover_image_url TEXT NOT NULL,
    gallery_json TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS product_variant_stocks (
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    color_name TEXT NOT NULL,
    size TEXT NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (product_id, color_name, size)
  );

  CREATE TABLE IF NOT EXISTS email_logs (
    id TEXT PRIMARY KEY,
    to_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    kind TEXT NOT NULL,
    preview_text TEXT NOT NULL,
    status TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'sandbox',
    error_message TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS product_reviews (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    author_name TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL,
    purchased_variant TEXT DEFAULT '',
    photos_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(product_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS restock_subscriptions (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    color_name TEXT NOT NULL,
    size TEXT NOT NULL,
    email TEXT NOT NULL,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    notified_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_restock_lookup
    ON restock_subscriptions (product_id, color_name, size, notified_at);

  CREATE TABLE IF NOT EXISTS order_events (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    title TEXT NOT NULL,
    note TEXT DEFAULT '',
    actor TEXT DEFAULT 'system',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_order_events_order
    ON order_events (order_id, created_at);

  CREATE TABLE IF NOT EXISTS webhook_transactions (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    external_id TEXT NOT NULL,
    order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
    order_code TEXT,
    amount INTEGER NOT NULL DEFAULT 0,
    memo TEXT DEFAULT '',
    outcome TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(provider, external_id)
  );

  CREATE TABLE IF NOT EXISTS return_requests (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    order_code TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'exchange',
    reason TEXT NOT NULL,
    photos_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'Pending',
    admin_note TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_return_requests_order ON return_requests (order_id);

  CREATE TABLE IF NOT EXISTS discounts (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL,
    value INTEGER NOT NULL,
    min_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    used_count INTEGER NOT NULL DEFAULT 0,
    description TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    address TEXT NOT NULL,
    city TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    payment_status TEXT NOT NULL DEFAULT 'COD',
    transaction_id TEXT,
    delivery_slot TEXT DEFAULT 'Sáng (08:30 – 12:00)',
    gift_wrap INTEGER NOT NULL DEFAULT 0,
    subtotal INTEGER NOT NULL,
    discount_amount INTEGER NOT NULL DEFAULT 0,
    shipping_fee INTEGER NOT NULL DEFAULT 0,
    total INTEGER NOT NULL,
    promo_code TEXT,
    status TEXT NOT NULL DEFAULT 'Pending',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL,
    name TEXT NOT NULL,
    image TEXT NOT NULL,
    size TEXT NOT NULL,
    color TEXT NOT NULL,
    price INTEGER NOT NULL,
    quantity INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS wishlist_items (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, product_id)
  );

  CREATE TABLE IF NOT EXISTS contact_inquiries (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    topic TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS newsletter_subscribers (
    email TEXT PRIMARY KEY,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS password_resets (
    token TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS meta_migrations (
    key TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  );
`)

// Ensure new payment, inquiry & password_resets columns exist on older DB files
const orderCols = db.prepare('PRAGMA table_info(orders)').all().map((c) => c.name)
if (!orderCols.includes('payment_status')) db.exec("ALTER TABLE orders ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'COD'")
if (!orderCols.includes('transaction_id')) db.exec('ALTER TABLE orders ADD COLUMN transaction_id TEXT')
if (!orderCols.includes('delivery_slot')) db.exec("ALTER TABLE orders ADD COLUMN delivery_slot TEXT DEFAULT 'Sáng (08:30 – 12:00)'")
if (!orderCols.includes('gift_wrap')) db.exec('ALTER TABLE orders ADD COLUMN gift_wrap INTEGER NOT NULL DEFAULT 0')
if (!orderCols.includes('payment_token')) db.exec('ALTER TABLE orders ADD COLUMN payment_token TEXT')
if (!orderCols.includes('tracking_code')) db.exec('ALTER TABLE orders ADD COLUMN tracking_code TEXT')
if (!orderCols.includes('shipping_carrier')) db.exec('ALTER TABLE orders ADD COLUMN shipping_carrier TEXT')

const inqCols = db.prepare('PRAGMA table_info(contact_inquiries)').all().map((c) => c.name)
if (!inqCols.includes('status')) db.exec("ALTER TABLE contact_inquiries ADD COLUMN status TEXT NOT NULL DEFAULT 'New'")

const resetCols = db.prepare('PRAGMA table_info(password_resets)').all().map((c) => c.name)
if (!resetCols.includes('attempts')) db.exec('ALTER TABLE password_resets ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0')

const userCols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name)
if (!userCols.includes('token_version')) db.exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1')

function buildCatalog64() {
  // Helper to construct rich, distinct products per category with color-accurate verified images
  const V = {
    ssWhiteModel: { colorName: 'Trắng sứ Alabaster', colorHex: '#F7F5F0', image: '/images/ss-white.jpg', hover: '/images/tee-white-fold.jpg', gallery: ['/images/ss-white.jpg', '/images/tee-white-fold.jpg'] },
    ssWhitePortrait: { colorName: 'Trắng ngà Ivory', colorHex: '#EFECE5', image: '/images/ss-polo-navy.jpg', hover: '/images/ss-polo-navy.jpg', gallery: ['/images/ss-polo-navy.jpg'] },
    ssBlack: { colorName: 'Đen Obsidian', colorHex: '#151517', image: '/images/tee-black.jpg', hover: '/images/tee-black.jpg', gallery: ['/images/tee-black.jpg'] },
    ssNavy: { colorName: 'Xanh Navy Đêm', colorHex: '#182849', image: '/images/tee-navy.jpg', hover: '/images/tee-navy.jpg', gallery: ['/images/tee-navy.jpg'] },
    ssBurgundy: { colorName: 'Đỏ Rượu Bordeaux', colorHex: '#63161C', image: '/images/tee-burgundy.jpg', hover: '/images/tee-burgundy.jpg', gallery: ['/images/tee-burgundy.jpg'] },

    lsShirtWhite: { colorName: 'Trắng sứ Alabaster', colorHex: '#F7F5F0', image: '/images/atelier-craft.jpg', hover: '/images/atelier-craft.jpg', gallery: ['/images/atelier-craft.jpg'] },
    lsShirtStripe: { colorName: 'Xanh Sọc Milano', colorHex: '#6D9BC3', image: '/images/shirt-gray.jpg', hover: '/images/shirt-gray.jpg', gallery: ['/images/shirt-gray.jpg'] },
    lsShirtChambray: { colorName: 'Xanh Chambray', colorHex: '#4E6B8A', image: '', hover: '', gallery: [] },
    lsKnitIvory: { colorName: 'Trắng ngà Ivory', colorHex: '#EAE5D9', image: '/images/prod-knit.jpg', hover: '/images/prod-knit.jpg', gallery: ['/images/prod-knit.jpg'] },
    lsKnitCharcoal: { colorName: 'Xám Than Melange', colorHex: '#3B3E3B', image: '/images/cand-knit-black.jpg', hover: '/images/cand-knit-black.jpg', gallery: ['/images/cand-knit-black.jpg'] },

    owCamel: { colorName: 'Vàng cát Camel', colorHex: '#B8956A', image: '', hover: '', gallery: [] },
    owBlack: { colorName: 'Đen Obsidian', colorHex: '#17171A', image: '', hover: '', gallery: [] },
    owOlive: { colorName: 'Xanh Olive Rừng', colorHex: '#56543E', image: '/images/coat-trench.jpg', hover: '/images/coat-trench.jpg', gallery: ['/images/coat-trench.jpg'] },
    owTerracotta: { colorName: 'Nâu Đất Nung', colorHex: '#9C5B42', image: '/images/jacket-bomber.jpg', hover: '/images/jacket-bomber.jpg', gallery: ['/images/jacket-bomber.jpg'] },
    owSandBlazer: { colorName: 'Vàng cát Sartorial', colorHex: '#C8A67A', image: '', hover: '', gallery: [] },

    shBlack: { colorName: 'Đen than', colorHex: '#1C222D', image: '', hover: '', gallery: [] },
    shSlate: { colorName: 'Xám đá Slate', colorHex: '#5A5E63', image: '', hover: '', gallery: [] },
    shKhaki: { colorName: 'Be Khaki', colorHex: '#A49578', image: '', hover: '', gallery: [] },
    shCream: { colorName: 'Kem Linen', colorHex: '#DDD5C4', image: '', hover: '', gallery: [] },

    trBlack: { colorName: 'Đen than', colorHex: '#1E2631', image: '', hover: '', gallery: [] },
    trSlate: { colorName: 'Xám đá Slate', colorHex: '#5A5E63', image: '', hover: '', gallery: [] },
    trKhaki: { colorName: 'Be Khaki', colorHex: '#A49578', image: '/images/trousers-gray.jpg', hover: '/images/trousers-gray.jpg', gallery: ['/images/trousers-gray.jpg'] },

    suTuxedo: { colorName: 'Đen Midnight', colorHex: '#101116', image: '/images/hero-smoking.jpg', hover: '/images/hero-smoking.jpg', gallery: ['/images/hero-smoking.jpg'] },
    suBlack: { colorName: 'Đen Obsidian', colorHex: '#15171E', image: '/images/blazer-black.jpg', hover: '/images/blazer-black.jpg', gallery: ['/images/blazer-black.jpg'] },
    suNavy: { colorName: 'Xanh Navy Đêm', colorHex: '#1A2E5A', image: '/images/knit-black.jpg', hover: '/images/knit-black.jpg', gallery: ['/images/knit-black.jpg'] },
    suCobalt: { colorName: 'Xanh Cobalt Ý', colorHex: '#24468A', image: '/images/cand-suit-gray.jpg', hover: '/images/cand-suit-gray.jpg', gallery: ['/images/cand-suit-gray.jpg'] },
    suCheck: { colorName: 'Xanh Caro Biella', colorHex: '#395680', image: '/images/trousers-beige.jpg', hover: '/images/trousers-beige.jpg', gallery: ['/images/trousers-beige.jpg'] },
  }

  const raw = [
    // ==================== 1. ÁO TAY NGẮN (11 mẫu) ====================
    { sku: 'NR-SS-01', name: 'Áo Thun Supima Cổ Tròn Atelier', sub: 'Mercerized Supima Cotton Crew Tee', cat: 'short-sleeve', price: 1450000, cmp: 1650000, mat: '100% Cotton Supima Mỹ 220gsm', isNew: 1, best: 1, sold: 248, vars: [V.ssWhiteModel, V.ssBlack, V.ssNavy, V.ssBurgundy] },
    { sku: 'NR-SS-02', name: 'Áo Thun Heavyweight Tối Giản', sub: 'Structured 260gsm Boxy Essential Tee', cat: 'short-sleeve', price: 1650000, mat: '100% Cotton hữu cơ dệt dày đứng phom', isNew: 1, best: 1, sold: 192, vars: [V.ssBlack, V.ssWhiteModel, V.ssNavy] },
    { sku: 'NR-SS-03', name: 'Áo Polo Dệt Kim Tay Ngắn Milano', sub: 'Fine-Gauge Ribbed Knit Polo', cat: 'short-sleeve', price: 2450000, cmp: 2800000, mat: '70% Cotton Ai Cập, 30% Lụa Tơ Tằm', isNew: 1, best: 1, sold: 175, vars: [V.ssNavy, V.ssBlack, V.ssWhitePortrait] },
    { sku: 'NR-SS-04', name: 'Áo Thun Cổ Tròn Pima Trắng Ngà', sub: 'Peruvian Pima Soft-Touch Tee', cat: 'short-sleeve', price: 1350000, mat: '100% Pima Cotton Peru siêu thoáng', isNew: 0, best: 1, sold: 164, vars: [V.ssWhitePortrait, V.ssBlack, V.ssBurgundy] },
    { sku: 'NR-SS-05', name: 'Áo Polo Piqué Cổ Đức Ý', sub: 'Breathable Italian Honeycomb Polo', cat: 'short-sleeve', price: 2150000, mat: '100% Cotton Piqué tổ ong 2-ply', isNew: 1, best: 0, sold: 118, vars: [V.ssBurgundy, V.ssNavy, V.ssBlack, V.ssWhiteModel] },
    { sku: 'NR-SS-06', name: 'Áo Sơ Mi Tay Ngắn Cổ Cuban Linen', sub: 'Relaxed Camp-Collar Resort Shirt', cat: 'short-sleeve', price: 2350000, mat: '100% Linen Bỉ dệt thưa mát mẻ', isNew: 1, best: 0, sold: 94, vars: [V.ssWhiteModel, V.ssNavy, V.ssBlack] },
    { sku: 'NR-SS-07', name: 'Áo Thun Mercerized Bóng Mờ', sub: 'Silky Mercerized Jersey T-Shirt', cat: 'short-sleeve', price: 1750000, mat: '100% Cotton Mercerized xử lý chống xù', isNew: 0, best: 0, sold: 132, vars: [V.ssBlack, V.ssBurgundy, V.ssWhiteModel] },
    { sku: 'NR-SS-08', name: 'Áo Polo Khoá Kéo Champagne Zip', sub: 'Quarter-Zip Minimalist Knit Polo', cat: 'short-sleeve', price: 2750000, mat: '85% Merino Siêu Mảnh, 15% Silk', isNew: 1, best: 0, sold: 87, vars: [V.ssNavy, V.ssBlack, V.ssWhitePortrait] },
    { sku: 'NR-SS-09', name: 'Áo Thun Cổ Tim Pha Cashmere', sub: 'Cashmere-Blend V-Neck Essential', cat: 'short-sleeve', price: 2250000, mat: '85% Cotton Giza, 15% Cashmere', isNew: 0, best: 0, sold: 76, vars: [V.ssBurgundy, V.ssWhiteModel, V.ssBlack] },
    { sku: 'NR-SS-10', name: 'Áo Sơ Mi Tay Ngắn Cotton Poplin', sub: 'Crisp Tailored Short-Sleeve Shirt', cat: 'short-sleeve', price: 2200000, mat: '100% Cotton Poplin dệt khít ít nhăn', isNew: 0, best: 0, sold: 109, vars: [V.ssWhitePortrait, V.ssNavy, V.ssBlack] },
    { sku: 'NR-SS-11', name: 'Áo Thun Relaxed Fit Cổ Cao Nhẹ', sub: 'Mock-Neck Minimalist Jersey Tee', cat: 'short-sleeve', price: 1590000, mat: '100% Cotton Combed 240gsm', isNew: 1, best: 0, sold: 68, vars: [V.ssBlack, V.ssWhiteModel, V.ssNavy] },

    // ==================== 2. ÁO TAY DÀI (11 mẫu) ====================
    { sku: 'NR-LS-01', name: 'Sơ Mi Cotton Ai Cập Giza 87', sub: 'Tailored 2-Ply Egyptian Poplin Shirt', cat: 'long-sleeve', price: 2950000, mat: '100% Cotton Giza 87 2-ply 120/2', isNew: 1, best: 1, sold: 203, vars: [V.lsShirtWhite, V.lsShirtStripe, V.lsShirtChambray] },
    { sku: 'NR-LS-02', name: 'Áo Len Cổ Lọ Cashmere Nguyên Bản', sub: 'Fine Ribbed 2-Ply Cashmere Turtleneck', cat: 'long-sleeve', price: 4650000, cmp: 5200000, mat: '100% Cashmere 2-ply 12-gauge Biella', isNew: 1, best: 1, sold: 146, vars: [V.lsKnitIvory, V.lsKnitCharcoal] },
    { sku: 'NR-LS-03', name: 'Sơ Mi Kẻ Sọc Milano Cổ Spread', sub: 'Bengal Stripe Italian Dress Shirt', cat: 'long-sleeve', price: 3150000, mat: '100% Cotton Albini Ý dệt sọc dọc', isNew: 1, best: 1, sold: 158, vars: [V.lsShirtStripe, V.lsShirtWhite, V.lsShirtChambray] },
    { sku: 'NR-LS-04', name: 'Áo Len Cổ Shawl Melange Thủ Công', sub: 'Heavyweight Shawl-Collar Wool Knit', cat: 'long-sleeve', price: 4950000, mat: '100% Len Virgin Scotland đan vặn thừng', isNew: 1, best: 0, sold: 91, vars: [V.lsKnitCharcoal, V.lsKnitIvory] },
    { sku: 'NR-LS-05', name: 'Sơ Mi Chambray Xanh Đá Atelier', sub: 'Washed Indigo Chambray Casual Shirt', cat: 'long-sleeve', price: 2750000, mat: '100% Cotton Chambray Nhật Bản dệt thoi', isNew: 0, best: 0, sold: 114, vars: [V.lsShirtChambray, V.lsShirtWhite, V.lsShirtStripe] },
    { sku: 'NR-LS-06', name: 'Sơ Mi Lụa Satin Dạ Tiệc Trắng Sứ', sub: 'Evening Silk-Cotton Formal Shirt', cat: 'long-sleeve', price: 3850000, mat: '60% Lụa Mulberry, 40% Cotton Ai Cập', isNew: 1, best: 0, sold: 79, vars: [V.lsShirtWhite, V.lsShirtStripe] },
    { sku: 'NR-LS-07', name: 'Áo Len Cổ Tròn Merino Siêu Mảnh', sub: 'Extra-Fine Merino Crewneck Sweater', cat: 'long-sleeve', price: 3450000, mat: '100% Len Merino Úc 19.5 micron', isNew: 0, best: 1, sold: 137, vars: [V.lsKnitIvory, V.lsKnitCharcoal] },
    { sku: 'NR-LS-08', name: 'Sơ Mi Oxford Dệt Mắt Rổ Cổ Nút', sub: 'Button-Down Heavy Oxford Shirt', cat: 'long-sleeve', price: 2650000, mat: '100% Royal Oxford Cotton', isNew: 0, best: 0, sold: 121, vars: [V.lsShirtStripe, V.lsShirtChambray, V.lsShirtWhite] },
    { sku: 'NR-LS-09', name: 'Áo Cardigan Len Cashmere 5 Khuy', sub: 'Fine-Knit Atelier Layering Cardigan', cat: 'long-sleeve', price: 5150000, mat: '100% Cashmere 2-ply, khuy sừng tự nhiên', isNew: 1, best: 0, sold: 64, vars: [V.lsKnitCharcoal, V.lsKnitIvory] },
    { sku: 'NR-LS-10', name: 'Sơ Mi Cổ Trụ Mandarin Tối Giản', sub: 'Minimalist Band-Collar Linen Shirt', cat: 'long-sleeve', price: 2850000, mat: '55% Linen Ý, 45% Cotton thoáng mát', isNew: 0, best: 0, sold: 88, vars: [V.lsShirtWhite, V.lsShirtChambray] },
    { sku: 'NR-LS-11', name: 'Áo Polo Tay Dài Len Merino', sub: 'Long-Sleeve Tailored Knit Polo', cat: 'long-sleeve', price: 3650000, mat: '100% Merino Wool dệt mịn mặc 4 mùa', isNew: 1, best: 0, sold: 73, vars: [V.lsKnitIvory, V.lsKnitCharcoal] },

    // ==================== 3. ÁO KHOÁC (11 mẫu) ====================
    { sku: 'NR-OW-01', name: 'Áo Măng Tô Cashmere Milano', sub: 'Belted Virgin Wool & Cashmere Overcoat', cat: 'outerwear', price: 12800000, cmp: 14500000, mat: '85% Len Virgin Ý, 15% Cashmere 520gsm', isNew: 1, best: 1, sold: 84, vars: [V.owCamel, V.owBlack, V.owOlive] },
    { sku: 'NR-OW-02', name: 'Áo Khoác Field Parka Chống Nước', sub: 'Storm-System Technical Cotton Parka', cat: 'outerwear', price: 7450000, mat: '100% Cotton Gabardine phủ chống thấm Storm-System', isNew: 1, best: 1, sold: 96, vars: [V.owOlive, V.owBlack, V.owTerracotta] },
    { sku: 'NR-OW-03', name: 'Áo Khoác Sartorial Camel & Đen', sub: 'Structured Smart-Casual Tailored Jacket', cat: 'outerwear', price: 8600000, mat: '90% Cotton Twill Ý, 10% Cashmere', isNew: 1, best: 0, sold: 71, vars: [V.owSandBlazer, V.owBlack, V.owCamel] },
    { sku: 'NR-OW-04', name: 'Áo Khoác Bomber Tối Giản Đất Nung', sub: 'Minimalist Zip-Front Atelier Bomber', cat: 'outerwear', price: 5850000, cmp: 6400000, mat: 'Vải Technical Twill mờ cao cấp, khoá đồng YKK Excella', isNew: 1, best: 1, sold: 112, vars: [V.owTerracotta, V.owOlive, V.owBlack] },
    { sku: 'NR-OW-05', name: 'Áo Măng Tô Đen Obsidian Dáng Dài', sub: 'Single-Breasted Charcoal Wool Topcoat', cat: 'outerwear', price: 11900000, mat: '100% Len Virgin Ý chải mịn 480gsm', isNew: 1, best: 0, sold: 63, vars: [V.owBlack, V.owCamel] },
    { sku: 'NR-OW-06', name: 'Áo Trench Coat Cổ Điển Milano', sub: 'Water-Repellent Gabardine Trench', cat: 'outerwear', price: 9800000, mat: '100% Cotton Gabardine dệt chéo chống nước', isNew: 0, best: 0, sold: 58, vars: [V.owCamel, V.owOlive, V.owBlack] },
    { sku: 'NR-OW-07', name: 'Áo Khoác Overshirt Len Dạ Mềm', sub: 'Double-Faced Wool Shirt Jacket', cat: 'outerwear', price: 6250000, mat: '100% Double-Faced Merino Wool không lót', isNew: 1, best: 0, sold: 89, vars: [V.owOlive, V.owSandBlazer, V.owBlack] },
    { sku: 'NR-OW-08', name: 'Áo Khoác Safari 4 Túi Đai Eo', sub: 'Belted Linen-Wool Safari Jacket', cat: 'outerwear', price: 7900000, mat: '60% Linen, 40% Virgin Wool đứng phom', isNew: 0, best: 0, sold: 52, vars: [V.owSandBlazer, V.owOlive, V.owTerracotta] },
    { sku: 'NR-OW-09', name: 'Áo Khoác Harrington Cổ Đứng', sub: 'Brushed Suede-Touch Blouson Jacket', cat: 'outerwear', price: 6800000, mat: 'Cotton Chải Nhung Ý mềm mại, lót lụa kẻ', isNew: 0, best: 0, sold: 77, vars: [V.owTerracotta, V.owBlack, V.owOlive] },
    { sku: 'NR-OW-10', name: 'Áo Khoác Peacoat 2 Hàng Khuy', sub: 'Heavy Melton Wool Naval Peacoat', cat: 'outerwear', price: 10500000, mat: '100% Melton Wool 600gsm giữ ấm tối đa', isNew: 1, best: 0, sold: 49, vars: [V.owBlack, V.owCamel] },
    { sku: 'NR-OW-11', name: 'Áo Khoác Blouson Len Cashmere', sub: 'Luxury Knit-Trimmed Cashmere Blouson', cat: 'outerwear', price: 11200000, mat: '90% Virgin Wool, 10% Cashmere', isNew: 1, best: 0, sold: 44, vars: [V.owCamel, V.owBlack, V.owTerracotta] },

    // ==================== 4. QUẦN ĐÙI (10 mẫu) ====================
    { sku: 'NR-SH-01', name: 'Quần Đùi Tây Xếp Ly Cạp Cao', sub: 'Double-Pleated Tailored Dress Shorts', cat: 'shorts', price: 2150000, mat: '100% Fresco Wool Ý thoáng mát', isNew: 1, best: 1, sold: 142, vars: [V.shCream, V.shBlack, V.shSlate, V.shKhaki] },
    { sku: 'NR-SH-02', name: 'Quần Đùi Chino May Đo 7 Inch', sub: 'Tailored 7-Inch Cotton Twill Shorts', cat: 'shorts', price: 1750000, cmp: 1950000, mat: '98% Cotton Ai Cập, 2% Elastane co giãn nhẹ', isNew: 1, best: 1, sold: 168, vars: [V.shKhaki, V.shBlack, V.shSlate, V.shCream] },
    { sku: 'NR-SH-03', name: 'Quần Đùi Gurkha Đai Cài Cổ Điển', sub: 'High-Waist Gurkha Buckle Shorts', cat: 'shorts', price: 2350000, mat: '100% Cotton Drill Ý dày dặn tôn dáng', isNew: 1, best: 0, sold: 93, vars: [V.shBlack, V.shCream, V.shKhaki] },
    { sku: 'NR-SH-04', name: 'Quần Đùi Linen Resort Dây Rút', sub: 'Relaxed Belgian Linen Drawstring Shorts', cat: 'shorts', price: 1850000, mat: '100% Linen Bỉ tự nhiên mát mẻ', isNew: 1, best: 0, sold: 115, vars: [V.shSlate, V.shCream, V.shKhaki] },
    { sku: 'NR-SH-05', name: 'Quần Đùi Bermuda Ống Đứng Atelier', sub: 'Architectural Knee-Length Bermuda Shorts', cat: 'shorts', price: 2050000, mat: '100% Tropical Wool mỏng nhẹ ít nhăn', isNew: 0, best: 0, sold: 84, vars: [V.shBlack, V.shSlate, V.shCream] },
    { sku: 'NR-SH-06', name: 'Quần Đùi Seersucker Mùa Hè', sub: 'Textured Cotton Seersucker Shorts', cat: 'shorts', price: 1950000, mat: '100% Cotton Seersucker dệt nổi không bám da', isNew: 0, best: 0, sold: 71, vars: [V.shSlate, V.shBlack, V.shKhaki] },
    { sku: 'NR-SH-07', name: 'Quần Đùi Dệt Kim Resort Cashmere', sub: 'Fine-Knit Lounge Tailored Shorts', cat: 'shorts', price: 2650000, mat: '85% Cotton Pima, 15% Cashmere mềm mịn', isNew: 1, best: 0, sold: 62, vars: [V.shCream, V.shBlack] },
    { sku: 'NR-SH-08', name: 'Quần Đùi Twill Không Ly Tối Giản', sub: 'Flat-Front Minimalist Twill Shorts', cat: 'shorts', price: 1690000, mat: '100% Compact Cotton Twill', isNew: 0, best: 0, sold: 104, vars: [V.shKhaki, V.shSlate, V.shBlack] },
    { sku: 'NR-SH-09', name: 'Quần Đùi Đai Hông Side-Adjuster', sub: 'Beltless Side-Tab Tailored Shorts', cat: 'shorts', price: 2250000, mat: '100% Len Mùa Hè 240gsm', isNew: 1, best: 0, sold: 77, vars: [V.shBlack, V.shKhaki, V.shCream] },
    { sku: 'NR-SH-10', name: 'Quần Đùi Safari Túi Hộp Tinh Giản', sub: 'Refined Utility Cotton Shorts', cat: 'shorts', price: 1990000, mat: '100% Cotton Ripstop mượt cao cấp', isNew: 0, best: 0, sold: 66, vars: [V.shKhaki, V.shBlack, V.shSlate] },

    // ==================== 5. QUẦN DÀI (11 mẫu) ====================
    { sku: 'NR-TR-01', name: 'Quần Âu May Đo Cạp Cao Đen Than', sub: 'High-Rise Tailored Virgin Wool Trousers', cat: 'trousers', price: 3850000, mat: '100% Fresco Wool 280gsm thoáng khí', isNew: 1, best: 1, sold: 184, vars: [V.trBlack, V.trSlate, V.trKhaki] },
    { sku: 'NR-TR-02', name: 'Quần Tây Xếp Ly Đôi Gurkha Ý', sub: 'Double-Pleated Gurkha Wool Trousers', cat: 'trousers', price: 4250000, cmp: 4700000, mat: '100% Vitale Barberis Canonico Wool', isNew: 1, best: 1, sold: 152, vars: [V.trSlate, V.trBlack, V.trKhaki] },
    { sku: 'NR-TR-03', name: 'Quần Chino Cotton Ý Phom Ôm Vừa', sub: 'Tailored Italian Stretch Cotton Chinos', cat: 'trousers', price: 2950000, mat: '97% Cotton Ai Cập, 3% Elastane', isNew: 0, best: 1, sold: 171, vars: [V.trKhaki, V.trBlack, V.trSlate] },
    { sku: 'NR-TR-04', name: 'Quần Dài Flannel Len Chải Mùa Đông', sub: 'Brushed Wool Flannel Dress Trousers', cat: 'trousers', price: 4450000, mat: '100% Flannel Wool 340gsm giữ form hoàn hảo', isNew: 1, best: 0, sold: 88, vars: [V.trSlate, V.trBlack] },
    { sku: 'NR-TR-05', name: 'Quần Âu Dây Rút Smart-Tailored', sub: 'Drawstring Elastic-Waist Wool Pants', cat: 'trousers', price: 3650000, mat: '100% Travel Wool chống nhăn tuyệt đối', isNew: 1, best: 0, sold: 129, vars: [V.trBlack, V.trSlate, V.trKhaki] },
    { sku: 'NR-TR-06', name: 'Quần Tây Ống Suông Relaxed Pleat', sub: 'Wide-Leg Draped Sartorial Trousers', cat: 'trousers', price: 4100000, mat: '100% High-Twist Wool độ rủ cao', isNew: 1, best: 0, sold: 94, vars: [V.trSlate, V.trKhaki, V.trBlack] },
    { sku: 'NR-TR-07', name: 'Quần Jean Selvedge Nhật Đen Tuyền', sub: '13oz Japanese Raw Selvedge Denim', cat: 'trousers', price: 3950000, mat: '100% Selvedge Denim dệt biên đỏ Okayama', isNew: 0, best: 0, sold: 112, vars: [V.trBlack, V.trSlate] },
    { sku: 'NR-TR-08', name: 'Quần Dài Linen Pha Lụa Mùa Hè', sub: 'Silk-Linen Breathable Tailored Pants', cat: 'trousers', price: 3750000, mat: '65% Linen Ý, 35% Lụa tự nhiên', isNew: 1, best: 0, sold: 76, vars: [V.trKhaki, V.trSlate, V.trBlack] },
    { sku: 'NR-TR-09', name: 'Quần Tây Side-Adjuster Không Đai', sub: 'Beltless Metal-Buckle Dress Trousers', cat: 'trousers', price: 3990000, mat: '100% Super 120s Virgin Wool', isNew: 0, best: 0, sold: 103, vars: [V.trBlack, V.trSlate] },
    { sku: 'NR-TR-10', name: 'Quần Dài Nhung Tăm Corduroy Ý', sub: 'Fine-Wale Italian Corduroy Trousers', cat: 'trousers', price: 3550000, mat: '100% Cotton Corduroy 14-wale mềm mịn', isNew: 1, best: 0, sold: 61, vars: [V.trKhaki, V.trBlack] },
    { sku: 'NR-TR-11', name: 'Quần Tây Công Sở Chống Nhăn 4 Chiều', sub: 'Performance Merino Suiting Trousers', cat: 'trousers', price: 3450000, mat: '96% Merino Wool, 4% Lycra', isNew: 0, best: 0, sold: 118, vars: [V.trSlate, V.trBlack, V.trKhaki] },

    // ==================== 6. SUIT & VEST (10 mẫu) ====================
    { sku: 'NR-SU-01', name: 'Bộ Tuxedo Dạ Tiệc Le Smoking', sub: 'Midnight Satin Peak-Lapel Bespoke Tuxedo', cat: 'suits', price: 16900000, mat: '100% Barathea Wool Anh Quốc, ve lụa Silk Satin', isNew: 1, best: 1, sold: 64, vars: [V.suTuxedo, V.suBlack] },
    { sku: 'NR-SU-02', name: 'Blazer May Đo Len Ý Atelier', sub: 'Half-Canvas Super 130s Virgin Wool Blazer', cat: 'suits', price: 7900000, mat: '100% Super 130s Virgin Wool Biella', isNew: 1, best: 1, sold: 132, vars: [V.suBlack, V.suNavy, V.suCobalt, V.owSandBlazer] },
    { sku: 'NR-SU-03', name: 'Bộ Suit 3 Mảnh Kẻ Caro Biella', sub: 'Three-Piece Italian Windowpane Wool Suit', cat: 'suits', price: 14200000, cmp: 15800000, mat: '100% Merino Wool Super 140s dệt caro', isNew: 1, best: 1, sold: 78, vars: [V.suCheck, V.suCobalt, V.suNavy] },
    { sku: 'NR-SU-04', name: 'Bộ Suit Doanh Nhân Xanh Navy Đêm', sub: 'Executive Midnight Navy Two-Piece Suit', cat: 'suits', price: 12900000, mat: '100% Super 130s Worsted Wool', isNew: 1, best: 1, sold: 115, vars: [V.suNavy, V.suBlack, V.suCobalt] },
    { sku: 'NR-SU-05', name: 'Bộ Suit Bespoke Xanh Cobalt Lót Lụa', sub: 'Cobalt Blue Silk-Lined Italian Suit', cat: 'suits', price: 13600000, mat: '100% Virgin Wool, lót lụa hoạ tiết Paisley', isNew: 1, best: 0, sold: 57, vars: [V.suCobalt, V.suNavy, V.suCheck] },
    { sku: 'NR-SU-06', name: 'Bộ Suit Double-Breasted 6 Khuy', sub: 'Six-Button Peak-Lapel Power Suit', cat: 'suits', price: 15400000, mat: '100% Super 150s Wool Ý dựng Full-Canvas', isNew: 1, best: 0, sold: 48, vars: [V.suBlack, V.suNavy, V.suTuxedo] },
    { sku: 'NR-SU-07', name: 'Blazer Không Cấu Trúc Mùa Hè Camel', sub: 'Unstructured Soft-Shoulder Camel Blazer', cat: 'suits', price: 7400000, mat: '55% Linen, 45% Virgin Wool thoáng nhẹ', isNew: 0, best: 0, sold: 91, vars: [V.owSandBlazer, V.suNavy, V.suBlack] },
    { sku: 'NR-SU-08', name: 'Bộ Suit Công Sở Đen Obsidian', sub: 'Timeless Charcoal-Black Tailored Suit', cat: 'suits', price: 12500000, mat: '100% High-Twist Wool chống nhăn khi đi máy bay', isNew: 0, best: 0, sold: 104, vars: [V.suBlack, V.suTuxedo, V.suNavy] },
    { sku: 'NR-SU-09', name: 'Blazer Hopsack Du Lịch Xanh Đêm', sub: 'Crease-Resistant Hopsack Travel Blazer', cat: 'suits', price: 8200000, mat: '100% Open-Weave Hopsack Wool Biella', isNew: 1, best: 0, sold: 83, vars: [V.suNavy, V.suCobalt, V.suBlack] },
    { sku: 'NR-SU-10', name: 'Bộ Suit Lễ Phục Cưới Atelier', sub: 'Ceremonial Shawl-Lapel Silk-Trim Suit', cat: 'suits', price: 17500000, cmp: 19200000, mat: '100% Super 160s Wool & Silk Satin', isNew: 1, best: 0, sold: 42, vars: [V.suTuxedo, V.suCheck, V.suNavy] },
  ]

  return raw.map((item, idx) => ({
    id: `p-${String(idx + 1).padStart(2, '0')}`,
    slug: item.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, ''),
    sku: item.sku,
    name: item.name,
    subtitle: item.sub,
    category: item.cat,
    price: item.price,
    compareAtPrice: item.cmp ?? null,
    sizes:
      item.cat === 'shorts' || item.cat === 'trousers'
        ? ['29', '30', '31', '32', '34']
        : item.cat === 'suits'
          ? ['46', '48', '50', '52']
          : ['S', 'M', 'L', 'XL'],
    material: item.mat,
    origin: 'Chế tác thủ công tại NOIRÉ Men’s Atelier — Vải nhập khẩu Ý',
    care: 'Giặt khô hoặc giặt nhẹ theo nhãn chất liệu. Ủi hơi nước nhiệt độ thấp.',
    description: `${item.name} (${item.sub}) mang đường cắt sắc nét chuẩn mực, cân bằng hoàn hảo giữa sự thoải mái hàng ngày và vẻ sang trọng vượt thời gian của NOIRÉ.`,
    stock: 10 + ((idx * 7) % 34),
    featured: idx % 3 === 0 ? 1 : 0,
    isNew: item.isNew,
    bestSeller: item.best,
    soldCount: 0,
    variants: item.vars,
  }))
}

function syncV3Catalog() {
  const migrated = db.prepare("SELECT 1 FROM meta_migrations WHERE key = 'catalog_v3_64items'").get()
  if (migrated) return

  const now = new Date().toISOString()

  db.exec('BEGIN')
  try {
    // Rebuild categories & products cleanly to 6 pure clothing categories & 64 items
    db.exec('DELETE FROM wishlist_items')
    db.exec('DELETE FROM product_variants')
    db.exec('DELETE FROM products')
    db.exec('DELETE FROM categories')

    const insertCat = db.prepare(
      'INSERT INTO categories (slug, name, tagline, image, sort_order) VALUES (?, ?, ?, ?, ?)',
    )
    const categories = [
      ['short-sleeve', 'Áo tay ngắn', 'Polo dệt kim, Supima & sơ mi Cuban', '/images/ss-white.jpg', 1],
      ['long-sleeve', 'Áo tay dài', 'Sơ mi Giza 87 & len Cashmere 2-ply', '/images/prod-knit.jpg', 2],
      ['outerwear', 'Áo khoác', 'Măng tô Cashmere, Trench & Parka', '/images/coat-trench.jpg', 3],
      ['shorts', 'Quần đùi', 'Quần đùi tây xếp ly, Gurkha & Linen', '', 4],
      ['trousers', 'Quần dài', 'Quần âu cạp cao, Chino & Selvedge', '/images/trousers-gray.jpg', 5],
      ['suits', 'Suit & Vest', 'Tuxedo Le Smoking, 3 mảnh & Blazer Ý', '/images/hero-smoking.jpg', 6],
    ]
    for (const c of categories) insertCat.run(...c)

    const insertProd = db.prepare(`
      INSERT INTO products (
        id, slug, sku, name, subtitle, category, price, compare_at_price,
        sizes_json, material, origin, care, description, stock, featured, is_new, best_seller, sold_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const insertVar = db.prepare(`
      INSERT INTO product_variants (
        id, product_id, color_name, color_hex, image_url, hover_image_url, gallery_json, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)

    const catalog = buildCatalog64()
    for (const p of catalog) {
      insertProd.run(
        p.id, p.slug, p.sku, p.name, p.subtitle, p.category, p.price, p.compareAtPrice,
        JSON.stringify(p.sizes), p.material, p.origin, p.care, p.description,
        p.stock, p.featured, p.isNew, p.bestSeller, p.soldCount, now,
      )
      p.variants.forEach((v, idx) => {
        insertVar.run(
          `${p.id}-v${idx + 1}`, p.id, v.colorName, v.colorHex, v.image, v.hover, JSON.stringify(v.gallery), idx,
        )
      })
    }

    // Seed sample users using passwords from environment variables (never hardcoded)
    const SEED_ACCOUNTS = [
      { id: 'u-admin', name: 'Trần Minh Quân', email: 'admin@noire-atelier.vn', envKey: 'SEED_ADMIN_PASSWORD', phone: '0255 382 8686', address: '128 Quang Trung, P. Lê Hồng Phong', city: 'Quảng Ngãi', role: 'Admin', tier: 'Atelier VIP', spent: 0, joined: '2025-02-14' },
      { id: 'u-vip', name: 'Nguyễn Hoàng Nam', email: 'nam.nguyen@gmail.com', envKey: 'SEED_CUSTOMER_PASSWORD', phone: '0912 345 678', address: '15 Lý Thái Tổ, Hoàn Kiếm', city: 'Hà Nội', role: 'Customer', tier: 'Atelier VIP', spent: 18630000, joined: '2025-08-21' },
      { id: 'u-staff', name: 'Lê Gia Bảo', email: 'stylist@noire-atelier.vn', envKey: 'SEED_STAFF_PASSWORD', phone: '0988 123 456', address: '42 Quang Trung, TP. Quảng Ngãi', city: 'Quảng Ngãi', role: 'Staff', tier: 'Member', spent: 0, joined: '2025-10-05' },
    ]
    const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c
    if (userCount === 0) {
      const insertUser = db.prepare(`
        INSERT INTO users (id, full_name, email, password_hash, phone, address, city, role, tier, total_spent, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      const isProd = process.env.NODE_ENV === 'production'
      for (const acc of SEED_ACCOUNTS) {
        let rawPass = process.env[acc.envKey]?.trim() || ''
        if (!rawPass) {
          if (isProd) continue
          rawPass = crypto.randomBytes(9).toString('base64url')
          if (process.env.NOIRE_SILENT_LOGS !== '1') {
            console.info(`[NOIRÉ Seed] Tạo mật khẩu dev cho ${acc.email} (${acc.role}): ${rawPass}`)
          }
        }
        insertUser.run(acc.id, acc.name, acc.email, bcrypt.hashSync(rawPass, 10), acc.phone, acc.address, acc.city, acc.role, acc.tier, acc.spent, acc.joined)
      }
    }

    const discCount = db.prepare('SELECT COUNT(*) AS c FROM discounts').get().c
    if (discCount === 0) {
      const insertDiscount = db.prepare(`
        INSERT INTO discounts (id, code, type, value, min_order, active, used_count, description)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      insertDiscount.run('d-01', 'NOIRE10', 'percent', 10, 2000000, 1, 42, 'Ưu đãi 10% cho đơn từ 2.000.000₫')
      insertDiscount.run('d-02', 'ATELIER500', 'fixed', 500000, 5000000, 1, 19, 'Giảm thẳng 500.000₫ cho đơn từ 5.000.000₫')
      insertDiscount.run('d-03', 'VIP20', 'percent', 20, 12000000, 1, 8, 'Đặc quyền VIP giảm 20% đơn từ 12.000.000₫')
    }

    const orderCount = db.prepare('SELECT COUNT(*) AS c FROM orders').get().c
    if (orderCount === 0) {
      const insertOrder = db.prepare(`
        INSERT INTO orders (id, code, user_id, customer_name, customer_email, customer_phone, address, city, payment_method, payment_status, transaction_id, subtotal, discount_amount, shipping_fee, total, promo_code, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      const insertOrderItem = db.prepare(`
        INSERT INTO order_items (order_id, product_id, name, image, size, color, price, quantity)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      insertOrder.run('ord-01', 'NR-2026-0842', 'u-vip', 'Nguyễn Hoàng Nam', 'nam.nguyen@gmail.com', '0912 345 678', '15 Lý Thái Tổ, Hoàn Kiếm', 'Hà Nội', 'BankTransfer', 'Paid', 'VQR-884210', 20700000, 2070000, 0, 18630000, 'NOIRE10', 'Delivered', '2026-12-18T09:15:00Z')
      insertOrderItem.run('ord-01', 'p-23', 'Áo Măng Tô Cashmere Milano', '/images/coat-camel.jpg', 'L', 'Vàng cát Camel', 12800000, 1)
      insertOrderItem.run('ord-01', 'p-56', 'Blazer May Đo Len Ý Atelier', '/images/blazer-black.jpg', 'L', 'Đen Obsidian', 7900000, 1)

      insertOrder.run('ord-02', 'NR-2026-0843', null, 'Phạm Đức Anh', 'ducanh.pham@outlook.com', '0938 776 221', '214 Pasteur, Quận 3', 'TP. Hồ Chí Minh', 'Card', 'Paid', 'CARD-991042', 8500000, 500000, 0, 8000000, 'ATELIER500', 'Shipping', '2026-12-21T14:40:00Z')
      insertOrderItem.run('ord-02', 'p-13', 'Áo Len Cổ Lọ Cashmere Nguyên Bản', '/images/prod-knit.jpg', 'M', 'Trắng ngà Ivory', 4650000, 1)
      insertOrderItem.run('ord-02', 'p-44', 'Quần Âu May Đo Cạp Cao Đen Than', '/images/trousers-black.jpg', 'M', 'Đen than', 3850000, 1)
    }

    // Seed sample wishlist items
    const adminExists = db.prepare("SELECT 1 FROM users WHERE id = 'u-admin'").get()
    if (adminExists) {
      db.prepare('INSERT OR IGNORE INTO wishlist_items (user_id, product_id, created_at) VALUES (?, ?, ?)').run('u-admin', 'p-23', now)
      db.prepare('INSERT OR IGNORE INTO wishlist_items (user_id, product_id, created_at) VALUES (?, ?, ?)').run('u-admin', 'p-55', now)
    }

    db.prepare("INSERT INTO meta_migrations (key, applied_at) VALUES ('catalog_v3_64items', ?)").run(now)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

syncV3Catalog()

function syncV4AuditFixes() {
  const migrated = db.prepare("SELECT 1 FROM meta_migrations WHERE key = 'catalog_v4_audit_fixes'").get()
  if (migrated) return
  const now = new Date().toISOString()
  db.exec('BEGIN')
  try {
    // 1. Replace tie/belt image on shorts category with actual chino/shorts editorial image
    db.prepare("UPDATE categories SET image = '/images/shorts-khaki.jpg' WHERE slug = 'shorts'").run()
    // 2. Replace shorts-cream.jpg (tie/belt photo) across product variants with shorts-khaki.jpg
    db.prepare("UPDATE product_variants SET image_url = '/images/shorts-khaki.jpg' WHERE image_url = '/images/shorts-cream.jpg'").run()
    db.prepare("UPDATE product_variants SET hover_image_url = '/images/shorts-khaki.jpg' WHERE hover_image_url = '/images/shorts-cream.jpg'").run()
    const creamVars = db.prepare("SELECT id, gallery_json FROM product_variants WHERE gallery_json LIKE '%shorts-cream.jpg%'").all()
    const updGal = db.prepare('UPDATE product_variants SET gallery_json = ? WHERE id = ?')
    for (const v of creamVars) {
      updGal.run(v.gallery_json.replaceAll('/images/shorts-cream.jpg', '/images/shorts-khaki.jpg'), v.id)
    }
    // 3. Assign realistic sizes per category: 29–34 for shorts & trousers, 46–52 for suits
    db.prepare("UPDATE products SET sizes_json = ? WHERE category IN ('shorts', 'trousers')").run(JSON.stringify(['29', '30', '31', '32', '34']))
    db.prepare("UPDATE products SET sizes_json = ? WHERE category = 'suits'").run(JSON.stringify(['46', '48', '50', '52']))

    db.prepare("INSERT INTO meta_migrations (key, applied_at) VALUES ('catalog_v4_audit_fixes', ?)").run(now)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

syncV4AuditFixes()

function syncSeedPasswordsFromEnv() {
  const isProd = process.env.NODE_ENV === 'production'
  const mapped = [
    { id: 'u-admin', email: 'admin@noire-atelier.vn', role: 'Admin', envKey: 'SEED_ADMIN_PASSWORD' },
    { id: 'u-vip', email: 'nam.nguyen@gmail.com', role: 'Customer', envKey: 'SEED_CUSTOMER_PASSWORD' },
    { id: 'u-staff', email: 'stylist@noire-atelier.vn', role: 'Staff', envKey: 'SEED_STAFF_PASSWORD' },
  ]
  const rotatedLegacy = db.prepare("SELECT 1 FROM meta_migrations WHERE key = 'security_v5_rotate_legacy_passwords'").get()

  for (const item of mapped) {
    const userRow = db.prepare('SELECT id, email FROM users WHERE id = ?').get(item.id)
    if (!userRow) continue
    const envPass = process.env[item.envKey]?.trim()
    if (envPass && envPass.length >= 6) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(envPass, 10), item.id)
    } else if (!rotatedLegacy) {
      // Rotate previously hardcoded seed password on existing databases
      const randomPass = crypto.randomBytes(9).toString('base64url')
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(randomPass, 10), item.id)
      if (!isProd && process.env.NOIRE_SILENT_LOGS !== '1') {
        console.info(`[NOIRÉ Security] Đã xoay vòng mật khẩu mẫu cũ cho ${item.email} (${item.role}). Mật khẩu tạm: ${randomPass} (hoặc đặt ${item.envKey} trong .env)`)
      }
    }
  }

  if (!rotatedLegacy) {
    db.prepare("INSERT INTO meta_migrations (key, applied_at) VALUES ('security_v5_rotate_legacy_passwords', ?)").run(new Date().toISOString())
  }
}

syncSeedPasswordsFromEnv()

function syncV5CleanShortsAndGallery() {
  const migrated = db.prepare("SELECT 1 FROM meta_migrations WHERE key = 'catalog_v5_clean_shorts_and_gallery'").get()
  if (migrated) return
  const now = new Date().toISOString()
  db.exec('BEGIN')
  try {
    // 1. Clear misassigned trouser images from shorts category & all 10 shorts products
    db.prepare("UPDATE categories SET image = '' WHERE slug = 'shorts'").run()
    db.prepare(`
      UPDATE product_variants
      SET image_url = '', hover_image_url = '', gallery_json = '[]'
      WHERE product_id IN (SELECT id FROM products WHERE category = 'shorts')
    `).run()

    // 2. Remove misassigned shorts-navy.jpg (multi-tee flatlay) and shorts-cream.jpg (tie/belt) from ALL galleries
    const allVars = db.prepare('SELECT id, image_url, hover_image_url, gallery_json FROM product_variants').all()
    const updVar = db.prepare('UPDATE product_variants SET image_url = ?, hover_image_url = ?, gallery_json = ? WHERE id = ?')
    const badImages = new Set(['/images/shorts-navy.jpg', '/images/shorts-cream.jpg'])
    for (const v of allVars) {
      let gallery = []
      try { gallery = JSON.parse(v.gallery_json || '[]') } catch { gallery = [] }
      const cleanedGallery = gallery.filter((img) => img && !badImages.has(img))
      const nextImg = badImages.has(v.image_url) ? (cleanedGallery[0] || '') : v.image_url
      const nextHover = badImages.has(v.hover_image_url) ? nextImg : v.hover_image_url
      if (
        nextImg !== v.image_url ||
        nextHover !== v.hover_image_url ||
        cleanedGallery.length !== gallery.length
      ) {
        updVar.run(nextImg, nextHover, JSON.stringify(cleanedGallery), v.id)
      }
    }

    // 3. Also fix tee hover_image_url so solid tees don't swap to wrong color on hover
    db.prepare(`
      UPDATE product_variants
      SET hover_image_url = image_url
      WHERE product_id IN (SELECT id FROM products WHERE category = 'short-sleeve')
        AND image_url IN ('/images/tee-black.jpg', '/images/tee-navy.jpg', '/images/tee-burgundy.jpg')
    `).run()

    db.prepare("INSERT INTO meta_migrations (key, applied_at) VALUES ('catalog_v5_clean_shorts_and_gallery', ?)").run(now)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

syncV5CleanShortsAndGallery()

function syncV6RealSoldCounts() {
  const migrated = db.prepare("SELECT 1 FROM meta_migrations WHERE key = 'catalog_v6_sync_sold_count'").get()
  if (migrated) return
  db.exec('BEGIN')
  try {
    db.exec('UPDATE products SET sold_count = 0')
    db.exec(`
      UPDATE products
      SET sold_count = COALESCE((
        SELECT SUM(oi.quantity)
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        WHERE oi.product_id = products.id AND o.status != 'Cancelled'
      ), 0)
    `)
    db.prepare("INSERT INTO meta_migrations (key, applied_at) VALUES ('catalog_v6_sync_sold_count', ?)").run(new Date().toISOString())
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

syncV6RealSoldCounts()

function syncV7CleanMediaAndHover() {
  const migrated = db.prepare("SELECT 1 FROM meta_migrations WHERE key = 'catalog_v7_clean_media_and_hover'").get()
  if (migrated) return
  db.exec('BEGIN')
  try {
    // 1. Update category covers away from misgendered/third-party-tagged photos
    db.prepare("UPDATE categories SET image = '/images/coat-trench.jpg' WHERE slug = 'outerwear'").run()
    db.prepare("UPDATE categories SET image = '/images/trousers-gray.jpg' WHERE slug = 'trousers'").run()

    // 2. Remove disqualified images (women's coat, women's heart shirt, 3rd-party labels, suit-as-overcoat, Acne jeans-as-dress-trousers)
    const disqualified = new Set([
      '/images/coat-camel.jpg',
      '/images/ss-shirt.jpg',
      '/images/blazer-navy.jpg',
      '/images/shirt-black.jpg',
      '/images/shirt-white.jpg',
      '/images/cand-coat-black.jpg',
      '/images/trousers-slate-clean.jpg',
      '/images/trousers-black.jpg',
      '/images/shorts-navy.jpg',
      '/images/shorts-cream.jpg',
    ])

    const allVars = db.prepare('SELECT id, image_url, hover_image_url, gallery_json FROM product_variants').all()
    const updVar = db.prepare('UPDATE product_variants SET image_url = ?, hover_image_url = ?, gallery_json = ? WHERE id = ?')
    for (const v of allVars) {
      const nextImg = v.image_url && !disqualified.has(v.image_url) ? v.image_url : ''
      if (!nextImg) {
        updVar.run('', '', '[]', v.id)
      } else if (nextImg === '/images/ss-white.jpg') {
        // Same-color white folded tee hover is accurate
        updVar.run('/images/ss-white.jpg', '/images/tee-white-fold.jpg', JSON.stringify(['/images/ss-white.jpg', '/images/tee-white-fold.jpg']), v.id)
      } else {
        // Keep hover & gallery strictly locked to the selected color (zero cross-color swapping!)
        updVar.run(nextImg, nextImg, JSON.stringify([nextImg]), v.id)
      }
    }

    db.prepare("INSERT INTO meta_migrations (key, applied_at) VALUES ('catalog_v7_clean_media_and_hover', ?)").run(new Date().toISOString())
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

syncV7CleanMediaAndHover()

export function getQrExpiryMinutes() {
  const parsed = Number(process.env.QR_EXPIRY_MINUTES)
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 15
}

export function syncProductTotalStock(productId) {
  const row = db
    .prepare('SELECT COALESCE(SUM(stock), 0) AS total FROM product_variant_stocks WHERE product_id = ?')
    .get(productId)
  const total = Math.max(0, Number(row?.total || 0))
  db.prepare('UPDATE products SET stock = ? WHERE id = ?').run(total, productId)
  return total
}

export function getVariantStock(productId, colorName, size) {
  const row = db
    .prepare('SELECT stock FROM product_variant_stocks WHERE product_id = ? AND color_name = ? AND size = ?')
    .get(productId, colorName, size)
  return row ? Math.max(0, Number(row.stock || 0)) : 0
}

function prioritizeSizesMiddleOut(sizes) {
  const list = Array.isArray(sizes) ? sizes.filter(Boolean) : []
  const ordered = []
  let left = Math.floor((list.length - 1) / 2)
  let right = left + 1
  while (left >= 0 || right < list.length) {
    if (left >= 0) ordered.push(list[left--])
    if (right < list.length) ordered.push(list[right++])
  }
  return ordered
}

export function distributeTotalStockToVariants(productId, colorNames, sizes, totalStock) {
  const safeColors = Array.from(new Set((colorNames || []).map((c) => String(c || '').trim()).filter(Boolean)))
  const safeSizes = Array.from(new Set((sizes || []).map((s) => String(s || '').trim()).filter(Boolean)))
  const safeTotal = Math.max(0, Math.trunc(Number(totalStock) || 0))
  if (safeColors.length === 0 || safeSizes.length === 0) return

  const orderedSizes = prioritizeSizesMiddleOut(safeSizes)
  const cells = []
  for (const sz of orderedSizes) {
    for (const colorName of safeColors) {
      cells.push({ colorName, size: sz })
    }
  }
  const base = Math.floor(safeTotal / cells.length)
  const rem = safeTotal % cells.length

  const upsert = db.prepare(`
    INSERT INTO product_variant_stocks (product_id, color_name, size, stock)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(product_id, color_name, size) DO UPDATE SET stock = excluded.stock
  `)
  cells.forEach((cell, idx) => {
    upsert.run(productId, cell.colorName, cell.size, base + (idx < rem ? 1 : 0))
  })
  syncProductTotalStock(productId)
}

export function replaceProductVariantStocks(productId, colors, sizes, fallbackTotalStock, isNewProduct = false) {
  const safeSizes = Array.from(new Set((sizes || []).map((s) => String(s || '').trim()).filter(Boolean)))
  const colorList = (colors || []).map((c) => ({
    name: String(c.name || 'Mặc định').trim(),
    sizeStocks: c.sizeStocks && typeof c.sizeStocks === 'object' ? c.sizeStocks : null,
  }))
  const colorNames = colorList.map((c) => c.name)

  const existingRows = db
    .prepare('SELECT color_name, size, stock FROM product_variant_stocks WHERE product_id = ?')
    .all(productId)
  const existingMap = new Map(existingRows.map((r) => [`${r.color_name}__${r.size}`, Math.max(0, Number(r.stock || 0))]))
  const existingTotal = existingRows.reduce((s, r) => s + Math.max(0, Number(r.stock || 0)), 0)

  const hasExplicitVariantStocks = colorList.some((c) => c.sizeStocks && Object.keys(c.sizeStocks).length > 0)

  db.prepare('DELETE FROM product_variant_stocks WHERE product_id = ?').run(productId)

  if (hasExplicitVariantStocks) {
    const ins = db.prepare(`
      INSERT INTO product_variant_stocks (product_id, color_name, size, stock)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(product_id, color_name, size) DO UPDATE SET stock = excluded.stock
    `)
    for (const c of colorList) {
      for (const sz of safeSizes) {
        let qty = 0
        if (c.sizeStocks && sz in c.sizeStocks && c.sizeStocks[sz] !== '' && c.sizeStocks[sz] !== null && c.sizeStocks[sz] !== undefined) {
          qty = Math.max(0, Math.trunc(Number(c.sizeStocks[sz]) || 0))
        } else if (existingMap.has(`${c.name}__${sz}`)) {
          qty = existingMap.get(`${c.name}__${sz}`)
        }
        ins.run(productId, c.name, sz, qty)
      }
    }
    syncProductTotalStock(productId)
    return
  }

  // If no explicit per-variant map was sent:
  // - On new product or when caller explicitly changed total stock, distribute evenly
  // - Otherwise preserve existing per-variant stocks for matching (color, size) cells
  const requestedTotal = Math.max(0, Math.trunc(Number(fallbackTotalStock) || 0))
  if (isNewProduct || existingRows.length === 0 || requestedTotal !== existingTotal) {
    distributeTotalStockToVariants(productId, colorNames, safeSizes, requestedTotal)
    return
  }

  const ins = db.prepare(`
    INSERT INTO product_variant_stocks (product_id, color_name, size, stock)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(product_id, color_name, size) DO UPDATE SET stock = excluded.stock
  `)
  for (const colorName of colorNames) {
    for (const sz of safeSizes) {
      const qty = existingMap.get(`${colorName}__${sz}`) ?? 0
      ins.run(productId, colorName, sz, qty)
    }
  }
  syncProductTotalStock(productId)
}

export function recalculateUserTotalSpent(userId) {
  if (!userId) return 0
  const row = db
    .prepare("SELECT COALESCE(SUM(total), 0) AS total FROM orders WHERE user_id = ? AND status = 'Delivered'")
    .get(userId)
  const total = Math.max(0, Number(row?.total || 0))
  db.prepare('UPDATE users SET total_spent = ? WHERE id = ?').run(total, userId)
  return total
}

function syncV8VariantStocksAndTotalSpent() {
  const migrated = db.prepare("SELECT 1 FROM meta_migrations WHERE key = 'core_v8_variant_stock_and_delivered_spent'").get()
  if (migrated) return

  db.exec('BEGIN')
  try {
    const allProds = db.prepare('SELECT id, sizes_json, stock FROM products').all()
    for (const p of allProds) {
      const varRows = db
        .prepare('SELECT color_name FROM product_variants WHERE product_id = ? ORDER BY sort_order ASC')
        .all(p.id)
      let sizes = []
      try { sizes = JSON.parse(p.sizes_json || '[]') } catch { sizes = [] }
      const colorNames = varRows.map((v) => v.color_name)
      if (colorNames.length > 0 && sizes.length > 0) {
        distributeTotalStockToVariants(p.id, colorNames, sizes, p.stock)
      }
    }

    // Recalculate total_spent strictly from Delivered orders only
    db.exec(`
      UPDATE users
      SET total_spent = COALESCE((
        SELECT SUM(total) FROM orders WHERE user_id = users.id AND status = 'Delivered'
      ), 0)
    `)

    db.prepare("INSERT INTO meta_migrations (key, applied_at) VALUES ('core_v8_variant_stock_and_delivered_spent', ?)").run(
      new Date().toISOString(),
    )
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

syncV8VariantStocksAndTotalSpent()

export function recordOrderEvent(orderId, { status, title, note = '', actor = 'system', createdAt = new Date().toISOString() }) {
  const id = `evt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`
  db.prepare(`
    INSERT INTO order_events (id, order_id, status, title, note, actor, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, orderId, String(status || 'Pending'), String(title || '').slice(0, 200), String(note || '').slice(0, 500), String(actor || 'system').slice(0, 80), createdAt)
  return id
}

function syncV9OrderEventsBackfill() {
  const migrated = db.prepare("SELECT 1 FROM meta_migrations WHERE key = 'orders_v9_seed_initial_events'").get()
  if (migrated) return

  const statusTitleMap = {
    Pending: 'Đơn hàng đang chờ xác nhận',
    Processing: 'Atelier đang chuẩn bị đơn hàng',
    Shipping: 'Đơn hàng đã bàn giao đơn vị vận chuyển',
    Delivered: 'Đơn hàng đã giao thành công',
    Cancelled: 'Đơn hàng đã bị huỷ',
  }

  db.exec('BEGIN')
  try {
    const orders = db.prepare('SELECT id, code, status, payment_method, created_at FROM orders').all()
    for (const o of orders) {
      const hasEvt = db.prepare('SELECT 1 FROM order_events WHERE order_id = ? LIMIT 1').get(o.id)
      if (hasEvt) continue
      recordOrderEvent(o.id, {
        status: 'Pending',
        title: `Tạo đơn hàng ${o.code}`,
        note: `Phương thức thanh toán: ${o.payment_method}`,
        actor: 'customer',
        createdAt: o.created_at,
      })
      if (o.status !== 'Pending') {
        recordOrderEvent(o.id, {
          status: o.status,
          title: statusTitleMap[o.status] || o.status,
          note: '',
          actor: 'system',
          createdAt: o.created_at,
        })
      }
    }
    db.prepare("INSERT INTO meta_migrations (key, applied_at) VALUES ('orders_v9_seed_initial_events', ?)").run(
      new Date().toISOString(),
    )
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

syncV9OrderEventsBackfill()

function buildSandboxQrSvg(orderCode, amount) {
  // Deterministic visual QR matrix SVG clearly labeled SANDBOX DEMO so no real money is ever sent to a stranger
  const seed = `${orderCode}:${amount}`
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const size = 21
  const cell = 8
  const pad = 20
  let rects = ''
  const drawFinder = (ox, oy) => {
    rects += `<rect x="${pad + ox * cell}" y="${pad + oy * cell}" width="${7 * cell}" height="${7 * cell}" fill="#111"/>`
    rects += `<rect x="${pad + (ox + 1) * cell}" y="${pad + (oy + 1) * cell}" width="${5 * cell}" height="${5 * cell}" fill="#fff"/>`
    rects += `<rect x="${pad + (ox + 2) * cell}" y="${pad + (oy + 2) * cell}" width="${3 * cell}" height="${3 * cell}" fill="#111"/>`
  }
  drawFinder(0, 0)
  drawFinder(size - 7, 0)
  drawFinder(0, size - 7)
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inFinder = (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8)
      const inCenter = r >= 8 && r <= 12 && c >= 7 && c <= 13
      if (inFinder || inCenter) continue
      h = Math.imul(h ^ (r * 31 + c * 17), 16777619) >>> 0
      if ((h & 3) === 0 || (h & 7) === 3) {
        rects += `<rect x="${pad + c * cell}" y="${pad + r * cell}" width="${cell}" height="${cell}" fill="#111"/>`
      }
    }
  }
  const totalPx = pad * 2 + size * cell
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalPx} ${totalPx + 36}" width="${totalPx}" height="${totalPx + 36}">
    <rect width="100%" height="100%" rx="12" fill="#ffffff"/>
    ${rects}
    <rect x="${pad + 7 * cell - 2}" y="${pad + 8 * cell - 2}" width="${7 * cell + 4}" height="${5 * cell + 4}" rx="4" fill="#111111"/>
    <text x="${totalPx / 2}" y="${pad + 10.6 * cell}" text-anchor="middle" fill="#B49A70" font-family="sans-serif" font-size="10" font-weight="700" letter-spacing="1.5">NOIRÉ</text>
    <text x="${totalPx / 2}" y="${pad + 12.2 * cell}" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="7" letter-spacing="1">DEMO</text>
    <rect x="16" y="${totalPx}" width="${totalPx - 32}" height="24" rx="12" fill="#F5F2EC" stroke="#B49A70"/>
    <text x="${totalPx / 2}" y="${totalPx + 15}" text-anchor="middle" fill="#7C633A" font-family="sans-serif" font-size="9.5" font-weight="700">MÃ MÔ PHỎNG SANDBOX · KHÔNG CK THẬT</text>
  </svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export function buildVietQr(orderCode, amount, createdAtIso) {
  const realAcc = process.env.VIETQR_ACCOUNT_NO?.trim()
  const isSandbox = !realAcc
  const bankCode = process.env.VIETQR_BANK_CODE?.trim() || 'SANDBOX'
  const bankName = isSandbox
    ? 'Cổng Thanh Toán Mô Phỏng (Demo / Sandbox)'
    : (process.env.VIETQR_BANK_NAME?.trim() || bankCode)
  const accountNo = realAcc || 'SANDBOX-DEMO-NOIRE'
  const accountName = process.env.VIETQR_ACCOUNT_NAME?.trim() || 'NOIRE ATELIER (DEMO)'
  const transferMemo = `NOIRE ${orderCode}`
  const qrUrl = isSandbox
    ? buildSandboxQrSvg(orderCode, Math.round(amount))
    : `https://img.vietqr.io/image/${bankCode}-${accountNo}-compact2.png?amount=${Math.round(amount)}&addInfo=${encodeURIComponent(transferMemo)}&accountName=${encodeURIComponent(accountName)}`
  const baseMs = createdAtIso ? new Date(createdAtIso).getTime() : Date.now()
  const expiresAt = new Date(baseMs + getQrExpiryMinutes() * 60 * 1000).toISOString()
  return { bankCode, bankName, accountNo, accountName, amount: Math.round(amount), transferMemo, qrUrl, expiresAt, isSandbox }
}

export function hydrateProduct(row) {
  if (!row) return null
  const cat = db.prepare('SELECT name FROM categories WHERE slug = ?').get(row.category)
  const sizes = JSON.parse(row.sizes_json)
  const stockRows = db
    .prepare('SELECT color_name, size, stock FROM product_variant_stocks WHERE product_id = ?')
    .all(row.id)
  const stockMap = new Map(stockRows.map((s) => [`${s.color_name}__${s.size}`, Math.max(0, Number(s.stock || 0))]))

  const variants = db
    .prepare('SELECT * FROM product_variants WHERE product_id = ? ORDER BY sort_order ASC')
    .all(row.id)
    .map((v) => {
      const sizeStocks = {}
      for (const sz of sizes) {
        sizeStocks[sz] = stockMap.get(`${v.color_name}__${sz}`) ?? 0
      }
      return {
        id: v.id,
        name: v.color_name,
        hex: v.color_hex,
        image: v.image_url,
        hoverImage: v.hover_image_url,
        gallery: JSON.parse(v.gallery_json),
        sizeStocks,
      }
    })

  const images = Array.from(new Set(variants.flatMap((v) => v.gallery).filter(Boolean)))
  const revAgg = db
    .prepare('SELECT COUNT(*) AS cnt, COALESCE(AVG(rating), 0) AS avg_rating FROM product_reviews WHERE product_id = ?')
    .get(row.id)
  const reviewCount = Number(revAgg?.cnt || 0)
  const ratingAvg = reviewCount > 0 ? Math.round(Number(revAgg.avg_rating) * 10) / 10 : 0

  return {
    id: row.id,
    slug: row.slug,
    sku: row.sku,
    name: row.name,
    subtitle: row.subtitle,
    category: row.category,
    categoryLabel: cat?.name ?? row.category,
    price: row.price,
    compareAtPrice: row.compare_at_price ?? undefined,
    images,
    colors: variants,
    sizes,
    material: row.material,
    origin: row.origin,
    care: row.care,
    description: row.description,
    stock: row.stock,
    featured: Boolean(row.featured),
    isNew: Boolean(row.is_new),
    bestSeller: Boolean(row.best_seller),
    soldCount: row.sold_count,
    ratingAvg,
    reviewCount,
  }
}

export function sanitizeUser(u) {
  if (!u) return null
  return {
    id: u.id,
    fullName: u.full_name,
    email: u.email,
    phone: u.phone,
    address: u.address,
    city: u.city,
    role: u.role,
    tier: u.tier,
    joinedAt: u.created_at,
    totalSpent: u.total_spent,
  }
}

export function hydrateOrder(row) {
  const items = db
    .prepare('SELECT product_id, name, image, size, color, price, quantity FROM order_items WHERE order_id = ?')
    .all(row.id)
    .map((i) => ({
      productId: i.product_id,
      name: i.name,
      image: i.image,
      size: i.size,
      color: i.color,
      price: i.price,
      quantity: i.quantity,
    }))
  const events = db
    .prepare('SELECT id, status, title, note, actor, created_at FROM order_events WHERE order_id = ? ORDER BY created_at ASC, rowid ASC')
    .all(row.id)
    .map((e) => ({
      id: e.id,
      status: e.status,
      title: e.title,
      note: e.note || '',
      actor: e.actor || 'system',
      createdAt: e.created_at,
    }))
  const order = {
    id: row.id,
    code: row.code,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    address: row.address,
    city: row.city,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status || 'COD',
    transactionId: row.transaction_id ?? undefined,
    trackingCode: row.tracking_code ?? undefined,
    shippingCarrier: row.shipping_carrier ?? undefined,
    deliverySlot: row.delivery_slot ?? undefined,
    giftWrap: Boolean(row.gift_wrap),
    subtotal: row.subtotal,
    discountAmount: row.discount_amount,
    shippingFee: row.shipping_fee,
    total: row.total,
    promoCode: row.promo_code ?? undefined,
    status: row.status,
    createdAt: row.created_at,
    items,
    events,
  }
  if (row.payment_method === 'BankTransfer' && order.paymentStatus === 'Unpaid' && row.status !== 'Cancelled') {
    order.vietQr = buildVietQr(order.code, order.total, order.createdAt)
  }
  return order
}
