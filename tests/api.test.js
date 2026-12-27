import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// Configure isolated temporary SQLite database & test env BEFORE importing server modules
const tempDbPath = path.join(os.tmpdir(), `noire-test-${process.pid}-${Date.now()}.db`)
process.env.NOIRE_DB_PATH = tempDbPath
process.env.NOIRE_NO_LISTEN = '1'
process.env.NOIRE_SILENT_LOGS = '1'
process.env.NOIRE_MAIL_MODE = 'sandbox'
process.env.JWT_SECRET = 'noire-automated-test-secret-at-least-32-bytes'
process.env.SEED_ADMIN_PASSWORD = 'AdminTestPassword123'
process.env.SEED_STAFF_PASSWORD = 'StaffTestPassword123'
process.env.SEED_CUSTOMER_PASSWORD = 'CustomerTestPassword123'
process.env.QR_EXPIRY_MINUTES = '15'
process.env.VIETQR_ACCOUNT_NO = ''

const dbMod = await import('../server/db.js')
const srvMod = await import('../server/index.js')

const { db } = dbMod
const { startServer, expireOverdueQrOrders } = srvMod

let server
let baseUrl = ''
let adminToken = ''

async function api(pathname, options = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  })
  const text = await res.text()
  let body = null
  try { body = text ? JSON.parse(text) : null } catch { body = text }
  return { status: res.status, body }
}

function getDiscountUsedCount(code) {
  const row = db.prepare('SELECT used_count FROM discounts WHERE UPPER(code) = UPPER(?)').get(code)
  return row ? Number(row.used_count) : 0
}

