import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Scissors,
} from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { apiRequest } from '../api'
import { useStore } from '../context/StoreContext'

const TIME_SLOTS = ['09:30', '11:00', '14:00', '15:30', '17:00', '19:00'] as const

const FITTING_SERVICES = [
  'Thử Suit & Vest',
  'Tư vấn chọn size & phối đồ',
  'Chỉnh sửa phom miễn phí',
] as const

const SUPPORT_TOPICS = [
  'Hỗ trợ đơn hàng / Giao nhận',
  'Đổi size & Chỉnh phom 30 ngày',
  'Tư vấn chất liệu & kích cỡ',
  'Góp ý dịch vụ',
] as const

const STORE_INFO = {
  name: 'NOIRÉ — 128 Quang Trung',
  address: '128 Quang Trung, Phường Lê Hồng Phong, TP. Quảng Ngãi, Tỉnh Quảng Ngãi',
  phone: '0255 382 8686',
  email: 'lienhe@noire-atelier.vn',
  hours: '08:30 – 21:00 (Thứ 2 – Chủ nhật)',
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=128+Quang+Trung+TP+Quang+Ngai',
}

const FAQS = [
  {
    q: 'Đặt lịch thử đồ trước tại cửa hàng Quảng Ngãi có mất phí không?',
    a: 'Hoàn toàn miễn phí. Bạn chỉ cần chọn ngày giờ thuận tiện để nhân viên chuẩn bị sẵn mẫu và cỡ đồ bạn muốn thử.',
  },
  {
    q: 'Chính sách chỉnh sửa phom dáng 30 ngày gồm những gì?',
    a: 'Mọi sản phẩm mua tại NOIRÉ đều được hỗ trợ lên gấu quần, bóp eo và chỉnh tay áo miễn phí trực tiếp tại cửa hàng 128 Quang Trung, TP. Quảng Ngãi.',
  },
  {
    q: 'Mua hàng online ở tỉnh khác có được đổi size không?',
    a: 'Có. Trong vòng 30 ngày kể từ khi nhận hàng, bạn có thể gửi đổi size hoặc liên hệ trực tiếp để shop hỗ trợ thu hồi và gửi size mới tận nơi.',
  },
  {
    q: 'Không đăng nhập tài khoản thì kiểm tra đơn hàng ở đâu?',
    a: 'Bạn vào mục Tra cứu đơn hàng, nhập mã đơn (ví dụ NR-2026-0842) cùng số điện thoại hoặc email đặt hàng để xem tiến độ xử lý.',
  },
] as const

function formatLocalDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function todayLocalIso(): string {
  return formatLocalDate(new Date())
}

function tomorrowLocalIso(): string {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return formatLocalDate(d)
}

function isStoreOpenNow(): boolean {
  const now = new Date()
  const minutes = now.getHours() * 60 + now.getMinutes()
  return minutes >= 8 * 60 + 30 && minutes < 21 * 60
}

function isValidVnPhone(phone: string): boolean {
  const digits = phone.replace(/[\s.-]/g, '')
  return /^(0|\+84)([35789]\d{8}|2\d{8,9})$/.test(digits)
}

