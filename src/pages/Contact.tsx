import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, ArrowUpRight, Check, CheckCircle2, ChevronDown, Clock, Copy, Mail, MapPin, MessageSquare, Phone, Scissors,
} from 'lucide-react'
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
  name: 'NOIRÉ — Chi nhánh Quảng Ngãi',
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
    <div className="page-offset" style={{ paddingBottom: 88 }}>
      <div className="container">
        <div className="sub-hero">
          <span className="eyebrow">Cửa hàng duy nhất tại Quảng Ngãi</span>
          <h1>Liên hệ &amp; Đặt lịch ghé shop</h1>
          <p className="muted" style={{ maxWidth: 600, margin: 0 }}>
            Gửi câu hỏi về sản phẩm, đơn hàng hoặc hẹn trước khung giờ thử đồ tại cửa hàng NOIRÉ TP. Quảng Ngãi.
          </p>
        </div>

        <div className="contact-studio-grid">
          {/* Left: Calm, Practical Inquiry / Booking Form */}
          <div className="panel-box" style={{ padding: '30px 28px' }}>
            <div className="contact-mode-tabs" role="tablist" aria-label="Chọn hình thức liên hệ">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'inquiry'}
                className={`contact-mode-tab${mode === 'inquiry' ? ' active' : ''}`}
                onClick={() => { setMode('inquiry'); setSubmittedReceipt(null) }}
              >
                <MessageSquare size={15} /> Gửi tin nhắn hỗ trợ
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'fitting'}
                className={`contact-mode-tab${mode === 'fitting' ? ' active' : ''}`}
                onClick={() => { setMode('fitting'); setSubmittedReceipt(null) }}
              >
                <Scissors size={15} /> Hẹn giờ thử đồ tại shop
              </button>
            </div>

            {submittedReceipt ? (
              <div style={{ textAlign: 'center', padding: '28px 16px', display: 'grid', gap: 14 }}>
                <CheckCircle2 size={44} color="#785f36" strokeWidth={1.5} style={{ margin: '0 auto' }} />
                <h2 className="serif" style={{ fontSize: 26, margin: 0 }}>
                  {submittedReceipt.mode === 'fitting' ? 'Đã ghi nhận lịch hẹn của bạn' : 'Cảm ơn bạn đã liên hệ'}
                </h2>
                <p className="muted" style={{ maxWidth: 440, margin: '0 auto', lineHeight: 1.7 }}>
                  Chào <strong>{submittedReceipt.name}</strong>, nội dung <strong>{submittedReceipt.summary}</strong>
                  {submittedReceipt.dateTime ? ` (${submittedReceipt.dateTime})` : ''} đã được gửi tới cửa hàng NOIRÉ Quảng Ngãi.
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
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
                          {FITTING_SERVICES.map((s) => <option key={s} value={s}>{s}</option>)}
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
                      {SUPPORT_TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                )}

                <div className="form-2">
                  <div className="field-lux">
                    <label htmlFor="ct-name">Họ và tên *</label>
                    <input id="ct-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nguyễn Minh Tuấn" />
                  </div>
                  <div className="field-lux">
                    <label htmlFor="ct-phone">Số điện thoại *</label>
                    <input id="ct-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0912345678" />
                  </div>
                </div>

                <div className="field-lux">
                  <label htmlFor="ct-email">Email *</label>
                  <input id="ct-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tenban@email.com" />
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

                <button type="submit" className="btn-lux full" disabled={sending}>
                  {sending
                    ? 'Đang gửi…'
                    : mode === 'fitting'
                      ? `Đặt lịch hẹn lúc ${slot}`
                      : 'Gửi tin nhắn'}
                  {!sending && <ArrowRight size={15} />}
                </button>
              </form>
            )}
          </div>

          {/* Right: Single Store Card — Quảng Ngãi */}
          <div className="panel-box" style={{ padding: '28px 26px', display: 'grid', gap: 16 }}>
            <div>
              <span className="eyebrow">Địa chỉ cửa hàng</span>
              <h2 className="serif" style={{ fontSize: 24, margin: '6px 0 0', fontWeight: 600 }}>
                {STORE_INFO.name}
              </h2>
            </div>

            <div className="boutique-visual-box" style={{ marginBottom: 0 }}>
              <img src="/images/hero-smoking.jpg" alt="Cửa hàng NOIRÉ TP. Quảng Ngãi" />
              <div className="boutique-status-badge">
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: storeOpen ? '#4ade80' : '#f59e0b' }} />
                <span>{storeOpen ? 'Đang mở cửa · 08:30 – 21:00' : 'Đã đóng cửa · Mở lại lúc 08:30'}</span>
              </div>
            </div>

            <div style={{ display: 'grid', gap: 10, fontSize: 14, color: 'var(--stone)' }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <MapPin size={16} color="#785f36" style={{ flexShrink: 0, marginTop: 3 }} />
                <span>{STORE_INFO.address}</span>
              </div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <Phone size={15} color="#785f36" />
                <a href="tel:02553828686" className="num" style={{ fontWeight: 600, color: 'var(--charcoal)' }}>
                  {STORE_INFO.phone}
                </a>
              </div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <Mail size={15} color="#785f36" />
                <span>{STORE_INFO.email}</span>
              </div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <Clock size={15} color="#785f36" />
                <span>{STORE_INFO.hours}</span>
              </div>
            </div>

            <div style={{ paddingTop: 14, borderTop: '1px solid var(--line)', display: 'grid', gridTemplateColumns: '1fr auto', gap: 10 }}>
              <a href={STORE_INFO.mapsUrl} target="_blank" rel="noreferrer" className="btn-lux outline sm full">
                Mở bản đồ Google Maps <ArrowUpRight size={14} />
              </a>
              <button
                type="button"
                className="btn-lux outline sm"
                onClick={() => copyText('addr', STORE_INFO.address)}
                aria-label="Sao chép địa chỉ cửa hàng"
              >
                {copied === 'addr' ? <Check size={14} /> : <Copy size={14} />}
              </button>
            </div>
          </div>
        </div>

        {/* Clean FAQ Section */}
        <section style={{ marginTop: 72 }}>
          <div style={{ marginBottom: 24 }}>
            <span className="eyebrow">Thông tin thêm</span>
            <h2 className="section-title" style={{ fontSize: 'clamp(26px, 2.8vw, 34px)' }}>Câu hỏi thường gặp</h2>
          </div>

          <div className="faq-list" style={{ margin: 0, maxWidth: '100%' }}>
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx
              return (
                <div key={item.q} className="faq-card">
                  <button
                    type="button"
                    className="faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      size={18}
                      style={{
                        flexShrink: 0,
                        transform: isOpen ? 'rotate(180deg)' : 'none',
                        transition: 'transform 220ms var(--ease)',
                      }}
                    />
                  </button>
                  {isOpen && <div className="faq-body">{item.a}</div>}
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
