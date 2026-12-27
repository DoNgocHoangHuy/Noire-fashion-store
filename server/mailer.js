import crypto from 'node:crypto'
import nodemailer from 'nodemailer'
import { db } from './db.js'

const STATUS_LABELS_VI = {
  Pending: 'Chờ xác nhận',
  Processing: 'Đang chuẩn bị tại Atelier',
  Shipping: 'Đang giao hàng',
  Delivered: 'Giao hàng thành công',
  Cancelled: 'Đã huỷ',
}

const PAYMENT_STATUS_VI = {
  Unpaid: 'Chưa thanh toán',
  Paid: 'Đã thanh toán',
  COD: 'Thanh toán khi nhận hàng (COD)',
  Refunded: 'Đã hoàn tiền',
  Cancelled: 'Đã huỷ thanh toán',
}

const PAYMENT_METHOD_VI = {
  BankTransfer: 'Chuyển khoản QR',
  Card: 'Thẻ thanh toán',
  COD: 'Tiền mặt khi nhận hàng (COD)',
}

function formatVnd(amount) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(amount) || 0))}₫`
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function isSmtpConfigured() {
  if (process.env.NOIRE_MAIL_MODE === 'sandbox') return false
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
    process.env.SMTP_USER?.trim() &&
    process.env.SMTP_PASS?.trim(),
  )
}

let cachedTransportKey = ''
let cachedTransporter = null

function getTransporter() {
  const host = process.env.SMTP_HOST?.trim() || ''
  const port = Number(process.env.SMTP_PORT || 587)
  const secure = process.env.SMTP_SECURE === 'true' || port === 465
  const user = process.env.SMTP_USER?.trim() || ''
  const pass = process.env.SMTP_PASS?.trim() || ''
  const key = `${host}|${port}|${secure}|${user}|${pass.length}`

  if (!cachedTransporter || cachedTransportKey !== key) {
    cachedTransportKey = key
    cachedTransporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    })
  }
  return cachedTransporter
}

function wrapBrandedHtml({ eyebrow, title, bodyHtml }) {
  return `<!doctype html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#f4f2ee;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#141414;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e6e2da;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#0e0e0e;padding:26px 28px;text-align:center;">
        <div style="font-size:22px;letter-spacing:0.28em;font-weight:700;color:#ffffff;">NOIRÉ</div>
        <div style="font-size:10px;letter-spacing:0.26em;color:#b49a70;margin-top:6px;text-transform:uppercase;">MEN'S ATELIER · QUẢNG NGÃI</div>
      </td>
    </tr>
    <tr>
      <td style="padding:30px 28px 26px;">
        <div style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#8a7248;font-weight:600;margin-bottom:8px;">${escapeHtml(eyebrow)}</div>
        <h1 style="margin:0 0 18px;font-size:22px;line-height:1.3;font-weight:600;color:#111111;">${escapeHtml(title)}</h1>
        ${bodyHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:18px 28px 24px;background:#f8f6f2;border-top:1px solid #ece8e0;font-size:12px;line-height:1.6;color:#6c6a65;">
        <strong>NOIRÉ Men's Atelier</strong> · 128 Quang Trung, P. Lê Hồng Phong, TP. Quảng Ngãi<br>
        Hotline tư vấn: 0255 382 8686 · Email tự động từ hệ thống NOIRÉ.
      </td>
    </tr>
  </table>
</body>
</html>`
}

function recordEmailLog({ id, to, subject, kind, previewText, status, provider, errorMessage = null }) {
  db.prepare(`
    INSERT INTO email_logs (id, to_email, subject, kind, preview_text, status, provider, error_message, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    String(to || '').trim().toLowerCase(),
    String(subject || '').slice(0, 240),
    String(kind || 'general').slice(0, 60),
    String(previewText || '').slice(0, 500),
    status,
    provider,
    errorMessage ? String(errorMessage).slice(0, 400) : null,
    new Date().toISOString(),
  )
}

