import { Link } from 'react-router-dom'
import { useStore } from '../context/StoreContext'

export function Footer() {
  const { products } = useStore()
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <div className="brand-mark" style={{ alignItems: 'flex-start', marginBottom: 18 }}>
              <span className="brand-mark-main" style={{ paddingLeft: 0, color: '#ffffff' }}>NOIRÉ</span>
              <span className="brand-mark-sub">Men&apos;s Atelier</span>
            </div>
            <p style={{ maxWidth: 340, fontSize: 13.5, lineHeight: 1.75, margin: '0 0 18px' }}>
              Thương hiệu thời trang nam đương đại tôn vinh chất liệu tự nhiên và đường cắt chuẩn mực vượt thời gian.
            </p>
            <div className="eyebrow" style={{ color: 'var(--champagne)' }}>Điện thoại: 0255 382 8686 · 08:30 – 21:00</div>
          </div>

          <div>
            <h4 className="footer-head">Khám phá</h4>
            <div className="footer-links">
              <Link to="/shop">Tất cả {products.length > 0 ? `${products.length} ` : ''}mẫu quần áo</Link>
              <Link to="/collections">Bộ sưu tập mới</Link>
              <Link to="/shop?category=short-sleeve">Áo tay ngắn</Link>
              <Link to="/shop?category=long-sleeve">Áo tay dài</Link>
              <Link to="/shop?category=outerwear">Áo khoác</Link>
              <Link to="/shop?category=shorts">Quần đùi</Link>
              <Link to="/shop?category=trousers">Quần dài</Link>
              <Link to="/shop?category=suits">Suit &amp; Vest</Link>
            </div>
          </div>

          <div>
            <h4 className="footer-head">Dịch vụ khách hàng</h4>
            <div className="footer-links">
              <Link to="/about">Câu chuyện thương hiệu</Link>
              <Link to="/contact">Đặt lịch may đo riêng</Link>
              <Link to="/track-order">Tra cứu đơn hàng</Link>
              <Link to="/account">Tài khoản &amp; Lịch sử đơn</Link>
              <Link to="/wishlist">Danh sách yêu thích</Link>
              <Link to="/cart">Giỏ hàng &amp; Ưu đãi</Link>
            </div>
          </div>

          <div>
            <h4 className="footer-head">Cửa hàng</h4>
            <div style={{ display: 'grid', gap: 14, fontSize: 13 }}>
              <div>
                <strong style={{ color: '#fff', display: 'block', marginBottom: 2 }}>TP. Quảng Ngãi</strong>
                128 Quang Trung, P. Lê Hồng Phong, TP. Quảng Ngãi
              </div>
              <div>
                <strong style={{ color: '#fff', display: 'block', marginBottom: 2 }}>Giờ mở cửa</strong>
                08:30 – 21:00 (Tất cả các ngày)
              </div>
              <div>
                <strong style={{ color: '#fff', display: 'block', marginBottom: 2 }}>Email</strong>
                lienhe@noire-atelier.vn
              </div>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© 2026 NOIRÉ — Men&apos;s Atelier. Bảo lưu mọi quyền.</span>
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
            <Link to="/policy/privacy">Chính sách bảo mật</Link>
            <Link to="/policy/returns">Đổi trả 30 ngày</Link>
            <Link to="/policy/terms">Điều khoản dịch vụ</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
