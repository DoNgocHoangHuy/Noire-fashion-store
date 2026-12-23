import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, ArrowUpRight, Calendar, Check, CheckCircle2, ChevronDown, Clock, Copy, Mail, MapPin, MessageSquare, Phone, Scissors, Sparkles,
} from 'lucide-react'
import { motion } from 'framer-motion'
import { apiRequest } from '../api'
import { useStore } from '../context/StoreContext'

const TIME_SLOTS = ['10:00', '11:30', '14:00', '15:30', '17:00', '19:00'] as const

const FITTING_SERVICES = [
  'Đo Suit & Tuxedo riêng',
  'Tư vấn phối tủ đồ theo dáng',
  'Chỉnh sửa phom miễn phí',
  'Chọn vải Biella & Cashmere',
] as const

const SUPPORT_TOPICS = [
  'Hỗ trợ đơn hàng / Giao nhận',
  'Đổi size & Chỉnh phom 30 ngày',
  'Tư vấn chọn size trực tuyến',
  'Hợp tác sự kiện & Stylist',
] as const

const BOUTIQUES = [
  {
    id: 'hcm',
    city: 'TP. Hồ Chí Minh',
    name: 'NOIRÉ Đồng Khởi',
    address: '88 Đồng Khởi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    phone: '(028) 3829 8686',
    hours: '09:30 – 21:30 (Thứ 2 – Chủ nhật)',
    image: '/images/hero-smoking.jpg',
    perks: ['Phòng Private Fitting riêng tư', 'Đỗ xe ô tô miễn phí mặt tiền', 'Chỉnh gấu quần lấy ngay sau 45 phút'],
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=88+Dong+Khoi+Quan+1+TP+Ho+Chi+Minh',
  },
  {
    id: 'hn',
    city: 'Hà Nội',
    name: 'NOIRÉ Tràng Tiền',
    address: '24 Tràng Tiền, Quận Hoàn Kiếm, Hà Nội',
    phone: '(024) 3936 8686',
    hours: '09:30 – 21:30 (Thứ 2 – Chủ nhật)',
    image: '/images/cand-coat-black.jpg',
    perks: ['Phòng chọn vải len & cashmere Ý', 'Tư vấn 1-1 cùng Master Tailor', 'Hấp ủi chăm sóc áo khoác miễn phí'],
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=24+Trang+Tien+Hoan+Kiem+Ha+Noi',
  },
] as const

const FAQS = [
  {
    q: 'Đặt lịch thử đồ riêng (Private Fitting) tại cửa hàng có mất phí không?',
    a: 'Hoàn toàn miễn phí. Bạn được phục vụ phòng thử đồ riêng cùng Stylist và nghệ nhân đo số đo trong 45–60 phút mà không bắt buộc phải mua hàng.',
  },
  {
    q: 'Chính sách chỉnh sửa phom dáng 30 ngày áp dụng cho những sản phẩm nào?',
    a: 'Áp dụng cho tất cả sản phẩm mua tại NOIRÉ (áo sơ mi, quần âu, quần đùi, áo khoác, blazer và suit), bao gồm lên gấu quần, bóp eo, chỉnh tay áo miễn phí.',
  },
  {
    q: 'Tôi có thể đổi size tận nhà nếu mua online không vừa không?',
    a: 'Có. Trong vòng 30 ngày kể từ khi nhận hàng, NOIRÉ hỗ trợ shipper mang size mới tới đổi tận nơi tại nội thành TP.HCM và Hà Nội trong 24–48 giờ.',
  },
  {
    q: 'Mua hàng không đăng nhập tài khoản thì theo dõi đơn bằng cách nào?',
    a: 'Bạn chỉ cần vào mục Tra cứu đơn hàng và nhập mã đơn (ví dụ NR-2026-0842) kèm số điện thoại hoặc email đặt hàng để xem tiến độ theo thời gian thực.',
  },
  {
    q: 'NOIRÉ có hỗ trợ gói quà cao cấp và xuất hoá đơn VAT công ty không?',
    a: 'Mọi đơn hàng đều được tùy chọn hộp cứng chữ ký & túi vải bảo quản miễn phí tại bước thanh toán. Vui lòng ghi chú thông tin mã số thuế hoặc liên hệ Concierge để nhận hoá đơn VAT điện tử.',
  },
] as const

