import { useState } from 'react'
import type { FormEvent } from 'react'
import { Clock, Mail, MapPin, Phone } from 'lucide-react'
import { apiRequest } from '../api'
import { useStore } from '../context/StoreContext'

export function Contact() {
  const { notify } = useStore()
  const [form, setForm] = useState({ name: '', email: '', phone: '', topic: 'Đặt lịch Private Fitting', message: '' })
  const [sending, setSending] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSending(true)
    try {
      await apiRequest('/api/contact', { method: 'POST', body: JSON.stringify(form) })
      notify('Cảm ơn bạn đã liên hệ NOIRÉ Atelier. Yêu cầu đã được lưu vào hệ thống quản trị.', 'gold')
      setForm({ name: '', email: '', phone: '', topic: 'Đặt lịch Private Fitting', message: '' })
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
          <span className="eyebrow">Concierge &amp; Boutiques</span>
          <h1>Liên hệ &amp; Đặt lịch thử đồ</h1>
        </div>

        <div className="two-col">
          <form className="panel-box" onSubmit={(e) => void handleSubmit(e)}>
            <h3 className="serif" style={{ fontSize: 28, margin: '0 0 20px' }}>Gửi yêu cầu tới Atelier</h3>
            <div className="form-2">
              <div className="field-lux">
                <label>Họ và tên *</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nguyễn Văn A" />
              </div>
              <div className="field-lux">
                <label>Số điện thoại *</label>
                <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="0909 000 000" />
              </div>
            </div>
            <div className="form-2">
              <div className="field-lux">
                <label>Email *</label>
                <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="email@domain.com" />
              </div>
              <div className="field-lux">
                <label>Chủ đề hỗ trợ</label>
                <select value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })}>
                  <option>Đặt lịch Private Fitting</option>
                  <option>Tư vấn chọn size &amp; chất liệu</option>
                  <option>Hỗ trợ đơn hàng / Đổi trả</option>
                  <option>Hợp tác sự kiện &amp; Stylist</option>
                </select>
              </div>
            </div>
            <div className="field-lux">
              <label>Nội dung chi tiết *</label>
              <textarea
                rows={4}
                required
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                placeholder="Chia sẻ nhu cầu trang phục hoặc khung giờ thuận tiện để ghé Boutique..."
              />
            </div>
            <button type="submit" className="btn-lux" disabled={sending}>
              {sending ? 'Đang gửi…' : 'Gửi yêu cầu'}
            </button>
          </form>

          <div style={{ display: 'grid', gap: 18 }}>
            <div className="panel-box">
              <span className="eyebrow">TP. Hồ Chí Minh Flagship</span>
              <h3 className="serif" style={{ fontSize: 24, margin: '6px 0 12px' }}>NOIRÉ Đồng Khởi</h3>
              <div style={{ display: 'grid', gap: 8, fontSize: 13.5, color: 'var(--stone)' }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><MapPin size={15} color="#B49A70" /> 88 Đồng Khởi, P. Bến Nghé, Quận 1</div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Phone size={15} color="#B49A70" /> (028) 3829 8686</div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Clock size={15} color="#B49A70" /> 09:30 – 21:30 (Tất cả các ngày)</div>
              </div>
            </div>

            <div className="panel-box">
              <span className="eyebrow">Hà Nội Flagship</span>
              <h3 className="serif" style={{ fontSize: 24, margin: '6px 0 12px' }}>NOIRÉ Tràng Tiền</h3>
              <div style={{ display: 'grid', gap: 8, fontSize: 13.5, color: 'var(--stone)' }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><MapPin size={15} color="#B49A70" /> 24 Tràng Tiền, Quận Hoàn Kiếm</div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Phone size={15} color="#B49A70" /> (024) 3936 8686</div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Mail size={15} color="#B49A70" /> concierge@noire-atelier.vn</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
