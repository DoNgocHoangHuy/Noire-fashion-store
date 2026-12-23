import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

export function About() {
  return (
    <div className="page-offset" style={{ paddingBottom: 88 }}>
      <div className="container">
        <div className="sub-hero">
          <span className="eyebrow">The Maison · About NOIRÉ</span>
          <h1>Nghệ thuật tối giản vượt thời gian</h1>
          <p className="muted" style={{ maxWidth: 640, margin: 0 }}>
            Ra đời từ tình yêu dành cho những thước vải tự nhiên thượng hạng và tinh thần may đo Ý, NOIRÉ — Men&apos;s Atelier
            kiến tạo tủ đồ tinh gọn nhưng đầy quyền lực cho người đàn ông hiện đại.
          </p>
        </div>

        <div className="editorial-grid" style={{ marginBottom: 68 }}>
          <div className="editorial-frame">
            <img src="/images/atelier-craft.jpg" alt="NOIRÉ Men's Atelier" />
          </div>
          <div style={{ display: 'grid', gap: 18 }}>
            <span className="eyebrow">Triết lý thiết kế</span>
            <h2 className="section-title" style={{ marginTop: 0 }}>Timeless. Refined. Essential.</h2>
            <p className="muted" style={{ lineHeight: 1.85 }}>
              Chúng tôi không chạy theo những xu hướng ngắn hạn. Mỗi chiếc áo măng tô cashmere, bộ tuxedo hay sơ mi Giza 87
              đều được phát triển trên tỷ lệ vàng của hình thể nam giới châu Á kết hợp phom vai mềm đặc trưng của vùng Napoli.
            </p>
            <p className="muted" style={{ lineHeight: 1.85 }}>
              Từng đường kim mũi chỉ, khuy xà cừ tự nhiên và lớp lót lụa Bemberg đều được hoàn thiện thủ công tại xưởng
              Atelier riêng ở trung tâm Quận 1, đảm bảo độ bền và sự thoải mái qua nhiều thập kỷ.
            </p>
            <div>
              <Link to="/shop" className="btn-lux">
                Khám phá bộ sưu tập <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </div>

        <div className="admin-kpi-grid">
          <div className="admin-kpi">
            <span>Nguồn vải Biella, Ý</span>
            <strong>100%</strong>
            <p className="muted" style={{ margin: '8px 0 0', fontSize: 13 }}>Len Virgin Super 130s, Cashmere &amp; Cotton Ai Cập</p>
          </div>
          <div className="admin-kpi">
            <span>Nghệ nhân may đo</span>
            <strong>18+</strong>
            <p className="muted" style={{ margin: '8px 0 0', fontSize: 13 }}>Kinh nghiệm trên 15 năm dựng phom Bespoke</p>
          </div>
          <div className="admin-kpi">
            <span>Khách hàng thân thiết</span>
            <strong>4.200+</strong>
            <p className="muted" style={{ margin: '8px 0 0', fontSize: 13 }}>Doanh nhân, kiến trúc sư &amp; nhà sáng tạo</p>
          </div>
          <div className="admin-kpi">
            <span>Bảo hành phom dáng</span>
            <strong>Trọn đời</strong>
            <p className="muted" style={{ margin: '8px 0 0', fontSize: 13 }}>Chỉnh sửa số đo &amp; chăm sóc hấp ủi tại Boutique</p>
          </div>
        </div>
      </div>
    </div>
  )
}