function tomorrowIso(): string {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return d.toISOString().slice(0, 10)
}

export function Contact() {
  const { currentUser, notify } = useStore()
  const [mode, setMode] = useState<'fitting' | 'inquiry'>('fitting')
  const [activeBoutiqueId, setActiveBoutiqueId] = useState<'hcm' | 'hn'>('hcm')
  const [date, setDate] = useState(tomorrowIso())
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
    boutiqueName?: string
    dateTime?: string
  } | null>(null)

  const activeBoutique = BOUTIQUES.find((b) => b.id === activeBoutiqueId) ?? BOUTIQUES[0]

  function copyText(key: string, value: string) {
    void navigator.clipboard?.writeText(value)
    setCopied(key)
    notify('Đã sao chép vào bộ nhớ tạm.', 'gold')
    window.setTimeout(() => setCopied(null), 1800)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSending(true)
    const composedTopic = mode === 'fitting' ? `Đặt lịch Private Fitting · ${service}` : topic
    const composedMessage =
      mode === 'fitting'
        ? `[${activeBoutique.name} | Ngày ${date} lúc ${slot} | Dịch vụ: ${service}] ${message.trim() || 'Yêu cầu xác nhận lịch thử đồ riêng.'}`
        : message.trim()

    try {
      await apiRequest('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, topic: composedTopic, message: composedMessage }),
      })
      notify(
        mode === 'fitting'
          ? 'Đã tiếp nhận lịch hẹn Private Fitting. Stylist sẽ xác nhận trong 15 phút.'
          : 'Đã ghi nhận yêu cầu hỗ trợ. NOIRÉ sẽ phản hồi bạn sớm nhất.',
        'gold',
      )
      setSubmittedReceipt({
        mode,
        summary: mode === 'fitting' ? service : topic,
        name,
        boutiqueName: mode === 'fitting' ? activeBoutique.name : undefined,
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
    <>
      {/* 1. Editorial Dark Concierge Hero + 3 Direct Quick Channels */}
      <section className="contact-hero">
        <img src="/images/blazer-black.jpg" alt="NOIRÉ Private Concierge" className="contact-hero-bg" />
        <div className="contact-hero-scrim" />

        <div className="container contact-hero-inner">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="eyebrow" style={{ color: 'var(--champagne)' }}>NOIRÉ Concierge · Hỗ trợ riêng 1-1</span>
            <h1 className="atelier-hero-title" style={{ maxWidth: 720, fontSize: 'clamp(36px, 4.6vw, 64px)' }}>
              Đặt lịch <em>thử đồ riêng</em> &amp; kết nối Stylist.
            </h1>
            <p style={{ maxWidth: 560, fontSize: 15, color: 'rgba(245,242,236,0.84)', lineHeight: 1.7, margin: 0 }}>
              Đặt hẹn đo phom riêng tại cửa hàng Đồng Khởi hoặc Tràng Tiền, hoặc nhắn trực tiếp đội ngũ tư vấn chất liệu &amp; đơn hàng.
            </p>
          </motion.div>

          <div className="contact-quick-grid">
            <a href="tel:19008686" className="contact-quick-card">
              <div>
                <div style={{ fontSize: 12, color: 'var(--champagne)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>Hotline trực tiếp</div>
                <strong className="num" style={{ fontSize: 20, display: 'block', marginTop: 3 }}>1900 8686</strong>
                <span style={{ fontSize: 12.5, color: 'rgba(245,242,236,0.75)' }}>09:00 – 21:00 tất cả các ngày</span>
              </div>
              <Phone size={20} color="#B49A70" />
            </a>

            <button type="button" className="contact-quick-card" onClick={() => copyText('email', 'concierge@noire-atelier.vn')}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--champagne)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>Email Concierge</div>
                <strong style={{ fontSize: 16, display: 'block', marginTop: 4 }}>concierge@noire-atelier.vn</strong>
                <span style={{ fontSize: 12.5, color: 'rgba(245,242,236,0.75)' }}>
                  {copied === 'email' ? 'Đã sao chép địa chỉ email!' : 'Bấm để sao chép nhanh'}
                </span>
              </div>
              {copied === 'email' ? <Check size={20} color="#B49A70" /> : <Mail size={20} color="#B49A70" />}
            </button>

            <a href="#concierge-studio" className="contact-quick-card" onClick={() => setMode('fitting')}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--champagne)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>Phòng thử đồ riêng</div>
                <strong style={{ fontSize: 18, display: 'block', marginTop: 3 }}>Đặt lịch miễn phí</strong>
                <span style={{ fontSize: 12.5, color: 'rgba(245,242,236,0.75)' }}>TP.HCM &amp; Hà Nội · Xác nhận 15 phút</span>
              </div>
              <Calendar size={20} color="#B49A70" />
            </a>
          </div>
        </div>
      </section>

      {/* 2. Interactive Appointment Studio + Flagship Boutique Showcase */}
      <section className="section" id="concierge-studio">
        <div className="container">
          <div className="contact-studio-grid">
            {/* Left: Interactive Booking & Inquiry Form */}
            <div className="panel-box" style={{ padding: '32px 30px' }}>
              <div className="contact-mode-tabs" role="tablist" aria-label="Chọn hình thức liên hệ">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'fitting'}
                  className={`contact-mode-tab${mode === 'fitting' ? ' active' : ''}`}
                  onClick={() => { setMode('fitting'); setSubmittedReceipt(null) }}
                >
                  <Scissors size={15} /> Đặt lịch Private Fitting
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'inquiry'}
                  className={`contact-mode-tab${mode === 'inquiry' ? ' active' : ''}`}
                  onClick={() => { setMode('inquiry'); setSubmittedReceipt(null) }}
                >
                  <MessageSquare size={15} /> Gửi yêu cầu hỗ trợ
                </button>
              </div>

              {submittedReceipt ? (
                <div style={{ textAlign: 'center', padding: '28px 16px', display: 'grid', gap: 14 }}>
                  <CheckCircle2 size={46} color="#785f36" strokeWidth={1.5} style={{ margin: '0 auto' }} />
                  <span className="eyebrow">Đã ghi nhận thành công</span>
                  <h2 className="serif" style={{ fontSize: 28, margin: 0 }}>
                    {submittedReceipt.mode === 'fitting' ? 'Lịch hẹn Private Fitting đã sẵn sàng' : 'Cảm ơn bạn đã liên hệ NOIRÉ'}
                  </h2>
                  <p className="muted" style={{ maxWidth: 460, margin: '0 auto', lineHeight: 1.7 }}>
                    Chào <strong>{submittedReceipt.name}</strong>, yêu cầu <strong>{submittedReceipt.summary}</strong>
                    {submittedReceipt.boutiqueName ? ` tại ${submittedReceipt.boutiqueName} (${submittedReceipt.dateTime})` : ''} đã được chuyển thẳng tới đội ngũ Concierge.
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="btn-lux sm" onClick={() => setSubmittedReceipt(null)}>
                      Gửi yêu cầu khác
                    </button>
                    <Link to="/shop" className="btn-lux outline sm">
                      Xem bộ sưu tập
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmit(e)}>
                  {mode === 'fitting' ? (
                    <>
                      <div className="field-lux">
                        <label>1. Chọn cửa hàng muốn ghé</label>
                        <div className="boutique-switcher">
                          {BOUTIQUES.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              className={`slot-chip${activeBoutiqueId === b.id ? ' active' : ''}`}
                              style={{ height: 44 }}
                              onClick={() => setActiveBoutiqueId(b.id)}
                            >
                              {b.name} ({b.city === 'TP. Hồ Chí Minh' ? 'Q.1' : 'Hoàn Kiếm'})
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="form-2">
                        <div className="field-lux">
                          <label htmlFor="ct-date">2. Ngày hẹn *</label>
                          <input
                            id="ct-date"
                            type="date"
                            required
                            min={new Date().toISOString().slice(0, 10)}
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                          />
                        </div>
                        <div className="field-lux">
                          <label htmlFor="ct-service">3. Dịch vụ trải nghiệm</label>
                          <select id="ct-service" value={service} onChange={(e) => setService(e.target.value)}>
                            {FITTING_SERVICES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </div>
                      </div>

                      <div className="field-lux">
                        <label>4. Khung giờ thuận tiện</label>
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
                      <label>Chủ đề cần hỗ trợ</label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        {SUPPORT_TOPICS.map((t) => (
                          <button
                            key={t}
                            type="button"
                            className={`slot-chip${topic === t ? ' active' : ''}`}
                            style={{ height: 'auto', padding: '10px 12px', fontSize: 12.5 }}
                            onClick={() => setTopic(t)}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="form-2" style={{ marginTop: 6 }}>
                    <div className="field-lux">
                      <label htmlFor="ct-name">Họ và tên *</label>
                      <input id="ct-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nguyễn Hoàng Nam" />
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
                      {mode === 'fitting' ? 'Ghi chú số đo / mẫu bạn muốn thử (tuỳ chọn)' : 'Nội dung chi tiết *'}
                    </label>
                    <textarea
                      id="ct-msg"
                      rows={3}
                      required={mode === 'inquiry'}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder={
                        mode === 'fitting'
                          ? 'Ví dụ: Muốn thử Tuxedo Le Smoking cỡ 48 và Áo măng tô Cashmere màu Camel...'
                          : 'Nhập mã đơn hàng hoặc câu hỏi cần đội ngũ NOIRÉ hỗ trợ...'
                      }
                    />
                  </div>

                  <button type="submit" className="btn-lux full" disabled={sending}>
                    {sending
                      ? 'Đang gửi yêu cầu…'
                      : mode === 'fitting'
                        ? `Xác nhận lịch hẹn lúc ${slot}`
                        : 'Gửi yêu cầu tới Concierge'}
                    {!sending && <ArrowRight size={15} />}
                  </button>
                </form>
              )}
            </div>

            {/* Right: Interactive Flagship Boutique Inspector */}
            <div className="panel-box" style={{ padding: '28px 26px', display: 'grid', gap: 16 }}>
              <div>
                <span className="eyebrow">Hệ thống cửa hàng</span>
                <h2 className="serif" style={{ fontSize: 26, margin: '4px 0 14px', fontWeight: 600 }}>Ghé trực tiếp Flagship</h2>
                <div className="boutique-switcher" style={{ marginBottom: 0 }}>
                  {BOUTIQUES.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      className={`slot-chip${activeBoutiqueId === b.id ? ' active' : ''}`}
                      onClick={() => setActiveBoutiqueId(b.id)}
                    >
                      {b.city}
                    </button>
                  ))}
                </div>
              </div>

              <div className="boutique-visual-box" style={{ marginBottom: 0 }}>
                <img src={activeBoutique.image} alt={activeBoutique.name} />
                <div className="boutique-status-badge">
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#4ade80' }} />
                  <span>Đang mở cửa · 09:30 – 21:30</span>
                </div>
              </div>

              <div style={{ display: 'grid', gap: 10 }}>
                <h3 className="serif" style={{ fontSize: 22, margin: 0 }}>{activeBoutique.name}</h3>
                <div style={{ display: 'grid', gap: 8, fontSize: 13.5, color: 'var(--stone)' }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <MapPin size={16} color="#785f36" style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{activeBoutique.address}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Phone size={15} color="#785f36" />
                    <span className="num">{activeBoutique.phone}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Clock size={15} color="#785f36" />
                    <span>{activeBoutique.hours}</span>
                  </div>
                </div>
              </div>

              <div style={{ padding: '14px 16px', borderRadius: 10, background: 'var(--ivory-soft)', border: '1px solid var(--line)', display: 'grid', gap: 7, fontSize: 13 }}>
                <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--charcoal)' }}>
                  <Sparkles size={14} color="#785f36" /> Tiện ích tại cửa hàng
                </div>
                {activeBoutique.perks.map((perk) => (
                  <div key={perk} className="muted">· {perk}</div>
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10 }}>
                <a href={activeBoutique.mapsUrl} target="_blank" rel="noreferrer" className="btn-lux outline sm full">
                  Chỉ đường Google Maps <ArrowUpRight size={14} />
                </a>
                <button
                  type="button"
                  className="btn-lux outline sm"
                  onClick={() => copyText('addr', activeBoutique.address)}
                  aria-label="Sao chép địa chỉ"
                >
                  {copied === 'addr' ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Concierge FAQ Accordion */}
      <section className="section section-white">
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: 38 }}>
            <span className="eyebrow">Giải đáp nhanh</span>
            <h2 className="section-title">Câu hỏi thường gặp</h2>
          </div>

          <div className="faq-list">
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
        </div>
      </section>
    </>
  )
}
