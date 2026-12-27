import { useState } from 'react'
import type { FormEvent } from 'react'
import { PackageSearch } from 'lucide-react'
import { apiRequest, formatVnd } from '../api'
import { OrderTimeline } from '../components/OrderTimeline'
import type { Order } from '../types'

const STATUS_LABEL: Record<Order['status'], string> = {
  Pending: 'Chờ xác nhận',
  Processing: 'Đang chuẩn bị',
  Shipping: 'Đang giao hàng',
  Delivered: 'Hoàn thành',
  Cancelled: 'Đã huỷ',
}

export function TrackOrder() {
  const [code, setCode] = useState('')
  const [contact, setContact] = useState('')
  const [order, setOrder] = useState<Order | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleLookup(e: FormEvent) {
    e.preventDefault()
    setError('')
    setOrder(null)
    setLoading(true)
    try {
      const res = await apiRequest<Order>('/api/orders/lookup', {
        method: 'POST',
        body: JSON.stringify({ code, contact }),
      })
      setOrder(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tìm thấy đơn hàng.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page-offset" style={{ paddingBottom: 88 }}>
      <div className="container" style={{ maxWidth: 640 }}>
        <div className="sub-hero" style={{ textAlign: 'center', borderBottom: 0, paddingBottom: 16 }}>
          <span className="eyebrow">Khách vãng lai &amp; Thành viên</span>
          <h1>Tra cứu đơn hàng</h1>
          <p className="muted" style={{ margin: 0 }}>
            Nhập mã đơn hàng cùng số điện thoại hoặc email đã dùng khi đặt hàng để xem tiến độ xử lý.
          </p>
        </div>

        <form className="panel-box" onSubmit={(e) => void handleLookup(e)}>
          {error && (
            <div role="alert" style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(185,28,28,0.08)', color: '#991b1b', fontSize: 13, marginBottom: 16 }}>
              {error}
            </div>
          )}
          <div className="field-lux">
            <label htmlFor="track-code">Mã đơn hàng *</label>
            <input id="track-code" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="VD: NR-2026-0842" />
          </div>
          <div className="field-lux">
            <label htmlFor="track-contact">Số điện thoại hoặc Email đặt hàng *</label>
            <input id="track-contact" required value={contact} onChange={(e) => setContact(e.target.value)} placeholder="0912345678 hoặc email@domain.com" />
          </div>
          <button type="submit" className="btn-lux full" disabled={loading}>
            <PackageSearch size={16} /> {loading ? 'Đang tra cứu…' : 'Tra cứu đơn hàng'}
          </button>
        </form>

        {order && (
          <div className="panel-box" style={{ marginTop: 24, display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div className="muted" style={{ fontSize: 12 }}>Mã đơn hàng</div>
                <strong className="num" style={{ fontSize: 20 }}>{order.code}</strong>
              </div>
              <span className={`status-pill${order.status === 'Delivered' ? ' green' : order.status === 'Cancelled' ? ' red' : ' gold'}`}>
                {STATUS_LABEL[order.status]}
              </span>
            </div>

            <div style={{ fontSize: 13.5, display: 'grid', gap: 6, padding: '14px 0', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)' }}>
              <div><span className="muted">Người nhận:</span> <strong>{order.customerName}</strong></div>
              <div><span className="muted">Địa chỉ:</span> {order.address}, {order.city}</div>
              <div>
                <span className="muted">Thanh toán:</span>{' '}
                <strong>{order.paymentStatus === 'Paid' ? 'Đã thanh toán' : order.paymentMethod === 'COD' ? 'Thanh toán khi nhận hàng (COD)' : 'Chờ thanh toán'}</strong>
              </div>
            </div>

            <div style={{ display: 'grid', gap: 8, fontSize: 13.5 }}>
              {order.items.map((it, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{it.name} (Cỡ {it.size} · {it.color}) × {it.quantity}</span>
                  <strong className="num">{formatVnd(it.price * it.quantity)}</strong>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 12, borderTop: '1px solid var(--line)', fontSize: 17, fontWeight: 600 }}>
              <span>Tổng cộng</span>
              <span className="num">{formatVnd(order.total)}</span>
            </div>

            {((order.events && order.events.length > 0) || order.trackingCode) && (
              <div style={{ paddingTop: 14, borderTop: '1px solid var(--line)' }}>
                <div className="eyebrow" style={{ color: 'var(--stone)', marginBottom: 10 }}>Lịch sử trạng thái &amp; vận đơn</div>
                <OrderTimeline order={order} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
