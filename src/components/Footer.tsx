import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { useStore } from '../context/StoreContext'

export function Footer() {
  const { products } = useStore()
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <div className="footer-brand-row">
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 19L11.5 5H15L7.5 19H4Z" fill="#F5F2EC" />
                <path d="M12.5 19L16.5 11.5L20 19H12.5Z" fill="#C5AE87" />
              </svg>
              <span className="footer-brand-word">NOIRÉ</span>
              <span className="footer-brand-tag">EST 2026</span>
            </div>
            <p className="footer-desc">
              Thời trang nam may đo đương đại — tôn vinh cấu trúc phom dáng sắc nét, chất liệu tự nhiên và phong thái tối giản bền vững.
            </p>
            <Link to="/contact" className="footer-cta-pill">
              Đặt lịch thử đồ riêng
              <span className="footer-cta-disc" aria-hidden="true">
                <ArrowUpRight size={13} />
              </span>
            </Link>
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
              <Link to="/about">Câu chuyện Atelier</Link>
              <Link to="/contact">Đặt lịch may đo riêng</Link>
              <Link to="/track-order">Tra cứu đơn hàng</Link>
              <Link to="/account">Tài khoản &amp; Lịch sử đơn</Link>
              <Link to="/wishlist">Danh sách yêu thích</Link>
              <Link to="/cart">Giỏ hàng &amp; Ưu đãi</Link>
            </div>
          </div>

          <div>
            <h4 className="footer-head">Cửa hàng</h4>
            <div className="footer-store-list">
              <div>
                <strong>TP. Quảng Ngãi</strong>
                <span>128 Quang Trung, P. Lê Hồng Phong, TP. Quảng Ngãi</span>
              </div>
              <div>
                <strong>Giờ mở cửa</strong>
                <span>08:30 – 21:00 (Tất cả các ngày)</span>
              </div>
              <div>
                <strong>Liên hệ</strong>
                <span>0255 382 8686 · lienhe@noire-atelier.vn</span>
              </div>
            </div>
          </div>
        </div>

        <div className="footer-wordmark-band" aria-hidden="true">
          NOIRÉ ATELIER
        </div>

        <div className="footer-bottom">
          <span>© 2026 NOIRÉ — Men&apos;s Atelier. Bảo lưu mọi quyền.</span>
          <div className="footer-legal-links">
            <Link to="/policy/privacy">Chính sách bảo mật</Link>
            <Link to="/policy/returns">Đổi trả 30 ngày</Link>
            <Link to="/policy/terms">Điều khoản dịch vụ</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