export async function dispatchEmail({ to, subject, kind, text, html, previewText }) {
  const id = `eml-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`
  const recipient = String(to || '').trim().toLowerCase()
  if (!recipient) {
    return { ok: false, id, status: 'skipped', provider: 'none', error: 'Thiếu địa chỉ email người nhận.' }
  }

  const from = process.env.SMTP_FROM?.trim() || `NOIRÉ Men's Atelier <${process.env.SMTP_USER?.trim() || 'no-reply@noire-atelier.vn'}>`

  if (!isSmtpConfigured()) {
    recordEmailLog({
      id,
      to: recipient,
      subject,
      kind,
      previewText: previewText || text,
      status: 'sandbox',
      provider: 'sandbox',
    })
    if (process.env.NOIRE_SILENT_LOGS !== '1' && process.env.NODE_ENV !== 'production') {
      console.info(`[NOIRÉ Mailer · Sandbox] kind=${kind} to=${recipient} subject="${subject}"`)
    }
    return { ok: true, id, status: 'sandbox', provider: 'sandbox' }
  }

  try {
    const transporter = getTransporter()
    await transporter.sendMail({ from, to: recipient, subject, text, html })
    recordEmailLog({
      id,
      to: recipient,
      subject,
      kind,
      previewText: previewText || text,
      status: 'sent',
      provider: 'smtp',
    })
    return { ok: true, id, status: 'sent', provider: 'smtp' }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err)
    recordEmailLog({
      id,
      to: recipient,
      subject,
      kind,
      previewText: previewText || text,
      status: 'failed',
      provider: 'smtp',
      errorMessage: errMsg,
    })
    if (process.env.NOIRE_SILENT_LOGS !== '1') {
      console.error(`[NOIRÉ Mailer · Error] kind=${kind} to=${recipient}: ${errMsg}`)
    }
    return { ok: false, id, status: 'failed', provider: 'smtp', error: errMsg }
  }
}

