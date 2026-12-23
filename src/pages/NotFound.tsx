import { Link } from 'react-router-dom'

export function NotFound() {
  return (
    <div className="page-offset" style={{ paddingBottom: 88 }}>
      <div className="container" style={{ maxWidth: 540, textAlign: 'center', paddingTop: 48 }}>
        <div className="panel-box" style={{ padding: '56px 32px' }}>
          <span className="eyebrow">Lỗi 404</span>
          <h1 className="serif" style={{ fontSize: 40, margin: '10px 0 12px' }}>Không tìm thấy trang</h1>
          <p className="muted" style={{ marginBottom: 26 }}>
            Đường dẫn bạn truy cập không tồn tại hoặc đã được di chuyển.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
            <Link to="/" className="btn-lux">Về trang chủ</Link>
            <Link to="/shop" className="btn-lux outline">Xem cửa hàng</Link>
          </div>
        </div>
      </div>
    </div>
  )
}