export function Contact() {
  const { currentUser, notify } = useStore()
  const reduceMotion = useReducedMotion()
  const [mode, setMode] = useState<'fitting' | 'inquiry'>('inquiry')
  const [date, setDate] = useState(tomorrowLocalIso())
  const [slot, setSlot] = useState<(typeof TIME_SLOTS)[number]>('15:30')
  const [service, setService] = useState<string>(FITTING_SERVICES[0])
  const [topic, setTopic] = useState<string>(SUPPORT_TOPICS[0])

  const [name, setName] = useState(currentUser?.fullName ?? '')
  const [phone, setPhone] = useState(currentUser?.phone ?? '')
  const [email, setEmail] = useState(currentUser?.email ?? '')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  const [openFaq, setOpenFaq] = useState<number>(0)
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    mode: 'fitting' | 'inquiry'
    summary: string
    name: string
    dateTime?: string
  } | null>(null)
  const storeOpen = isStoreOpenNow()

  useEffect(() => {
    if (!currentUser) return
    setName((v) => v || currentUser.fullName)
    setPhone((v) => v || currentUser.phone)
    setEmail((v) => v || currentUser.email)
  }, [currentUser])

  function copyText(key: string, value: string) {
    void navigator.clipboard?.writeText(value)
    setCopied(key)
    notify('Đã sao chép vào bộ nhớ tạm.', 'gold')
    window.setTimeout(() => setCopied(null), 1800)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!isValidVnPhone(phone)) {
      notify('Số điện thoại không đúng định dạng Việt Nam (ví dụ 0912345678).', 'error')
      return
    }
    setSending(true)
    const composedTopic = mode === 'fitting' ? `Đặt lịch thử đồ · ${service}` : topic
    const composedMessage =
      mode === 'fitting'
        ? `[Quảng Ngãi | Ngày ${date} lúc ${slot} | ${service}] ${message.trim() || 'Đặt lịch ghé cửa hàng thử đồ.'}`
        : message.trim()

    try {
      await apiRequest('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, topic: composedTopic, message: composedMessage }),
      })
      notify(
        mode === 'fitting'
          ? 'Đã ghi nhận lịch hẹn tại cửa hàng Quảng Ngãi.'
          : 'Đã nhận tin nhắn của bạn. Shop sẽ phản hồi sớm nhất.',
        'gold',
      )
      setSubmittedReceipt({
        mode,
        summary: mode === 'fitting' ? service : topic,
        name,
        dateTime: mode === 'fitting' ? `${slot} · ${date}` : undefined,
      })
      setMessage('')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể gửi yêu cầu.', 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="ed-page-paper">
      {/* 1. Calm Studio Paper Header */}
      <section className="ed-sub-banner">
        <div className="container">
          <div className="ed-sub-banner-top">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            >
              <span className="orv-dot-label">
                <i aria-hidden="true" /> (QUẢNG NGÃI · CHI NHÁNH DUY NHẤT)
              </span>
              <h1 className="ed-sub-title">LIÊN HỆ &amp; ĐẶT LỊCH</h1>
              <p className="ed-sub-lead">
                Gửi câu hỏi về sản phẩm, đơn hàng hoặc hẹn trước khung giờ thử đồ tại cửa hàng NOIRÉ TP. Quảng Ngãi.
              </p>
            </motion.div>

            <motion.div
              className="ed-ct-quick-pills"
              initial={reduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            >
              <span className="ed-ct-status-pill">
                <i className={storeOpen ? 'is-open' : 'is-closed'} aria-hidden="true" />
                {storeOpen ? 'Đang mở cửa · 08:30 – 21:00' : 'Đã đóng cửa · Mở lại 08:30'}
              </span>
              <div className="ed-ct-pill-row">
                <a href="tel:02553828686" className="ed-ct-action-pill num">
                  <Phone size={14} /> {STORE_INFO.phone}
                </a>
                <button
                  type="button"
                  className="ed-ct-action-pill"
                  onClick={() => copyText('email', STORE_INFO.email)}
                >
                  {copied === 'email' ? <Check size={14} /> : <Copy size={14} />}
                  <span>{STORE_INFO.email}</span>
                </button>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. Sculpted Alabaster Contact Sheet */}
      <div className="ed-sub-sheet">
        <div className="container" style={{ paddingTop: 48, paddingBottom: 92 }}>
          <div className="contact-studio-grid">
            {/* Left: Quiet, Architectural Form Card */}
            <div className="ed-ct-form-card">
              <div className="ed-ct-tabs" role="tablist" aria-label="Chọn hình thức liên hệ">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'inquiry'}
                  className={`ed-ct-tab${mode === 'inquiry' ? ' is-active' : ''}`}
                  onClick={() => {
                    setMode('inquiry')
                    setSubmittedReceipt(null)
                  }}
                >
                  <MessageSquare size={15} /> Gửi tin nhắn hỗ trợ
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'fitting'}
                  className={`ed-ct-tab${mode === 'fitting' ? ' is-active' : ''}`}
                  onClick={() => {
                    setMode('fitting')
                    setSubmittedReceipt(null)
                  }}
                >
                  <Scissors size={15} /> Hẹn giờ thử đồ tại shop
                </button>
              </div>

              {submittedReceipt ? (
                <div style={{ textAlign: 'center', padding: '32px 16px', display: 'grid', gap: 14 }}>
                  <CheckCircle2 size={44} color="#0e0e0e" strokeWidth={1.5} style={{ margin: '0 auto' }} />
                  <h2 className="serif" style={{ fontSize: 26, margin: 0, letterSpacing: '-0.02em' }}>
                    {submittedReceipt.mode === 'fitting' ? 'Đã ghi nhận lịch hẹn của bạn' : 'Cảm ơn bạn đã liên hệ'}
                  </h2>
                  <p className="muted" style={{ maxWidth: 440, margin: '0 auto', lineHeight: 1.7 }}>
                    Chào <strong>{submittedReceipt.name}</strong>, nội dung <strong>{submittedReceipt.summary}</strong>
                    {submittedReceipt.dateTime ? ` (${submittedReceipt.dateTime})` : ''} đã được gửi tới cửa hàng NOIRÉ Quảng Ngãi.
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="btn-lux sm" onClick={() => setSubmittedReceipt(null)}>
                      Gửi nội dung khác
                    </button>
                    <Link to="/shop" className="btn-lux outline sm">
                      Xem sản phẩm
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmit(e)}>
                  {mode === 'fitting' ? (
                    <>
                      <div className="form-2">
                        <div className="field-lux">
                          <label htmlFor="ct-date">Ngày dự kiến ghé *</label>
                          <input
                            id="ct-date"
                            type="date"
                            required
                            min={todayLocalIso()}
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                          />
                        </div>
                        <div className="field-lux">
                          <label htmlFor="ct-service">Nhu cầu tại cửa hàng</label>
                          <select id="ct-service" value={service} onChange={(e) => setService(e.target.value)}>
                            {FITTING_SERVICES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="field-lux">
                        <label>Khung giờ thuận tiện</label>
                        <div className="slot-chip-grid">
                          {TIME_SLOTS.map((t) => (
                            <button
                              key={t}
                              type="button"
                              className={`slot-chip num${slot === t ? ' active' : ''}`}
                              onClick={() => setSlot(t)}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="field-lux">
                      <label htmlFor="ct-topic">Chủ đề hỗ trợ</label>
                      <select id="ct-topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
                        {SUPPORT_TOPICS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="form-2">
                    <div className="field-lux">
                      <label htmlFor="ct-name">Họ và tên *</label>
                      <input
                        id="ct-name"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Nguyễn Minh Tuấn"
                      />
                    </div>
                    <div className="field-lux">
                      <label htmlFor="ct-phone">Số điện thoại *</label>
                      <input
                        id="ct-phone"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0912345678"
                      />
                    </div>
                  </div>

                  <div className="field-lux">
                    <label htmlFor="ct-email">Email *</label>
                    <input
                      id="ct-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tenban@email.com"
                    />
                  </div>

                  <div className="field-lux">
                    <label htmlFor="ct-msg">
                      {mode === 'fitting' ? 'Ghi chú mẫu hoặc size bạn muốn thử (tuỳ chọn)' : 'Nội dung tin nhắn *'}
                    </label>
                    <textarea
                      id="ct-msg"
                      rows={4}
                      required={mode === 'inquiry'}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder={
                        mode === 'fitting'
                          ? 'Ví dụ: Mình muốn thử áo sơ mi cỡ M và quần âu cỡ 31...'
                          : 'Nhập mã đơn hàng hoặc câu hỏi cần shop hỗ trợ...'
                      }
                    />
                  </div>

                  <button type="submit" className="orv-btn-solid ed-ct-submit" disabled={sending}>
                    <span>
                      {sending
                        ? 'Đang gửi…'
                        : mode === 'fitting'
                          ? `Xác nhận lịch hẹn lúc ${slot}`
                          : 'Gửi tin nhắn hỗ trợ'}
                    </span>
                    <span className="orv-btn-disc" aria-hidden="true">
                      <ArrowUpRight size={14} />
                    </span>
                  </button>
                </form>
              )}
            </div>

            {/* Right: Obsidian Single-Boutique Card — Quảng Ngãi */}
            <aside className="ed-ct-store-dark">
              <div>
                <span className="ed-index ed-index--light">[ 01 ] · ĐỊA CHỈ CỬA HÀNG</span>
                <h2 className="serif" style={{ fontSize: 25, margin: '4px 0 0', fontWeight: 500, color: '#F5F2EC' }}>
                  {STORE_INFO.name}
                </h2>
              </div>

              <div className="boutique-visual-box" style={{ marginBottom: 0, borderColor: 'rgba(255,255,255,0.14)' }}>
                <img src="/images/atelier-craft.jpg" alt="Cửa hàng NOIRÉ TP. Quảng Ngãi" />
                <div className="boutique-status-badge">
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: storeOpen ? '#4ade80' : '#f59e0b' }} />
                  <span>{storeOpen ? 'Đang mở cửa · 08:30 – 21:00' : 'Đã đóng cửa · Mở lại 08:30'}</span>
                </div>
              </div>

              <div className="ed-ct-info-rows">
                <div>
                  <MapPin size={15} color="#C5AE87" style={{ flexShrink: 0, marginTop: 3 }} />
                  <span>{STORE_INFO.address}</span>
                </div>
                <div>
                  <Phone size={15} color="#C5AE87" style={{ flexShrink: 0 }} />
                  <a href="tel:02553828686" className="num" style={{ fontWeight: 600, color: '#F5F2EC' }}>
                    {STORE_INFO.phone}
                  </a>
                </div>
                <div>
                  <Mail size={15} color="#C5AE87" style={{ flexShrink: 0 }} />
                  <span>{STORE_INFO.email}</span>
                </div>
                <div>
                  <Clock size={15} color="#C5AE87" style={{ flexShrink: 0 }} />
                  <span>{STORE_INFO.hours}</span>
                </div>
              </div>

              <div className="ed-ct-store-actions">
                <a href={STORE_INFO.mapsUrl} target="_blank" rel="noreferrer" className="orv-btn-ivory full">
                  <span>Mở Google Maps</span>
                  <span className="orv-btn-disc-dark" aria-hidden="true">
                    <ArrowUpRight size={14} />
                  </span>
                </a>
                <button
                  type="button"
                  className="ed-ct-copy-btn"
                  onClick={() => copyText('addr', STORE_INFO.address)}
                  aria-label="Sao chép địa chỉ cửa hàng"
                  title="Sao chép địa chỉ"
                >
                  {copied === 'addr' ? <Check size={15} /> : <Copy size={15} />}
                </button>
              </div>
            </aside>
          </div>

          {/* 3. Hairline Editorial FAQ Section */}
          <section style={{ marginTop: 80 }}>
            <div style={{ marginBottom: 28 }}>
              <span className="ed-index">[ 02 ] · HỖ TRỢ NHANH</span>
              <h2 className="section-title" style={{ fontSize: 'clamp(26px, 3vw, 38px)' }}>
                Câu hỏi thường gặp
              </h2>
            </div>

            <div className="ed-faq-list">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx
                return (
                  <div key={item.q} className={`ed-faq-row${isOpen ? ' is-open' : ''}`}>
                    <button
                      type="button"
                      className="ed-faq-trigger"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    >
                      <span className="ed-faq-num num">0{idx + 1}</span>
                      <span className="ed-faq-q">{item.q}</span>
                      <ChevronDown
                        size={18}
                        className="ed-faq-icon"
                        style={{ transform: isOpen ? 'rotate(180deg)' : 'none' }}
                      />
                    </button>
                    {isOpen && <div className="ed-faq-body">{item.a}</div>}
                  </div>
                )
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