describe('NOIRÉ Core Backend Suite (Group A + F1)', () => {
  before(async () => {
    server = startServer(0)
    await new Promise((resolve) => {
      if (server.listening) return resolve()
      server.once('listening', resolve)
    })
    const addr = server.address()
    baseUrl = `http://127.0.0.1:${addr.port}`

    const loginRes = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'admin@noire-atelier.vn',
        password: process.env.SEED_ADMIN_PASSWORD,
      }),
    })
    assert.equal(loginRes.status, 200)
    adminToken = loginRes.body.token
    assert.ok(adminToken)
  })

  after(async () => {
    await new Promise((resolve) => server.close(resolve))
    db.close()
    for (const suffix of ['', '-wal', '-shm']) {
      const f = `${tempDbPath}${suffix}`
      if (fs.existsSync(f)) {
        try { fs.unlinkSync(f) } catch { /* ignore */ }
      }
    }
  })

  it('A1: hydrates per-(color, size) variant stocks whose sum strictly matches product.stock', async () => {
    const res = await api('/api/products')
    assert.equal(res.status, 200)
    assert.ok(Array.isArray(res.body) && res.body.length >= 60)

    for (const prod of res.body.slice(0, 15)) {
      let variantSum = 0
      for (const color of prod.colors) {
        assert.ok(color.sizeStocks && typeof color.sizeStocks === 'object', `Missing sizeStocks on ${prod.sku}`)
        for (const sz of prod.sizes) {
          const v = color.sizeStocks[sz]
          assert.equal(typeof v, 'number')
          assert.ok(v >= 0)
          variantSum += v
        }
      }
      assert.equal(variantSum, prod.stock, `Variant sum mismatch on ${prod.sku}`)
    }
  })

  it('A1: rejects invalid size, invalid color, and overselling (including aggregated duplicate lines)', async () => {
    const prodRes = await api('/api/products/p-01')
    assert.equal(prodRes.status, 200)
    const prod = prodRes.body
    const color0 = prod.colors[0].name
    const size0 = prod.sizes[0]
    const size1 = prod.sizes[1]

    // Admin sets exact stock for (color0, size0)=3 and (color0, size1)=4
    const set0 = await api(`/api/admin/products/${prod.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color: color0, size: size0, stock: 3 }),
    })
    assert.equal(set0.status, 200)

    const set1 = await api(`/api/admin/products/${prod.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color: color0, size: size1, stock: 4 }),
    })
    assert.equal(set1.status, 200)
    const stockBefore = set1.body.stock

    const basePayload = {
      customerName: 'Nguyễn Văn Kiểm Thử',
      customerEmail: 'test.buyer@example.com',
      customerPhone: '0912345678',
      address: '128 Quang Trung, TP. Quảng Ngãi',
      city: 'Quảng Ngãi',
      paymentMethod: 'COD',
    }

    // 1. Invalid size
    const badSize = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        ...basePayload,
        items: [{ productId: prod.id, color: color0, size: 'XXXL', quantity: 1 }],
      }),
    })
    assert.equal(badSize.status, 400)
    assert.match(badSize.body.error, /Kích cỡ/i)

    // 2. Invalid color
    const badColor = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        ...basePayload,
        items: [{ productId: prod.id, color: 'Màu Không Tồn Tại', size: size0, quantity: 1 }],
      }),
    })
    assert.equal(badColor.status, 400)
    assert.match(badColor.body.error, /Màu sắc/i)

    // 3. Duplicate line aggregation overselling (2 + 2 = 4 > 3)
    const dupOver = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        ...basePayload,
        items: [
          { productId: prod.id, color: color0, size: size0, quantity: 2 },
          { productId: prod.id, color: color0, size: size0, quantity: 2 },
        ],
      }),
    })
    assert.equal(dupOver.status, 400)
    assert.match(dupOver.body.error, /chỉ còn 3/i)

    // 4. Valid order deducts ONLY (color0, size0) and preserves (color0, size1)
    const okOrder = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        ...basePayload,
        items: [{ productId: prod.id, color: color0, size: size0, quantity: 2 }],
      }),
    })
    assert.equal(okOrder.status, 201)

    const afterProd = (await api(`/api/products/${prod.id}`)).body
    assert.equal(afterProd.colors[0].sizeStocks[size0], 1)
    assert.equal(afterProd.colors[0].sizeStocks[size1], 4)
    assert.equal(afterProd.stock, stockBefore - 2)

    // 5. Ordering 2 more of (color0, size0) fails (only 1 left), while 2 of (color0, size1) succeeds
    const overNext = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        ...basePayload,
        items: [{ productId: prod.id, color: color0, size: size0, quantity: 2 }],
      }),
    })
    assert.equal(overNext.status, 400)

    const okOtherSize = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        ...basePayload,
        items: [{ productId: prod.id, color: color0, size: size1, quantity: 2 }],
      }),
    })
    assert.equal(okOtherSize.status, 201)
    const afterOther = (await api(`/api/products/${prod.id}`)).body
    assert.equal(afterOther.colors[0].sizeStocks[size1], 2)
  })

  it('A1 + F1: cancelling orders restores exact (color, size) stock, soldCount & discount used_count', async () => {
    const prod = (await api('/api/products/p-03')).body
    const color = prod.colors[0].name
    const size = prod.sizes[0]

    await api(`/api/admin/products/${prod.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color, size, stock: 5 }),
    })
    const beforeProd = (await api(`/api/products/${prod.id}`)).body
    const beforeUsed = getDiscountUsedCount('NOIRE10')

    // Place COD order with NOIRE10 (price of p-03 is 2,450,000 >= 2,000,000)
    const orderRes = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Lê Minh Khôi',
        customerEmail: 'khoi.cancel@example.com',
        customerPhone: '0935111222',
        address: '12 Hùng Vương, TP. Quảng Ngãi',
        city: 'Quảng Ngãi',
        paymentMethod: 'COD',
        promoCode: 'NOIRE10',
        items: [{ productId: prod.id, color, size, quantity: 2 }],
      }),
    })
    assert.equal(orderRes.status, 201)
    assert.equal(orderRes.body.discountAmount, Math.round((prod.price * 2) * 0.1))
    assert.equal(getDiscountUsedCount('NOIRE10'), beforeUsed + 1)

    const midProd = (await api(`/api/products/${prod.id}`)).body
    assert.equal(midProd.colors[0].sizeStocks[size], 3)
    assert.equal(midProd.stock, beforeProd.stock - 2)
    assert.equal(midProd.soldCount, beforeProd.soldCount + 2)

    // Customer cancels pending order with paymentToken
    const cancelRes = await api(`/api/orders/${orderRes.body.id}/cancel-pending`, {
      method: 'POST',
      headers: { 'X-Payment-Token': orderRes.body.paymentToken },
      body: JSON.stringify({}),
    })
    assert.equal(cancelRes.status, 200)
    assert.equal(cancelRes.body.status, 'Cancelled')
    assert.equal(cancelRes.body.paymentStatus, 'Cancelled')

    const restoredProd = (await api(`/api/products/${prod.id}`)).body
    assert.equal(restoredProd.colors[0].sizeStocks[size], 5)
    assert.equal(restoredProd.stock, beforeProd.stock)
    assert.equal(restoredProd.soldCount, beforeProd.soldCount)
    assert.equal(getDiscountUsedCount('NOIRE10'), beforeUsed)

    // Paid Card order cancelled by Admin sets paymentStatus='Refunded' and restores exact variant
    const cardRes = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Phạm Quốc Bảo',
        customerEmail: 'bao.card@example.com',
        customerPhone: '0988777666',
        address: '88 Phan Bội Châu',
        city: 'Quảng Ngãi',
        paymentMethod: 'Card',
        cardLast4: '4242',
        items: [{ productId: prod.id, color, size, quantity: 1 }],
      }),
    })
    assert.equal(cardRes.status, 201)
    assert.equal(cardRes.body.paymentStatus, 'Paid')

    const adminCancel = await api(`/api/admin/orders/${cardRes.body.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'Cancelled' }),
    })
    assert.equal(adminCancel.status, 200)
    assert.equal(adminCancel.body.paymentStatus, 'Refunded')

    const afterAdminCancel = (await api(`/api/products/${prod.id}`)).body
    assert.equal(afterAdminCancel.colors[0].sizeStocks[size], 5)
  })

  it('A2: auto-cancels unpaid QR orders after 15 minutes, restores exact variant stock & leaves Paid/COD intact', async () => {
    const prod = (await api('/api/products/p-05')).body
    const color = prod.colors[0].name
    const size = prod.sizes[0]

    await api(`/api/admin/products/${prod.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color, size, stock: 6 }),
    })
    const beforeProd = (await api(`/api/products/${prod.id}`)).body
    const beforeUsed = getDiscountUsedCount('NOIRE10')

    // 1. Unpaid BankTransfer QR order
    const qrOrderRes = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Trần Quang Huy',
        customerEmail: 'huy.qr@example.com',
        customerPhone: '0905123456',
        address: '20 Lê Lợi',
        city: 'Quảng Ngãi',
        paymentMethod: 'BankTransfer',
        promoCode: 'NOIRE10',
        items: [{ productId: prod.id, color, size, quantity: 2 }],
      }),
    })
    assert.equal(qrOrderRes.status, 201)
    assert.equal(qrOrderRes.body.paymentStatus, 'Unpaid')
    assert.ok(qrOrderRes.body.vietQr?.expiresAt)

    // 2. Paid BankTransfer QR order (should NOT auto-cancel)
    const paidQrRes = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Võ Thanh Tùng',
        customerEmail: 'tung.paid@example.com',
        customerPhone: '0905222333',
        address: '22 Lê Lợi',
        city: 'Quảng Ngãi',
        paymentMethod: 'BankTransfer',
        items: [{ productId: prod.id, color, size, quantity: 1 }],
      }),
    })
    assert.equal(paidQrRes.status, 201)
    const verified = await api(`/api/orders/${paidQrRes.body.id}/verify-payment`, {
      method: 'POST',
      headers: { 'X-Payment-Token': paidQrRes.body.paymentToken },
      body: JSON.stringify({}),
    })
    assert.equal(verified.status, 200)
    assert.equal(verified.body.paymentStatus, 'Paid')

    // 3. Pending COD order (should NOT auto-cancel)
    const codRes = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Đỗ Hoàng Phúc',
        customerEmail: 'phuc.cod@example.com',
        customerPhone: '0905333444',
        address: '24 Lê Lợi',
        city: 'Quảng Ngãi',
        paymentMethod: 'COD',
        items: [{ productId: prod.id, color, size, quantity: 1 }],
      }),
    })
    assert.equal(codRes.status, 201)

    // After 5 minutes: nothing should expire
    const earlySweep = expireOverdueQrOrders(Date.now() + 5 * 60 * 1000)
    assert.equal(earlySweep.length, 0)

    // After 16 minutes: ONLY the unpaid QR order expires and returns 2 units to (color, size)
    const overdueSweep = expireOverdueQrOrders(Date.now() + 16 * 60 * 1000)
    assert.equal(overdueSweep.length, 1)
    assert.equal(overdueSweep[0].id, qrOrderRes.body.id)
    assert.equal(overdueSweep[0].status, 'Cancelled')
    assert.equal(overdueSweep[0].paymentStatus, 'Cancelled')

    const afterSweepProd = (await api(`/api/products/${prod.id}`)).body
    // Started at 6: -2 (unpaid QR, restored) -1 (paid QR) -1 (COD) = 4
    assert.equal(afterSweepProd.colors[0].sizeStocks[size], 4)
    assert.equal(afterSweepProd.stock, beforeProd.stock - 2)
    assert.equal(getDiscountUsedCount('NOIRE10'), beforeUsed)

    // Verify-payment on expired & cancelled QR order must fail with 400
    const lateVerify = await api(`/api/orders/${qrOrderRes.body.id}/verify-payment`, {
      method: 'POST',
      headers: { 'X-Payment-Token': qrOrderRes.body.paymentToken },
      body: JSON.stringify({}),
    })
    assert.equal(lateVerify.status, 400)

    // Confirm Paid QR & COD orders were untouched
    const paidRow = db.prepare('SELECT status, payment_status FROM orders WHERE id = ?').get(paidQrRes.body.id)
    assert.equal(paidRow.status, 'Processing')
    assert.equal(paidRow.payment_status, 'Paid')
    const codRow = db.prepare('SELECT status FROM orders WHERE id = ?').get(codRes.body.id)
    assert.equal(codRow.status, 'Pending')
  })

  it('A4: accumulates users.total_spent ONLY when order status is Delivered', async () => {
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Khách Hàng Chi Tiêu',
        email: 'spent.check@example.com',
        phone: '0911222333',
        password: 'Password123',
      }),
    })
    assert.equal(reg.status, 201)
    const userToken = reg.body.token
    assert.equal(reg.body.user.totalSpent, 0)

    const prod = (await api('/api/products/p-02')).body
    const color = prod.colors[0].name
    const size = prod.sizes[0]
    await api(`/api/admin/products/${prod.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color, size, stock: 5 }),
    })

    // 1. Place order (Pending) -> totalSpent MUST stay 0
    const ordRes = await api('/api/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({
        customerName: 'Khách Hàng Chi Tiêu',
        customerEmail: 'spent.check@example.com',
        customerPhone: '0911222333',
        address: '100 Quang Trung',
        city: 'Quảng Ngãi',
        paymentMethod: 'COD',
        items: [{ productId: prod.id, color, size, quantity: 2 }],
      }),
    })
    assert.equal(ordRes.status, 201)
    const orderTotal = ordRes.body.total

    let me = (await api('/api/auth/me', { headers: { Authorization: `Bearer ${userToken}` } })).body.user
    assert.equal(me.totalSpent, 0, 'total_spent must NOT increment on Pending order creation')

    // 2. Processing & Shipping -> totalSpent STILL 0
    for (const st of ['Processing', 'Shipping']) {
      const upd = await api(`/api/admin/orders/${ordRes.body.id}/status`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: st }),
      })
      assert.equal(upd.status, 200)
      me = (await api('/api/auth/me', { headers: { Authorization: `Bearer ${userToken}` } })).body.user
      assert.equal(me.totalSpent, 0, `total_spent must stay 0 in ${st}`)
    }

    // 3. Delivered -> totalSpent equals orderTotal
    const delivered = await api(`/api/admin/orders/${ordRes.body.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'Delivered' }),
    })
    assert.equal(delivered.status, 200)
    me = (await api('/api/auth/me', { headers: { Authorization: `Bearer ${userToken}` } })).body.user
    assert.equal(me.totalSpent, orderTotal)

    // 4. Cancelled -> totalSpent drops back to 0
    const cancelled = await api(`/api/admin/orders/${ordRes.body.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'Cancelled' }),
    })
    assert.equal(cancelled.status, 200)
    me = (await api('/api/auth/me', { headers: { Authorization: `Bearer ${userToken}` } })).body.user
    assert.equal(me.totalSpent, 0)

    // 5. Restored directly to Delivered -> totalSpent equals orderTotal again
    const restored = await api(`/api/admin/orders/${ordRes.body.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'Delivered' }),
    })
    assert.equal(restored.status, 200)
    me = (await api('/api/auth/me', { headers: { Authorization: `Bearer ${userToken}` } })).body.user
    assert.equal(me.totalSpent, orderTotal)
  })

  it('F1: validates percentage, fixed, min-order & inactive discount codes accurately', async () => {
    const low = await api('/api/discounts/validate', {
      method: 'POST',
      body: JSON.stringify({ code: 'NOIRE10', subtotal: 1000000 }),
    })
    assert.equal(low.status, 200)
    assert.equal(low.body.amount, 0)
    assert.ok(low.body.error)

    const pct = await api('/api/discounts/validate', {
      method: 'POST',
      body: JSON.stringify({ code: 'noire10', subtotal: 3000000 }),
    })
    assert.equal(pct.status, 200)
    assert.equal(pct.body.amount, 300000)

    const fixed = await api('/api/discounts/validate', {
      method: 'POST',
      body: JSON.stringify({ code: 'ATELIER500', subtotal: 6000000 }),
    })
    assert.equal(fixed.status, 200)
    assert.equal(fixed.body.amount, 500000)

    const missing = await api('/api/discounts/validate', {
      method: 'POST',
      body: JSON.stringify({ code: 'KHONGTONTAI', subtotal: 10000000 }),
    })
    assert.equal(missing.status, 200)
    assert.ok(missing.body.error)

    // Create & deactivate a custom promo, then verify POST /api/orders rejects it
    const created = await api('/api/admin/discounts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ code: 'TESTPAUSE', type: 'fixed', value: 200000, minOrder: 1000000, description: 'Test' }),
    })
    assert.equal(created.status, 201)
    await api(`/api/admin/discounts/${created.body.id}/toggle`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
    })

    const paused = await api('/api/discounts/validate', {
      method: 'POST',
      body: JSON.stringify({ code: 'TESTPAUSE', subtotal: 5000000 }),
    })
    assert.ok(paused.body.error)
  })

  it('A3: dispatches password reset, order confirmation & status emails safely without leaking reset codes', async () => {
    const forgot = await api('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: 'nam.nguyen@gmail.com' }),
    })
    assert.equal(forgot.status, 200)
    assert.equal(forgot.body.demoResetCode, undefined)

    // Retrieve real reset token from DB only to verify it was NEVER leaked in HTTP response or email_logs.preview_text
    const resetRow = db.prepare('SELECT token FROM password_resets WHERE email = ?').get('nam.nguyen@gmail.com')
    assert.ok(resetRow?.token)
    assert.ok(!JSON.stringify(forgot.body).includes(resetRow.token), 'HTTP response must NEVER include reset code')

    // Small yield to allow fire-and-forget async sandbox email logger to persist
    await new Promise((r) => setTimeout(r, 30))

    // Unauthenticated call to /api/admin/emails must be rejected
    const unauth = await api('/api/admin/emails')
    assert.equal(unauth.status, 401)

    const logsRes = await api('/api/admin/emails', {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert.equal(logsRes.status, 200)
    assert.equal(logsRes.body.smtpConfigured, false)
    assert.ok(Array.isArray(logsRes.body.logs))

    const resetEmail = logsRes.body.logs.find(
      (l) => l.kind === 'password_reset' && l.toEmail === 'nam.nguyen@gmail.com',
    )
    assert.ok(resetEmail, 'Expected password_reset email to be logged')
    assert.equal(resetEmail.status, 'sandbox')
    assert.ok(!resetEmail.previewText.includes(resetRow.token), 'email_logs.previewText must redact password reset code')

    const confirmEmail = logsRes.body.logs.find((l) => l.kind === 'order_confirmation')
    assert.ok(confirmEmail, 'Expected order_confirmation email to be logged')

    const statusEmail = logsRes.body.logs.find((l) => l.kind === 'order_status')
    assert.ok(statusEmail, 'Expected order_status email to be logged')
  })

  it('A1: Admin product CRUD persists per-(color, size) sizeStocks and un-cancel enforces variant stock', async () => {
    // 1. Create product with explicit per-variant sizeStocks
    const createRes = await api('/api/admin/products', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: 'Áo Blazer Thử Nghiệm Variant',
        sku: 'NR-TEST-VAR-01',
        category: 'suits',
        price: 8900000,
        sizes: ['46', '48', '50'],
        colors: [
          { name: 'Đen Obsidian', hex: '#111111', image: '', sizeStocks: { '46': 1, '48': 2, '50': 0 } },
          { name: 'Xanh Navy', hex: '#1A2E5A', image: '', sizeStocks: { '46': 0, '48': 3, '50': 4 } },
        ],
        stock: 10,
      }),
    })
    assert.equal(createRes.status, 201)
    const created = createRes.body
    assert.equal(created.stock, 10)
    assert.equal(created.colors[0].sizeStocks['48'], 2)
    assert.equal(created.colors[0].sizeStocks['50'], 0)
    assert.equal(created.colors[1].sizeStocks['50'], 4)

    // 2. Place COD order for 2 units of (Đen Obsidian, 48) -> stock drops to 0
    const ordRes = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Trần Nhật Minh',
        customerEmail: 'minh.uncancel@example.com',
        customerPhone: '0914555666',
        address: '45 Quang Trung',
        city: 'Quảng Ngãi',
        paymentMethod: 'COD',
        items: [{ productId: created.id, color: 'Đen Obsidian', size: '48', quantity: 2 }],
      }),
    })
    assert.equal(ordRes.status, 201)

    // 3. Admin cancels order (restores 2), then manually sets stock of (Đen Obsidian, 48) to 1
    const cancelRes = await api(`/api/admin/orders/${ordRes.body.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'Cancelled' }),
    })
    assert.equal(cancelRes.status, 200)

    await api(`/api/admin/products/${created.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color: 'Đen Obsidian', size: '48', stock: 1 }),
    })

    // 4. Attempting to restore the cancelled order (needs 2, only 1 left) must fail cleanly with 400
    const restoreFail = await api(`/api/admin/orders/${ordRes.body.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'Processing' }),
    })
    assert.equal(restoreFail.status, 400)
    assert.match(restoreFail.body.error, /Không đủ tồn kho/i)

    // 5. Restock to 2, then restoring succeeds and deducts back to 0
    await api(`/api/admin/products/${created.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color: 'Đen Obsidian', size: '48', stock: 2 }),
    })
    const restoreOk = await api(`/api/admin/orders/${ordRes.body.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'Processing' }),
    })
    assert.equal(restoreOk.status, 200)
    const finalProd = (await api(`/api/products/${created.id}`)).body
    assert.equal(finalProd.colors[0].sizeStocks['48'], 0)

    // Cleanup created test product
    const delRes = await api(`/api/admin/products/${created.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert.equal(delRes.status, 200)
  })

  it('B1: allows product reviews with real photos ONLY for verified Delivered buyers', async () => {
    const prod = (await api('/api/products/p-04')).body
    const color = prod.colors[0].name
    const size = prod.sizes[0]

    await api(`/api/admin/products/${prod.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color, size, stock: 5 }),
    })

    // 1. Unauthenticated caller cannot submit review
    const unauth = await api(`/api/products/${prod.id}/reviews`, {
      method: 'POST',
      body: JSON.stringify({ rating: 5, comment: 'Rất đẹp và vừa vặn.' }),
    })
    assert.equal(unauth.status, 401)

    // 2. Register a customer who hasn't bought p-04 yet
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Khách Đánh Giá Thực',
        email: 'reviewer.b1@example.com',
        phone: '0918222333',
        password: 'Password123',
      }),
    })
    assert.equal(reg.status, 201)
    const buyerToken = reg.body.token

    const notBought = await api(`/api/products/${prod.id}/reviews`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${buyerToken}` },
      body: JSON.stringify({ rating: 5, comment: 'Chưa mua nhưng muốn đánh giá thử.' }),
    })
    assert.equal(notBought.status, 403)

    // 3. Place order (Pending) -> still cannot review until Delivered
    const ordRes = await api('/api/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${buyerToken}` },
      body: JSON.stringify({
        customerName: 'Khách Đánh Giá Thực',
        customerEmail: 'reviewer.b1@example.com',
        customerPhone: '0918222333',
        address: '80 Quang Trung',
        city: 'Quảng Ngãi',
        paymentMethod: 'COD',
        items: [{ productId: prod.id, color, size, quantity: 1 }],
      }),
    })
    assert.equal(ordRes.status, 201)

    const stillPending = await api(`/api/products/${prod.id}/reviews`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${buyerToken}` },
      body: JSON.stringify({ rating: 5, comment: 'Đơn đang chờ xác nhận.' }),
    })
    assert.equal(stillPending.status, 403)

    // 4. Mark Delivered -> buyer can now review, external photo URLs rejected, local /uploads/ photo accepted
    await api(`/api/admin/orders/${ordRes.body.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'Delivered' }),
    })

    const canCheck = await api(`/api/products/${prod.id}/reviews`, {
      headers: { Authorization: `Bearer ${buyerToken}` },
    })
    assert.equal(canCheck.body.canReview, true)

    const badPhoto = await api(`/api/products/${prod.id}/reviews`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${buyerToken}` },
      body: JSON.stringify({ rating: 5, comment: 'Vải mịn, phom đẹp.', photos: ['https://evil.example/a.jpg'] }),
    })
    assert.equal(badPhoto.status, 400)

    const createdRev = await api(`/api/products/${prod.id}/reviews`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${buyerToken}` },
      body: JSON.stringify({
        rating: 5,
        comment: 'Vải cotton Pima rất mát và đứng phom vai chuẩn.',
        photos: ['/uploads/noire-test-review.jpg'],
      }),
    })
    assert.equal(createdRev.status, 201)
    assert.equal(createdRev.body.summary.average, 5)
    assert.equal(createdRev.body.summary.count, 1)
    assert.deepEqual(createdRev.body.review.photos, ['/uploads/noire-test-review.jpg'])

    // 5. Updating review updates product ratingAvg cleanly without creating duplicate
    const updRev = await api(`/api/products/${prod.id}/reviews`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${buyerToken}` },
      body: JSON.stringify({ rating: 4, comment: 'Phom ổn, mặc rất dễ chịu.' }),
    })
    assert.equal(updRev.status, 200)
    assert.equal(updRev.body.summary.average, 4)
    assert.equal(updRev.body.summary.count, 1)

    const prodAfter = (await api(`/api/products/${prod.id}`)).body
    assert.equal(prodAfter.ratingAvg, 4)
    assert.equal(prodAfter.reviewCount, 1)
  })

  it('B6: subscribes to out-of-stock variant and dispatches restock email automatically once restocked', async () => {
    const prod = (await api('/api/products/p-06')).body
    const color = prod.colors[0].name
    const size = prod.sizes[0]

    // 1. Set variant stock > 0 first -> subscribing must be rejected with 400
    await api(`/api/admin/products/${prod.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color, size, stock: 2 }),
    })
    const inStockSub = await api(`/api/products/${prod.id}/restock-alert`, {
      method: 'POST',
      body: JSON.stringify({ color, size, email: 'waitlist.b6@example.com' }),
    })
    assert.equal(inStockSub.status, 400)

    // 2. Deplete variant to 0 -> subscribing succeeds (201), duplicate returns 200 idempotently
    await api(`/api/admin/products/${prod.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color, size, stock: 0 }),
    })
    const sub1 = await api(`/api/products/${prod.id}/restock-alert`, {
      method: 'POST',
      body: JSON.stringify({ color, size, email: 'waitlist.b6@example.com' }),
    })
    assert.equal(sub1.status, 201)
    assert.equal(sub1.body.alreadySubscribed, false)

    const sub2 = await api(`/api/products/${prod.id}/restock-alert`, {
      method: 'POST',
      body: JSON.stringify({ color, size, email: 'waitlist.b6@example.com' }),
    })
    assert.equal(sub2.status, 200)
    assert.equal(sub2.body.alreadySubscribed, true)

    // 3. Admin restocks variant -> restock_alert email is dispatched automatically once
    await api(`/api/admin/products/${prod.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color, size, delta: 3 }),
    })
    await new Promise((r) => setTimeout(r, 30))

    const logs1 = (await api('/api/admin/emails', { headers: { Authorization: `Bearer ${adminToken}` } })).body.logs
    const alerts1 = logs1.filter((l) => l.kind === 'restock_alert' && l.toEmail === 'waitlist.b6@example.com')
    assert.equal(alerts1.length, 1)

    // 4. Subsequent restock must NOT send a duplicate email
    await api(`/api/admin/products/${prod.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color, size, delta: 2 }),
    })
    await new Promise((r) => setTimeout(r, 30))

    const logs2 = (await api('/api/admin/emails', { headers: { Authorization: `Bearer ${adminToken}` } })).body.logs
    const alerts2 = logs2.filter((l) => l.kind === 'restock_alert' && l.toEmail === 'waitlist.b6@example.com')
    assert.equal(alerts2.length, 1)
  })

  it('C4: records chronological order timeline events and shipment tracking code', async () => {
    const prod = (await api('/api/products/p-07')).body
    const color = prod.colors[0].name
    const size = prod.sizes[0]

    await api(`/api/admin/products/${prod.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color, size, stock: 5 }),
    })

    const ordRes = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Nguyễn Minh Quân',
        customerEmail: 'quan.c4@example.com',
        customerPhone: '0909444555',
        address: '10 Phan Đình Phùng',
        city: 'Quảng Ngãi',
        paymentMethod: 'COD',
        items: [{ productId: prod.id, color, size, quantity: 1 }],
      }),
    })
    assert.equal(ordRes.status, 201)
    assert.ok(Array.isArray(ordRes.body.events) && ordRes.body.events.length === 1)

    // Admin adds carrier + tracking code
    const shipRes = await api(`/api/admin/orders/${ordRes.body.id}/shipping`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ shippingCarrier: 'Giao Hàng Nhanh (GHN)', trackingCode: 'GHN-QN-889911', note: 'Đã đóng gói hộp cứng' }),
    })
    assert.equal(shipRes.status, 200)
    assert.equal(shipRes.body.shippingCarrier, 'Giao Hàng Nhanh (GHN)')
    assert.equal(shipRes.body.trackingCode, 'GHN-QN-889911')
    assert.equal(shipRes.body.events.length, 2)

    // Transition to Shipping & Delivered
    await api(`/api/admin/orders/${ordRes.body.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'Shipping' }),
    })
    const delivRes = await api(`/api/admin/orders/${ordRes.body.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'Delivered' }),
    })
    assert.equal(delivRes.status, 200)
    assert.equal(delivRes.body.events.length, 4)

    // Guest lookup exposes trackingCode & full timeline events
    const lookupRes = await api('/api/orders/lookup', {
      method: 'POST',
      body: JSON.stringify({ code: ordRes.body.code, contact: '0909444555' }),
    })
    assert.equal(lookupRes.status, 200)
    assert.equal(lookupRes.body.trackingCode, 'GHN-QN-889911')
    assert.equal(lookupRes.body.events.length, 4)
  })

  it('C1: auto-confirms bank transfer orders via SePay & Casso webhooks with auth, amount check & idempotency', async () => {
    process.env.SEPAY_WEBHOOK_API_KEY = 'sepay-test-secret-key-999'
    process.env.CASSO_SECURE_TOKEN = 'casso-test-secure-token-888'

    const prod = (await api('/api/products/p-08')).body
    const color = prod.colors[0].name
    const size = prod.sizes[0]
    await api(`/api/admin/products/${prod.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color, size, stock: 6 }),
    })

    // Order 1 (SePay test)
    const o1 = (await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Khách SePay',
        customerEmail: 'sepay.c1@example.com',
        customerPhone: '0912000111',
        address: '12 Quang Trung',
        city: 'Quảng Ngãi',
        paymentMethod: 'BankTransfer',
        items: [{ productId: prod.id, color, size, quantity: 1 }],
      }),
    })).body
    assert.equal(o1.paymentStatus, 'Unpaid')

    // 1. Wrong API key -> 401
    const badAuth = await api('/api/webhooks/sepay', {
      method: 'POST',
      headers: { Authorization: 'Apikey wrong-key' },
      body: JSON.stringify({ id: 'SP-0', transferType: 'in', transferAmount: o1.total, content: `NOIRE ${o1.code}` }),
    })
    assert.equal(badAuth.status, 401)

    // 2. Underpaid transfer -> does NOT mark Paid
    const underpaid = await api('/api/webhooks/sepay', {
      method: 'POST',
      headers: { Authorization: `Apikey ${process.env.SEPAY_WEBHOOK_API_KEY}` },
      body: JSON.stringify({ id: 'SP-UNDER', transferType: 'in', transferAmount: o1.total - 50000, content: `NOIRE ${o1.code}` }),
    })
    assert.equal(underpaid.status, 200)
    assert.equal(underpaid.body.outcome, 'underpaid')
    const stillUnpaid = db.prepare('SELECT payment_status FROM orders WHERE id = ?').get(o1.id)
    assert.equal(stillUnpaid.payment_status, 'Unpaid')

    // 3. Valid SePay transfer with dashes stripped from memo -> marks Paid & Processing
    const strippedCode = o1.code.replace(/-/g, '')
    const okSePay = await api('/api/webhooks/sepay', {
      method: 'POST',
      headers: { Authorization: `Apikey ${process.env.SEPAY_WEBHOOK_API_KEY}` },
      body: JSON.stringify({ id: 'SP-1001', transferType: 'in', transferAmount: o1.total, content: `CK NOIRE ${strippedCode}` }),
    })
    assert.equal(okSePay.status, 200)
    assert.equal(okSePay.body.matched, true)
    assert.equal(okSePay.body.transactionId, 'SEPAY-SP-1001')

    const paidO1 = db.prepare('SELECT status, payment_status, transaction_id FROM orders WHERE id = ?').get(o1.id)
    assert.equal(paidO1.payment_status, 'Paid')
    assert.equal(paidO1.status, 'Processing')

    // 4. Duplicate SePay replay -> idempotent
    const dupSePay = await api('/api/webhooks/sepay', {
      method: 'POST',
      headers: { Authorization: `Apikey ${process.env.SEPAY_WEBHOOK_API_KEY}` },
      body: JSON.stringify({ id: 'SP-1001', transferType: 'in', transferAmount: o1.total, content: `CK NOIRE ${strippedCode}` }),
    })
    assert.equal(dupSePay.status, 200)
    assert.equal(dupSePay.body.duplicate, true)

    // 5. Order 2 (Casso batch webhook test)
    const o2 = (await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Khách Casso',
        customerEmail: 'casso.c1@example.com',
        customerPhone: '0912000222',
        address: '14 Quang Trung',
        city: 'Quảng Ngãi',
        paymentMethod: 'BankTransfer',
        items: [{ productId: prod.id, color, size, quantity: 1 }],
      }),
    })).body

    const okCasso = await api('/api/webhooks/casso', {
      method: 'POST',
      headers: { 'secure-token': process.env.CASSO_SECURE_TOKEN },
      body: JSON.stringify({
        error: 0,
        data: [{ id: 5521, tid: 'CAS-7788', amount: o2.total, description: `NOIRE ${o2.code}` }],
      }),
    })
    assert.equal(okCasso.status, 200)
    assert.equal(okCasso.body.results[0].matched, true)
    const paidO2 = db.prepare('SELECT status, payment_status, transaction_id FROM orders WHERE id = ?').get(o2.id)
    assert.equal(paidO2.payment_status, 'Paid')
    assert.equal(paidO2.status, 'Processing')
    assert.equal(paidO2.transaction_id, 'CASSO-CAS-7788')
  })

  it('C3: calculates dynamic shipping fees by province/district from Quang Ngai & applies free-ship threshold', async () => {
    process.env.NOIRE_SHIPPING_MODE = 'offline'

    const qLocal = (await api('/api/shipping/quote', {
      method: 'POST',
      body: JSON.stringify({ city: 'Quảng Ngãi', district: 'TP. Quảng Ngãi', subtotal: 1450000, itemCount: 1 }),
    })).body
    assert.equal(qLocal.fee, 18000)

    const qCentral = (await api('/api/shipping/quote', {
      method: 'POST',
      body: JSON.stringify({ city: 'Đà Nẵng', district: 'Hải Châu', subtotal: 1450000, itemCount: 1 }),
    })).body
    assert.equal(qCentral.fee, 32000)

    const qHcm = (await api('/api/shipping/quote', {
      method: 'POST',
      body: JSON.stringify({ city: 'TP. Hồ Chí Minh', district: 'Quận 1', subtotal: 1450000, itemCount: 1 }),
    })).body
    assert.equal(qHcm.fee, 38000)

    const qRemote = (await api('/api/shipping/quote', {
      method: 'POST',
      body: JSON.stringify({ city: 'Hà Giang', district: 'TP. Hà Giang', subtotal: 1450000, itemCount: 1 }),
    })).body
    assert.equal(qRemote.fee, 48000)

    const qFree = (await api('/api/shipping/quote', {
      method: 'POST',
      body: JSON.stringify({ city: 'Hà Giang', district: 'TP. Hà Giang', subtotal: 2500000, itemCount: 1 }),
    })).body
    assert.equal(qFree.fee, 0)
    assert.equal(qFree.freeShipApplied, true)

    // Verify POST /api/orders applies exact dynamic province fee (p-01 price is 1,450,000 < 2,000,000)
    const prod = (await api('/api/products/p-01')).body
    const color = prod.colors[0].name
    const size = prod.sizes[0]
    await api(`/api/admin/products/${prod.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color, size, stock: 5 }),
    })

    const ordQn = (await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Khách Quảng Ngãi',
        customerEmail: 'qn.ship@example.com',
        customerPhone: '0915111222',
        address: '128 Quang Trung',
        district: 'TP. Quảng Ngãi',
        city: 'Quảng Ngãi',
        paymentMethod: 'COD',
        items: [{ productId: prod.id, color, size, quantity: 1 }],
      }),
    })).body
    assert.equal(ordQn.shippingFee, 18000)
    assert.equal(ordQn.total, prod.price + 18000)

    const ordHcm = (await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Khách Sài Gòn',
        customerEmail: 'hcm.ship@example.com',
        customerPhone: '0915333444',
        address: '214 Pasteur, Quận 3',
        district: 'Quận 3',
        city: 'TP. Hồ Chí Minh',
        paymentMethod: 'COD',
        items: [{ productId: prod.id, color, size, quantity: 1 }],
      }),
    })).body
    assert.equal(ordHcm.shippingFee, 38000)
    assert.equal(ordHcm.total, prod.price + 38000)
  })

  it('C2: verifies VNPay HMAC-SHA512 IPN, MoMo HMAC-SHA256 IPN & sandbox gateway cancel/success', async () => {
    const payMod = await import('../server/payments.js')
    const prod = (await api('/api/products/p-09')).body
    const color = prod.colors[0].name
    const size = prod.sizes[0]
    await api(`/api/admin/products/${prod.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color, size, stock: 6 }),
    })

    // 1. VNPay real HMAC-SHA512 IPN verification
    process.env.VNPAY_TMN_CODE = 'NOIRETEST'
    process.env.VNPAY_HASH_SECRET = 'VNPAY_SUPER_SECRET_KEY_123456'

    const vnpOrder = (await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Khách VNPay',
        customerEmail: 'vnpay.c2@example.com',
        customerPhone: '0916111222',
        address: '10 Quang Trung',
        city: 'Quảng Ngãi',
        paymentMethod: 'VNPay',
        items: [{ productId: prod.id, color, size, quantity: 1 }],
      }),
    })).body
    assert.equal(vnpOrder.paymentGateway.mode, 'live')
    assert.ok(vnpOrder.paymentGateway.payUrl.includes('vnp_SecureHash='))

    // Forged VNPay IPN -> RspCode '97'
    const badVnp = await api(`/api/payments/vnpay-ipn?vnp_TxnRef=${encodeURIComponent(vnpOrder.code)}&vnp_Amount=${vnpOrder.total * 100}&vnp_ResponseCode=00&vnp_SecureHash=forged`)
    assert.equal(badVnp.body.RspCode, '97')

    // Valid signed VNPay IPN -> RspCode '00' & marks order Paid
    const vnpParams = {
      vnp_TmnCode: process.env.VNPAY_TMN_CODE,
      vnp_TxnRef: vnpOrder.code,
      vnp_Amount: String(vnpOrder.total * 100),
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
      vnp_TransactionNo: '14998877',
    }
    const vnpSig = payMod.signVnPayParams(vnpParams, process.env.VNPAY_HASH_SECRET)
    const vnpQs = `${payMod.buildVnPayQueryString(vnpParams)}&vnp_SecureHash=${vnpSig}`
    const okVnp = await api(`/api/payments/vnpay-ipn?${vnpQs}`)
    assert.equal(okVnp.body.RspCode, '00')
    const paidVnpRow = db.prepare('SELECT status, payment_status, transaction_id FROM orders WHERE id = ?').get(vnpOrder.id)
    assert.equal(paidVnpRow.payment_status, 'Paid')
    assert.equal(paidVnpRow.status, 'Processing')
    assert.equal(paidVnpRow.transaction_id, 'VNPAY-14998877')

    // Replay returns '02' (already confirmed)
    const dupVnp = await api(`/api/payments/vnpay-ipn?${vnpQs}`)
    assert.equal(dupVnp.body.RspCode, '02')

    // 2. MoMo HMAC-SHA256 IPN verification
    process.env.MOMO_PARTNER_CODE = ''
    process.env.MOMO_ACCESS_KEY = ''
    process.env.MOMO_SECRET_KEY = ''
    const momoOrder = (await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Khách MoMo',
        customerEmail: 'momo.c2@example.com',
        customerPhone: '0916333444',
        address: '12 Quang Trung',
        city: 'Quảng Ngãi',
        paymentMethod: 'MoMo',
        items: [{ productId: prod.id, color, size, quantity: 1 }],
      }),
    })).body
    assert.equal(momoOrder.paymentGateway.mode, 'sandbox')

    process.env.MOMO_PARTNER_CODE = 'MOMOTEST'
    process.env.MOMO_ACCESS_KEY = 'MOMO_ACCESS_123'
    process.env.MOMO_SECRET_KEY = 'MOMO_SECRET_456'

    const momoPayload = {
      partnerCode: 'MOMOTEST',
      orderId: momoOrder.code,
      requestId: `${momoOrder.code}-req`,
      amount: momoOrder.total,
      orderInfo: `Thanh toan ${momoOrder.code}`,
      orderType: 'momo_wallet',
      transId: 99887766,
      resultCode: 0,
      message: 'Success',
      payType: 'qr',
      responseTime: Date.now(),
      extraData: '',
    }
    const rawMomo = [
      `accessKey=${process.env.MOMO_ACCESS_KEY}`,
      `amount=${momoPayload.amount}`,
      `extraData=${momoPayload.extraData}`,
      `message=${momoPayload.message}`,
      `orderId=${momoPayload.orderId}`,
      `orderInfo=${momoPayload.orderInfo}`,
      `orderType=${momoPayload.orderType}`,
      `partnerCode=${momoPayload.partnerCode}`,
      `payType=${momoPayload.payType}`,
      `requestId=${momoPayload.requestId}`,
      `responseTime=${momoPayload.responseTime}`,
      `resultCode=${momoPayload.resultCode}`,
      `transId=${momoPayload.transId}`,
    ].join('&')
    const badMomo = await api('/api/payments/momo-ipn', {
      method: 'POST',
      body: JSON.stringify({ ...momoPayload, signature: 'bad-sig' }),
    })
    assert.equal(badMomo.status, 400)

    const okMomo = await api('/api/payments/momo-ipn', {
      method: 'POST',
      body: JSON.stringify({ ...momoPayload, signature: payMod.signMoMoRaw(rawMomo, process.env.MOMO_SECRET_KEY) }),
    })
    assert.equal(okMomo.status, 200)
    assert.equal(okMomo.body.paid, true)
    assert.equal(db.prepare('SELECT payment_status FROM orders WHERE id = ?').get(momoOrder.id).payment_status, 'Paid')

    // 3. Sandbox cancel flow restores variant stock cleanly
    process.env.VNPAY_TMN_CODE = ''
    process.env.VNPAY_HASH_SECRET = ''
    process.env.MOMO_PARTNER_CODE = ''
    process.env.MOMO_ACCESS_KEY = ''
    process.env.MOMO_SECRET_KEY = ''

    const stockBeforeCancel = (await api(`/api/products/${prod.id}`)).body.colors[0].sizeStocks[size]
    const sbOrder = (await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Khách Sandbox',
        customerEmail: 'sb.c2@example.com',
        customerPhone: '0916555666',
        address: '15 Quang Trung',
        city: 'Quảng Ngãi',
        paymentMethod: 'VNPay',
        items: [{ productId: prod.id, color, size, quantity: 2 }],
      }),
    })).body
    const cancelSb = await api('/api/payments/sandbox-complete', {
      method: 'POST',
      headers: { 'X-Payment-Token': sbOrder.paymentToken },
      body: JSON.stringify({ orderId: sbOrder.id, result: 'cancel' }),
    })
    assert.equal(cancelSb.status, 200)
    assert.equal(cancelSb.body.status, 'Cancelled')
    assert.equal((await api(`/api/products/${prod.id}`)).body.colors[0].sizeStocks[size], stockBeforeCancel)
  })

  it('C5: handles customer return/exchange requests with real photos & Admin approval email', async () => {
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Khách Đổi Trả',
        email: 'return.c5@example.com',
        phone: '0917222333',
        password: 'Password123',
      }),
    })
    assert.equal(reg.status, 201)
    const userToken = reg.body.token

    const prod = (await api('/api/products/p-10')).body
    const color = prod.colors[0].name
    const size = prod.sizes[0]
    await api(`/api/admin/products/${prod.id}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ color, size, stock: 5 }),
    })

    const ord = (await api('/api/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({
        customerName: 'Khách Đổi Trả',
        customerEmail: 'return.c5@example.com',
        customerPhone: '0917222333',
        address: '128 Quang Trung',
        city: 'Quảng Ngãi',
        paymentMethod: 'COD',
        items: [{ productId: prod.id, color, size, quantity: 1 }],
      }),
    })).body

    // 1. Pending order cannot open return request -> 400
    const tooEarly = await api(`/api/orders/${ord.id}/return-request`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ type: 'exchange', reason: 'Cần đổi sang size rộng hơn.' }),
    })
    assert.equal(tooEarly.status, 400)

    // 2. Mark Delivered -> customer opens exchange request with real photo -> 201
    await api(`/api/admin/orders/${ord.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'Delivered' }),
    })

    const createdRet = await api(`/api/orders/${ord.id}/return-request`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({
        type: 'exchange',
        reason: 'Vai áo hơi chật so với số đo, muốn đổi lên cỡ tiếp theo.',
        photos: ['/uploads/noire-return-photo.jpg'],
      }),
    })
    assert.equal(createdRet.status, 201)
    assert.equal(createdRet.body.status, 'Pending')

    // 3. Duplicate active request on same order -> 409
    const dupRet = await api(`/api/orders/${ord.id}/return-request`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ type: 'refund', reason: 'Gửi trùng yêu cầu đổi trả.' }),
    })
    assert.equal(dupRet.status, 409)

    // 4. Admin lists & approves return request -> sends return_status email
    const listRet = await api('/api/admin/returns', { headers: { Authorization: `Bearer ${adminToken}` } })
    assert.equal(listRet.status, 200)
    assert.ok(listRet.body.some((r) => r.id === createdRet.body.id))

    const approved = await api(`/api/admin/returns/${createdRet.body.id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'Approved', adminNote: 'Atelier chấp thuận đổi cỡ miễn phí trong 30 ngày.' }),
    })
    assert.equal(approved.status, 200)
    assert.equal(approved.body.status, 'Approved')

    await new Promise((r) => setTimeout(r, 30))
    const emails = (await api('/api/admin/emails', { headers: { Authorization: `Bearer ${adminToken}` } })).body.logs
    assert.ok(emails.some((e) => e.kind === 'return_status' && e.toEmail === 'return.c5@example.com'))
  })
})