export function sendPasswordResetEmail({ to, fullName, code, expiresAt }) {
  const name = fullName?.trim() || 'Quý khách'
  const subject = '[NOIRÉ] Mã khôi phục mật khẩu tài khoản'
  const text = [
    `Xin chào ${name},`,
    '',
    `Mã khôi phục mật khẩu tài khoản NOIRÉ của bạn là: ${code}`,
    `Mã có hiệu lực trong 15 phút (đến ${expiresAt}) và chỉ được nhập sai tối đa 5 lần.`,
    '',
    'Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.',
  ].join('\n')

  const html = wrapBrandedHtml({
    eyebrow: 'Bảo mật tài khoản',
    title: 'Mã khôi phục mật khẩu',
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#333;">Xin chào <strong>${escapeHtml(name)}</strong>,</p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#333;">Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản NOIRÉ của bạn. Vui lòng nhập mã xác nhận bên dưới:</p>
      <div style="margin:0 0 18px;padding:18px;background:#f6f3ec;border:1px solid #d9cfb9;border-radius:10px;text-align:center;">
        <div style="font-size:28px;font-weight:700;letter-spacing:0.28em;color:#111111;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(code)}</div>
        <div style="font-size:12px;color:#6c6a65;margin-top:8px;">Hiệu lực trong 15 phút · Tối đa 5 lần nhập sai</div>
      </div>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#666;">Nếu bạn không thực hiện yêu cầu này, tài khoản vẫn hoàn toàn an toàn — bạn chỉ cần bỏ qua email này.</p>
    `,
  })

  // Security: NEVER write raw password reset code into email_logs.preview_text
  return dispatchEmail({
    to,
    subject,
    kind: 'password_reset',
    text,
    html,
    previewText: `Gửi mã khôi phục mật khẩu tới ${to} (mã bảo mật được ẩn khỏi nhật ký).`,
  })
}

export function sendOrderConfirmationEmail(order) {
  const subject = `[NOIRÉ] Xác nhận đơn hàng ${order.code}`
  const methodVi = PAYMENT_METHOD_VI[order.paymentMethod] || order.paymentMethod
  const payVi = PAYMENT_STATUS_VI[order.paymentStatus] || order.paymentStatus

  const itemsText = (order.items || [])
    .map((it) => `- ${it.name} (${it.color} · Cỡ ${it.size}) x${it.quantity}: ${formatVnd(it.price * it.quantity)}`)
    .join('\n')

  const qrReminderText = order.paymentMethod === 'BankTransfer' && order.paymentStatus === 'Unpaid'
    ? '\nLưu ý: Đơn thanh toán QR có hiệu lực giữ kho trong 15 phút. Sau 15 phút chưa thanh toán, hệ thống sẽ tự động huỷ và hoàn lại tồn kho.\n'
    : ''

  const text = [
    `Xin chào ${order.customerName},`,
    '',
    `Cảm ơn quý khách đã đặt hàng tại NOIRÉ Men's Atelier.`,
    `Mã đơn hàng: ${order.code}`,
    `Phương thức: ${methodVi} (${payVi})`,
    `Địa chỉ giao nhận: ${order.address}, ${order.city}`,
    qrReminderText,
    'Danh sách sản phẩm:',
    itemsText,
    '',
    `Tạm tính: ${formatVnd(order.subtotal)}`,
    order.discountAmount > 0 ? `Ưu đãi${order.promoCode ? ` (${order.promoCode})` : ''}: -${formatVnd(order.discountAmount)}` : null,
    `Phí vận chuyển: ${order.shippingFee === 0 ? 'Miễn phí' : formatVnd(order.shippingFee)}`,
    `Tổng thanh toán: ${formatVnd(order.total)}`,
  ].filter(Boolean).join('\n')

  const itemsRowsHtml = (order.items || [])
    .map(
      (it) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #eee;font-size:13.5px;color:#141414;">
          <strong>${escapeHtml(it.name)}</strong><br>
          <span style="font-size:12px;color:#6c6a65;">Màu: ${escapeHtml(it.color)} · Cỡ: ${escapeHtml(it.size)} · SL: ${Number(it.quantity)}</span>
        </td>
        <td style="padding:10px 0;border-bottom:1px solid #eee;font-size:13.5px;text-align:right;white-space:nowrap;font-weight:600;color:#141414;">
          ${formatVnd(it.price * it.quantity)}
        </td>
      </tr>`,
    )
    .join('')

  const qrBannerHtml = order.paymentMethod === 'BankTransfer' && order.paymentStatus === 'Unpaid'
    ? `<div style="margin:0 0 18px;padding:12px 14px;border-radius:8px;background:#faf5eb;border:1px solid #e2d4b7;font-size:13px;line-height:1.55;color:#5c4724;">
        <strong>Lưu ý thanh toán QR:</strong> Phiên giữ kho có hiệu lực <strong>15 phút</strong>. Nếu quá hạn chưa hoàn tất thanh toán, đơn hàng sẽ tự động huỷ để hoàn lại sản phẩm vào kho.
      </div>`
    : ''

  const html = wrapBrandedHtml({
    eyebrow: `Xác nhận đơn hàng · ${order.code}`,
    title: 'Cảm ơn quý khách đã chọn NOIRÉ',
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#333;">Xin chào <strong>${escapeHtml(order.customerName)}</strong>, đơn hàng <strong>${escapeHtml(order.code)}</strong> của bạn đã được hệ thống ghi nhận.</p>
      ${qrBannerHtml}
      <div style="padding:14px 16px;background:#f8f6f2;border-radius:10px;font-size:13px;line-height:1.65;margin-bottom:18px;">
        <div><strong>Thanh toán:</strong> ${escapeHtml(methodVi)} · ${escapeHtml(payVi)}</div>
        <div><strong>Giao đến:</strong> ${escapeHtml(order.address)}, ${escapeHtml(order.city)}</div>
        ${order.deliverySlot ? `<div><strong>Khung giờ dự kiến:</strong> ${escapeHtml(order.deliverySlot)}</div>` : ''}
      </div>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:16px;">
        ${itemsRowsHtml}
      </table>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:13.5px;color:#333;">
        <tr><td style="padding:4px 0;">Tạm tính</td><td style="text-align:right;">${formatVnd(order.subtotal)}</td></tr>
        ${order.discountAmount > 0 ? `<tr><td style="padding:4px 0;color:#8a7248;">Ưu đãi ${order.promoCode ? `(${escapeHtml(order.promoCode)})` : ''}</td><td style="text-align:right;color:#8a7248;">-${formatVnd(order.discountAmount)}</td></tr>` : ''}
        <tr><td style="padding:4px 0;">Phí vận chuyển</td><td style="text-align:right;">${order.shippingFee === 0 ? 'Miễn phí' : formatVnd(order.shippingFee)}</td></tr>
        <tr><td style="padding:10px 0 0;border-top:1px solid #ddd;font-size:16px;font-weight:700;color:#111;">Tổng thanh toán</td><td style="padding:10px 0 0;border-top:1px solid #ddd;text-align:right;font-size:16px;font-weight:700;color:#111;">${formatVnd(order.total)}</td></tr>
      </table>
    `,
  })

  return dispatchEmail({
    to: order.customerEmail,
    subject,
    kind: 'order_confirmation',
    text,
    html,
    previewText: `Xác nhận đơn ${order.code} (${(order.items || []).length} dòng SP · ${formatVnd(order.total)} · ${payVi})`,
  })
}

