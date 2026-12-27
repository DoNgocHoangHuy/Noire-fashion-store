import { useState } from 'react'
import { Check, Clock, Copy, Truck } from 'lucide-react'
import type { Order } from '../types'

export function OrderTimeline({ order }: { order: Order }) {
  const [copied, setCopied] = useState(false)
  const events = order.events ?? []

  function copyTracking() {
    if (!order.trackingCode) return
    void navigator.clipboard?.writeText(order.trackingCode)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {(order.trackingCode || order.shippingCarrier) && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            padding: '10px 12px',
            borderRadius: 10,
            background: 'rgba(180,154,112,0.12)',
            border: '1px solid rgba(180,154,112,0.28)',
            fontSize: 13,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Truck size={15} color="#785f36" />
            <span>
              <strong>{order.shippingCarrier || 'Đơn vị vận chuyển'}</strong>
              {order.trackingCode ? (
                <>
                  {' · Mã vận đơn: '}
                  <strong className="num">{order.trackingCode}</strong>
                </>
              ) : null}
            </span>
          </div>
          {order.trackingCode && (
            <button type="button" className="btn-lux outline sm" style={{ padding: '4px 10px', minHeight: 28, fontSize: 11.5 }} onClick={copyTracking}>
              {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Đã chép' : 'Sao chép mã'}
            </button>
          )}
        </div>
      )}

      {events.length > 0 && (
        <div style={{ display: 'grid', gap: 0, paddingLeft: 6 }}>
          {[...events].reverse().map((ev, idx) => {
            const isLatest = idx === 0
            const dotColor = ev.status === 'Cancelled' ? '#991b1b' : ev.status === 'Delivered' ? '#166534' : isLatest ? '#B49A70' : '#bbb5aa'
            return (
              <div
                key={ev.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '16px 1fr',
                  gap: 10,
                  paddingBottom: idx === events.length - 1 ? 0 : 12,
                  position: 'relative',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: dotColor,
                      marginTop: 4,
                      flexShrink: 0,
                    }}
                  />
                  {idx < events.length - 1 && (
                    <span style={{ width: 1.5, flex: 1, background: 'rgba(17,17,17,0.12)', marginTop: 4 }} />
                  )}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 13, fontWeight: isLatest ? 600 : 500 }}>{ev.title}</strong>
                    <span className="muted num" style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={11} /> {new Date(ev.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  {ev.note && (
                    <div className="muted" style={{ fontSize: 12.5, marginTop: 2, lineHeight: 1.5 }}>{ev.note}</div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
