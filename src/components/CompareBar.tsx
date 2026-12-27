import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Scale, Star, Trash2, X } from 'lucide-react'
import { formatVnd } from '../api'
import { useStore } from '../context/StoreContext'
import type { Product } from '../types'
import { useFocusTrap } from '../utils/useFocusTrap'
import { MediaPlaceholder } from './MediaBox'

export function CompareBar() {
  const { products, compareIds, compareOpen, setCompareOpen, toggleCompare, clearCompare } = useStore()
  const modalRef = useRef<HTMLDivElement>(null)
  useFocusTrap(modalRef, compareOpen)

  const items = compareIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p))

  useEffect(() => {
    if (!compareOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCompareOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [compareOpen, setCompareOpen])

  if (items.length === 0) return null

  const lowestPrice = Math.min(...items.map((p) => p.price))

  return (
    <>
      {/* Minimalist Floating Compare Dock */}
      {!compareOpen && (
        <div
          role="region"
          aria-label="Thanh so sánh sản phẩm"
          style={{
            position: 'fixed',
            left: '50%',
            bottom: 18,
            transform: 'translateX(-50%)',
            zIndex: 48,
            width: 'min(740px, calc(100vw - 24px))',
            background: '#111111',
            color: '#F5F2EC',
            borderRadius: 16,
            border: '1px solid rgba(255,255,255,0.14)',
            boxShadow: '0 20px 50px rgba(0,0,0,0.28)',
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', minWidth: 0 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, color: '#C5AE87' }}>
              <Scale size={14} /> So sánh ({items.length}/3)
            </span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {items.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 8px 4px 4px',
                    borderRadius: 999,
                    background: 'rgba(255,255,255,0.09)',
                    fontSize: 12,
                    maxWidth: 160,
                  }}
                >
                  {p.colors[0]?.image ? (
                    <img src={p.colors[0].image} alt={p.name} style={{ width: 22, height: 22, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                  ) : (
                    <span style={{ width: 22, height: 22, borderRadius: '50%', background: '#333', flexShrink: 0 }} />
                  )}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                  <button
                    type="button"
                    onClick={() => toggleCompare(p.id)}
                    aria-label={`Bỏ ${p.name}`}
                    style={{ border: 0, background: 'transparent', color: '#bbb', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
            <button
              type="button"
              onClick={clearCompare}
              style={{ border: 0, background: 'transparent', color: 'rgba(245,242,236,0.7)', cursor: 'pointer', fontSize: 12, padding: '6px 8px' }}
            >
              Xoá hết
            </button>
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              style={{
                border: 0,
                background: '#F5F2EC',
                color: '#111111',
                borderRadius: 999,
                padding: '8px 16px',
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              So sánh chi tiết
            </button>
          </div>
        </div>
      )}

      {/* Side-by-Side Comparison Modal */}
      {compareOpen && (
        <div className="drawer-backdrop modal-center" onClick={() => setCompareOpen(false)}>
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-label="So sánh sản phẩm"
            className="modal-card"
            style={{ width: 'min(980px, 95vw)', maxHeight: '90vh', overflow: 'auto', padding: '26px 24px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 20 }}>
              <div>
                <span className="eyebrow">Đối chiếu chất liệu · Giá · Kích cỡ</span>
                <h2 className="serif" style={{ fontSize: 28, margin: '4px 0 0' }}>So sánh thiết kế ({items.length}/3)</h2>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <button type="button" className="btn-lux outline sm" onClick={clearCompare}>
                  <Trash2 size={13} /> Xoá danh sách
                </button>
                <button type="button" className="icon-action" onClick={() => setCompareOpen(false)} aria-label="Đóng bảng so sánh">
                  <X size={20} />
                </button>
              </div>
            </div>

            {items.length < 2 && (
              <div style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--ivory-soft)', border: '1px solid var(--line)', fontSize: 13, color: 'var(--stone)', marginBottom: 16 }}>
                Mẹo: Chọn thêm 1–2 sản phẩm (đặc biệt là <strong>Suit &amp; Vest</strong> hoặc <strong>Áo khoác</strong>) bằng nút <strong>So sánh</strong> để đối chiếu trực tiếp chất liệu và phom dáng.
              </div>
            )}

            <div style={{ overflowX: 'auto' }}>
              <table className="lux-table" style={{ minWidth: items.length * 220 + 140, width: '100%' }}>
                <thead>
                  <tr>
                    <th style={{ width: 140, verticalAlign: 'top' }}>Tiêu chí</th>
                    {items.map((p) => (
                      <th key={p.id} style={{ verticalAlign: 'top', minWidth: 220 }}>
                        <div style={{ display: 'grid', gap: 10 }}>
                          <div style={{ position: 'relative' }}>
                            <Link to={`/product/${p.slug}`} onClick={() => setCompareOpen(false)}>
                              {p.colors[0]?.image ? (
                                <img
                                  src={p.colors[0].image}
                                  alt={p.name}
                                  style={{ width: '100%', height: 200, objectFit: 'cover', objectPosition: 'center top', borderRadius: 10 }}
                                />
                              ) : (
                                <MediaPlaceholder style={{ width: '100%', height: 200, borderRadius: 10 }} />
                              )}
                            </Link>
                            <button
                              type="button"
                              onClick={() => toggleCompare(p.id)}
                              aria-label={`Bỏ so sánh ${p.name}`}
                              style={{
                                position: 'absolute',
                                top: 8,
                                right: 8,
                                width: 26,
                                height: 26,
                                borderRadius: '50%',
                                border: 0,
                                background: 'rgba(17,17,17,0.75)',
                                color: '#fff',
                                cursor: 'pointer',
                                display: 'grid',
                                placeItems: 'center',
                              }}
                            >
                              <X size={13} />
                            </button>
                          </div>
                          <div>
                            <div className="muted" style={{ fontSize: 11.5, fontWeight: 400 }}>{p.categoryLabel} · {p.sku}</div>
                            <Link
                              to={`/product/${p.slug}`}
                              onClick={() => setCompareOpen(false)}
                              style={{ fontSize: 15.5, fontWeight: 600, display: 'block', marginTop: 2 }}
                            >
                              {p.name}
                            </Link>
                          </div>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Giá bán</strong></td>
                    {items.map((p) => (
                      <td key={p.id} className="num">
                        <strong style={{ fontSize: 16, color: items.length > 1 && p.price === lowestPrice ? '#785f36' : 'var(--charcoal)' }}>
                          {formatVnd(p.price)}
                        </strong>
                        {p.compareAtPrice && (
                          <span className="prod-compare" style={{ marginLeft: 8, fontSize: 12.5 }}>{formatVnd(p.compareAtPrice)}</span>
                        )}
                        {items.length > 1 && p.price === lowestPrice && (
                          <div style={{ fontSize: 11.5, color: '#785f36', fontWeight: 500, marginTop: 2 }}>Mức giá tốt nhất</div>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr style={{ background: 'rgba(180,154,112,0.07)' }}>
                    <td><strong>Chất liệu</strong></td>
                    {items.map((p) => (
                      <td key={p.id} style={{ lineHeight: 1.55 }}>{p.material}</td>
                    ))}
                  </tr>
                  <tr>
                    <td><strong>Chế tác / Xuất xứ</strong></td>
                    {items.map((p) => (
                      <td key={p.id} style={{ fontSize: 13, color: 'var(--stone)', lineHeight: 1.55 }}>{p.origin}</td>
                    ))}
                  </tr>
                  <tr>
                    <td><strong>Bảo quản</strong></td>
                    {items.map((p) => (
                      <td key={p.id} style={{ fontSize: 13, color: 'var(--stone)', lineHeight: 1.55 }}>{p.care}</td>
                    ))}
                  </tr>
                  <tr>
                    <td><strong>Bảng màu</strong></td>
                    {items.map((p) => (
                      <td key={p.id}>
                        <div style={{ display: 'grid', gap: 5 }}>
                          {p.colors.map((c) => (
                            <div key={c.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                              <span style={{ width: 12, height: 12, borderRadius: '50%', background: c.hex, border: '1px solid rgba(17,17,17,0.2)', flexShrink: 0 }} />
                              <span>{c.name}</span>
                            </div>
                          ))}
                        </div>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td><strong>Kích cỡ &amp; Tồn kho</strong></td>
                    {items.map((p) => (
                      <td key={p.id}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 6 }}>
                          {p.sizes.map((sz) => {
                            const sumForSize = p.colors.reduce((acc, c) => acc + (c.sizeStocks?.[sz] ?? 0), 0)
                            const hasVariantData = p.colors.some((c) => Boolean(c.sizeStocks))
                            const inStock = hasVariantData ? sumForSize > 0 : p.stock > 0
                            return (
                              <span
                                key={sz}
                                style={{
                                  padding: '2px 7px',
                                  borderRadius: 6,
                                  fontSize: 12,
                                  border: '1px solid var(--line-strong)',
                                  opacity: inStock ? 1 : 0.4,
                                  textDecoration: inStock ? 'none' : 'line-through',
                                }}
                              >
                                {sz}
                              </span>
                            )
                          })}
                        </div>
                        <span className="muted num" style={{ fontSize: 12 }}>Tổng kho: {p.stock} sp</span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td><strong>Đánh giá</strong></td>
                    {items.map((p) => (
                      <td key={p.id}>
                        {(p.reviewCount ?? 0) > 0 ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13 }}>
                            <Star size={13} fill="#B49A70" color="#B49A70" />
                            <strong className="num">{(p.ratingAvg ?? 0).toFixed(1)}</strong>
                            <span className="muted">({p.reviewCount})</span>
                          </span>
                        ) : (
                          <span className="muted" style={{ fontSize: 12.5 }}>Chưa có đánh giá</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td />
                    {items.map((p) => (
                      <td key={p.id}>
                        <Link
                          to={`/product/${p.slug}`}
                          onClick={() => setCompareOpen(false)}
                          className="btn-lux sm full"
                        >
                          Xem chi tiết <ArrowUpRight size={14} />
                        </Link>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