export function sendOrderStatusEmail(order, reasonNote = '') {
  const statusVi = STATUS_LABELS_VI[order.status] || order.status
  const payVi = PAYMENT_STATUS_VI[order.paymentStatus] || order.paymentStatus
  const subject = `[NOIRÉ] Đơn hàng ${order.code}: ${statusVi}`

  const text = [
    `Xin chào ${order.customerName},`,
    '',
    `Đơn hàng ${order.code} của bạn vừa được cập nhật trạng thái:`,
    `- Trạng thái đơn: ${statusVi}`,
    `- Thanh toán: ${payVi}`,
    reasonNote ? `- Ghi chú: ${reasonNote}` : null,
    `- Tổng giá trị đơn: ${formatVnd(order.total)}`,
    '',
    'Trân trọng,',
    "NOIRÉ Men's Atelier",
  ].filter(Boolean).join('\n')

  const html = wrapBrandedHtml({
    eyebrow: `Cập nhật vận chuyển · ${order.code}`,
    title: statusVi,
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#333;">Xin chào <strong>${escapeHtml(order.customerName)}</strong>,</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#333;">Đơn hàng <strong>${escapeHtml(order.code)}</strong> của bạn vừa được chuyển sang trạng thái <strong>${escapeHtml(statusVi)}</strong>.</p>
      ${reasonNote ? `<div style="margin:0 0 16px;padding:12px 14px;border-radius:8px;background:#f8f6f2;border-left:3px solid #b49a70;font-size:13px;line-height:1.6;color:#333;">${escapeHtml(reasonNote)}</div>` : ''}
      <div style="padding:14px 16px;background:#f8f6f2;border-radius:10px;font-size:13px;line-height:1.7;">
        <div><strong>Mã đơn hàng:</strong> ${escapeHtml(order.code)}</div>
        <div><strong>Trạng thái hiện tại:</strong> ${escapeHtml(statusVi)}</div>
        <div><strong>Thanh toán:</strong> ${escapeHtml(payVi)}</div>
        <div><strong>Tổng giá trị:</strong> ${formatVnd(order.total)}</div>
      </div>
    `,
  })

  return dispatchEmail({
    to: order.customerEmail,
    subject,
    kind: 'order_status',
    text,
    html,
    previewText: `Đơn ${order.code} → ${statusVi} (${payVi})${reasonNote ? ` · ${reasonNote}` : ''}`,
  })
}

export function sendRestockAlertEmail({ to, productName, productSlug, colorName, size, price }) {
  const siteUrl = (process.env.SITE_URL || 'http://localhost:5174').replace(/\/$/, '')
  const productUrl = `${siteUrl}/product/${encodeURIComponent(productSlug)}`
  const subject = `[NOIRÉ] Đã có hàng lại: ${productName} (${colorName} · Cỡ ${size})`

  const text = [
    'Xin chào quý khách,',
    '',
    `Thiết kế bạn quan tâm tại NOIRÉ Men's Atelier vừa có hàng trở lại:`,
    `- Sản phẩm: ${productName}`,
    `- Phiên bản: ${colorName} · Cỡ ${size}`,
    `- Giá bán: ${formatVnd(price)}`,
    `- Xem và đặt ngay: ${productUrl}`,
    '',
    'Số lượng mỗi đợt về có giới hạn, quý khách có thể đặt sớm để giữ cỡ phù hợp.',
  ].join('\n')

  const html = wrapBrandedHtml({
    eyebrow: 'Thông báo có hàng trở lại',
    title: `${productName}`,
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#333;">Tin vui từ <strong>NOIRÉ Men's Atelier</strong> — phiên bản bạn đăng ký theo dõi vừa có hàng trở lại trong kho:</p>
      <div style="padding:14px 16px;background:#f8f6f2;border-radius:10px;font-size:13.5px;line-height:1.7;margin-bottom:20px;">
        <div><strong>Thiết kế:</strong> ${escapeHtml(productName)}</div>
        <div><strong>Màu sắc &amp; Kích cỡ:</strong> ${escapeHtml(colorName)} · Cỡ ${escapeHtml(size)}</div>
        <div><strong>Giá bán:</strong> ${formatVnd(price)}</div>
      </div>
      <div style="text-align:center;margin-bottom:14px;">
        <a href="${escapeHtml(productUrl)}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#111111;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;letter-spacing:0.06em;">XEM &amp; ĐẶT MUA NGAY</a>
      </div>
      <p style="margin:0;font-size:12.5px;color:#6c6a65;text-align:center;">Số lượng có hạn theo từng kích cỡ — email này được gửi theo yêu cầu đăng ký của bạn.</p>
    `,
  })

  return dispatchEmail({
    to,
    subject,
    kind: 'restock_alert',
    text,
    html,
    previewText: `Báo có hàng lại: ${productName} (${colorName} · cỡ ${size}) tới ${to}`,
  })
}

const RETURN_STATUS_VI = {
  Pending: 'Đã tiếp nhận yêu cầu',
  Approved: 'Đã chấp thuận đổi / trả',
  Rejected: 'Chưa thể chấp thuận yêu cầu',
  Completed: 'Đã hoàn tất đổi / trả',
}

export function sendReturnStatusEmail({ to, customerName, orderCode, type, status, adminNote = '' }) {
  const statusVi = RETURN_STATUS_VI[status] || status
  const typeVi = type === 'refund' ? 'Trả hàng & hoàn tiền' : 'Đổi size / sản phẩm'
  const subject = `[NOIRÉ] Yêu cầu đổi trả đơn ${orderCode}: ${statusVi}`

  const text = [
    `Xin chào ${customerName},`,
    '',
    `Yêu cầu "${typeVi}" cho đơn hàng ${orderCode} vừa được cập nhật:`,
    `- Kết quả xử lý: ${statusVi}`,
    adminNote ? `- Phản hồi từ Atelier: ${adminNote}` : null,
    '',
    'Mọi thắc mắc xin liên hệ hotline 0255 382 8686 hoặc ghé 128 Quang Trung, TP. Quảng Ngãi.',
  ].filter(Boolean).join('\n')

  const html = wrapBrandedHtml({
    eyebrow: `Hỗ trợ đổi trả · ${orderCode}`,
    title: statusVi,
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#333;">Xin chào <strong>${escapeHtml(customerName)}</strong>,</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#333;">Yêu cầu <strong>${escapeHtml(typeVi)}</strong> cho đơn hàng <strong>${escapeHtml(orderCode)}</strong> của bạn vừa được cập nhật sang trạng thái <strong>${escapeHtml(statusVi)}</strong>.</p>
      ${adminNote ? `<div style="margin:0 0 16px;padding:12px 14px;border-radius:8px;background:#f8f6f2;border-left:3px solid #b49a70;font-size:13.5px;line-height:1.6;color:#222;"><strong>Phản hồi từ NOIRÉ:</strong> ${escapeHtml(adminNote)}</div>` : ''}
      <p style="margin:0;font-size:13px;color:#6c6a65;">Bạn có thể xem lại chi tiết ngay trong mục <strong>Tài khoản → Lịch sử đơn hàng</strong>.</p>
    `,
  })

  return dispatchEmail({
    to,
    subject,
    kind: 'return_status',
    text,
    html,
    previewText: `Đổi trả đơn ${orderCode} (${typeVi}) → ${statusVi}${adminNote ? ` · ${adminNote}` : ''}`,
  })
}
