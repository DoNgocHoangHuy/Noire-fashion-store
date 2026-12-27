import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Camera, CheckCircle2, Star, Trash2, X } from 'lucide-react'
import { apiRequest, uploadReviewImage } from '../api'
import { useStore } from '../context/StoreContext'
import type { ProductReviewsResponse } from '../types'

function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }} aria-label={`${value} trên 5 sao`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={size}
          fill={n <= Math.round(value) ? '#B49A70' : 'none'}
          color={n <= Math.round(value) ? '#B49A70' : '#c8c3b8'}
          strokeWidth={1.7}
        />
      ))}
    </span>
  )
}

export function ProductReviews({
  productId,
  productSlug,
  onSummaryChange,
}: {
  productId: string
  productSlug: string
  onSummaryChange?: (avg: number, count: number) => void
}) {
  const { currentUser, notify } = useStore()
  const [data, setData] = useState<ProductReviewsResponse | null>(null)
  const [loading, setLoading] = useState(true)

  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)

  const loadReviews = useCallback(async () => {
    setLoading(true)
    try {
      const res = await apiRequest<ProductReviewsResponse>(`/api/products/${encodeURIComponent(productId)}/reviews`)
      setData(res)
      onSummaryChange?.(res.summary.average, res.summary.count)
      if (res.myReview) {
        setRating(res.myReview.rating)
        setComment(res.myReview.comment)
        setPhotos(res.myReview.photos)
      } else {
        setRating(5)
        setComment('')
        setPhotos([])
      }
    } catch {
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [productId, onSummaryChange])

  useEffect(() => {
    void loadReviews()
  }, [loadReviews, currentUser?.id])

  async function handlePhotoUpload(files: FileList | null) {
    if (!files || files.length === 0) return
    const remaining = Math.max(0, 3 - photos.length)
    if (remaining === 0) {
      notify('Mỗi đánh giá chỉ đính kèm tối đa 3 ảnh thực tế.', 'error')
      return
    }
    setUploading(true)
    try {
      const chosen = Array.from(files).slice(0, remaining)
      const uploaded: string[] = []
      for (const f of chosen) {
        const url = await uploadReviewImage(f)
        uploaded.push(url)
      }
      setPhotos((prev) => [...prev, ...uploaded].slice(0, 3))
      notify('Đã tải ảnh đánh giá thực tế.', 'gold')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể tải ảnh đánh giá.', 'error')
    } finally {
      setUploading(false)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (comment.trim().length < 5) {
      notify('Vui lòng chia sẻ cảm nhận tối thiểu 5 ký tự.', 'error')
      return
    }
    setSubmitting(true)
    try {
      await apiRequest(`/api/products/${encodeURIComponent(productId)}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment: comment.trim(), photos }),
      })
      notify(data?.myReview ? 'Đã cập nhật đánh giá của bạn.' : 'Cảm ơn bạn đã gửi đánh giá xác thực!', 'gold')
      await loadReviews()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể gửi đánh giá.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const summary = data?.summary ?? { average: 0, count: 0, distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } }

  return (
    <section id="product-reviews" style={{ marginTop: 72, paddingTop: 52, borderTop: '1px solid var(--line)' }}>
      <div className="section-head" style={{ marginBottom: 28 }}>
        <div>
          <span className="eyebrow">Đánh giá xác thực · Verified Buyer</span>
          <h2 className="section-title" style={{ marginTop: 4 }}>Cảm nhận từ khách đã mua</h2>
        </div>
        {summary.count > 0 && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
            <Stars value={summary.average} size={16} />
            <strong className="num" style={{ fontSize: 18 }}>{summary.average.toFixed(1)}</strong>
            <span className="muted" style={{ fontSize: 13 }}>({summary.count} đánh giá)</span>
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 28, alignItems: 'start' }}>
        {/* Left: Rating Breakdown & Verified Buyer Form */}
        <div className="panel-box" style={{ display: 'grid', gap: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, paddingBottom: 18, borderBottom: '1px solid var(--line)' }}>
            <div style={{ textAlign: 'center', minWidth: 82 }}>
              <div className="serif num" style={{ fontSize: 40, lineHeight: 1, fontWeight: 500 }}>
                {summary.count > 0 ? summary.average.toFixed(1) : '—'}
              </div>
              <div style={{ marginTop: 6 }}>
                <Stars value={summary.average} size={13} />
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                {summary.count} đánh giá
              </div>
            </div>

            <div style={{ flex: 1, display: 'grid', gap: 5 }}>
              {[5, 4, 3, 2, 1].map((star) => {
                const c = summary.distribution[star] ?? 0
                const pct = summary.count > 0 ? Math.round((c / summary.count) * 100) : 0
                return (
                  <div key={star} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                    <span className="num" style={{ minWidth: 22 }}>{star}★</span>
                    <div style={{ flex: 1, height: 6, borderRadius: 999, background: 'rgba(17,17,17,0.08)', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: '#B49A70', borderRadius: 999 }} />
                    </div>
                    <span className="muted num" style={{ minWidth: 24, textAlign: 'right' }}>{c}</span>
                  </div>
                )
              })}
            </div>
          </div>

          {!currentUser ? (
            <div style={{ display: 'grid', gap: 12 }}>
              <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.65 }}>
                Chỉ khách hàng đã mua và nhận thành công sản phẩm này mới có thể gửi đánh giá kèm ảnh thực tế.
              </p>
              <Link to={`/account?redirect=${encodeURIComponent(`/product/${productSlug}`)}`} className="btn-lux outline sm">
                Đăng nhập để đánh giá
              </Link>
            </div>
          ) : !data?.canReview ? (
            <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--ivory-soft)', border: '1px solid var(--line)', fontSize: 13, color: 'var(--stone)', lineHeight: 1.6 }}>
              Tài khoản của bạn chưa có đơn hàng <strong>Hoàn thành</strong> cho thiết kế này. Sau khi nhận hàng, bạn sẽ mở khoá quyền viết đánh giá và tải ảnh thực tế.
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'grid', gap: 14 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <strong style={{ fontSize: 14 }}>
                    {data.myReview ? 'Cập nhật đánh giá của bạn' : 'Viết đánh giá của bạn'}
                  </strong>
                  {data.purchasedVariant && (
                    <span className="muted" style={{ fontSize: 12 }}>Đã mua: {data.purchasedVariant}</span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6 }} role="radiogroup" aria-label="Chọn số sao">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      aria-label={`${n} sao`}
                      style={{
                        border: '1px solid var(--line)',
                        background: n <= rating ? 'rgba(180,154,112,0.14)' : 'var(--white)',
                        borderRadius: 8,
                        padding: '6px 9px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                      }}
                    >
                      <Star size={16} fill={n <= rating ? '#B49A70' : 'none'} color={n <= rating ? '#B49A70' : '#9c968c'} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="field-lux" style={{ marginBottom: 0 }}>
                <label htmlFor="review-comment">Cảm nhận về phom dáng, chất liệu *</label>
                <textarea
                  id="review-comment"
                  rows={3}
                  required
                  minLength={5}
                  maxLength={1200}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Chia sẻ trải nghiệm thực tế về chất vải, độ đứng phom và kích cỡ…"
                />
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
                  <span className="muted" style={{ fontSize: 12.5 }}>Ảnh chụp thực tế (tối đa 3 ảnh)</span>
                  <label className="btn-lux outline sm" style={{ cursor: photos.length >= 3 || uploading ? 'not-allowed' : 'pointer', opacity: photos.length >= 3 ? 0.5 : 1 }}>
                    <Camera size={13} /> {uploading ? 'Đang tải…' : 'Thêm ảnh thật'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      disabled={photos.length >= 3 || uploading}
                      style={{ display: 'none' }}
                      onChange={(e) => void handlePhotoUpload(e.target.files)}
                    />
                  </label>
                </div>
                {photos.length > 0 && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {photos.map((url) => (
                      <div key={url} style={{ position: 'relative', width: 68, height: 68 }}>
                        <img src={url} alt="Ảnh đánh giá" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 8, border: '1px solid var(--line)' }} />
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((x) => x !== url))}
                          aria-label="Gỡ ảnh"
                          style={{
                            position: 'absolute',
                            top: -6,
                            right: -6,
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            border: 0,
                            background: '#111',
                            color: '#fff',
                            cursor: 'pointer',
                            display: 'grid',
                            placeItems: 'center',
                          }}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button type="submit" className="btn-lux sm" disabled={submitting}>
                {submitting ? 'Đang gửi…' : data.myReview ? 'Lưu chỉnh sửa đánh giá' : 'Gửi đánh giá xác thực'}
              </button>
            </form>
          )}
        </div>

        {/* Right: Verified Reviews Feed */}
        <div style={{ display: 'grid', gap: 14 }}>
          {loading ? (
            <div className="panel-box muted" style={{ textAlign: 'center', padding: 36 }}>Đang tải đánh giá…</div>
          ) : !data || data.reviews.length === 0 ? (
            <div className="panel-box muted" style={{ textAlign: 'center', padding: '44px 24px', lineHeight: 1.7 }}>
              Chưa có đánh giá nào cho thiết kế này. Khách hàng sau khi nhận đơn thành công có thể để lại đánh giá kèm ảnh thực tế.
            </div>
          ) : (
            data.reviews.map((rev) => (
              <article key={rev.id} className="panel-box" style={{ padding: '20px 22px', display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 15 }}>{rev.authorName}</strong>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 11.5,
                          color: '#166534',
                          background: 'rgba(22,101,52,0.08)',
                          padding: '2px 8px',
                          borderRadius: 999,
                          fontWeight: 500,
                        }}
                      >
                        <CheckCircle2 size={12} /> Đã mua hàng
                      </span>
                    </div>
                    {rev.purchasedVariant && (
                      <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>Phân loại: {rev.purchasedVariant}</div>
                    )}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <Stars value={rev.rating} size={13} />
                    <div className="muted num" style={{ fontSize: 11.5, marginTop: 2 }}>
                      {new Date(rev.updatedAt).toLocaleDateString('vi-VN')}
                    </div>
                  </div>
                </div>

                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7, color: 'var(--charcoal)' }}>{rev.comment}</p>

                {rev.photos.length > 0 && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                    {rev.photos.map((url, idx) => (
                      <button
                        key={url + idx}
                        type="button"
                        onClick={() => setLightboxUrl(url)}
                        style={{ padding: 0, border: '1px solid var(--line)', borderRadius: 8, overflow: 'hidden', width: 76, height: 76, cursor: 'zoom-in', background: 'transparent' }}
                        aria-label="Xem ảnh đánh giá lớn"
                      >
                        <img src={url} alt={`Ảnh thực tế ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
                      </button>
                    ))}
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      </div>

      {lightboxUrl && (
        <div className="drawer-backdrop modal-center" onClick={() => setLightboxUrl(null)}>
          <div style={{ position: 'relative', maxWidth: 'min(820px, 92vw)', maxHeight: '88vh' }} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="icon-action"
              onClick={() => setLightboxUrl(null)}
              aria-label="Đóng ảnh"
              style={{ position: 'absolute', top: 10, right: 10, background: 'rgba(17,17,17,0.8)', color: '#fff' }}
            >
              <X size={18} />
            </button>
            <img src={lightboxUrl} alt="Ảnh đánh giá khách hàng" style={{ maxWidth: '100%', maxHeight: '86vh', borderRadius: 12, objectFit: 'contain' }} />
          </div>
        </div>
      )}
    </section>
  )
}
