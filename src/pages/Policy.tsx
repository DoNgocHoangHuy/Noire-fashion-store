import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { NotFound } from './NotFound'

const POLICIES: Record<string, { title: string; subtitle: string; sections: { heading: string; body: string }[] }> = {
  privacy: {
    title: 'Chính sách bảo mật',
    subtitle: 'Cam kết bảo vệ thông tin cá nhân và giao dịch của khách hàng tại NOIRÉ Men’s Atelier.',
    sections: [
      {
        heading: '1. Dữ liệu chúng tôi thu thập',
        body: 'NOIRÉ chỉ thu thập các thông tin cần thiết để xử lý đơn hàng và chăm sóc khách hàng gồm họ tên, số điện thoại, địa chỉ giao nhận và email. Mật khẩu tài khoản được mã hoá một chiều bằng chuẩn bcrypt.',
      },
      {
        heading: '2. Quyền riêng tư đơn hàng',
        body: 'Lịch sử đơn hàng của thành viên được gắn chặt theo tài khoản đã xác thực. Khách mua hàng không đăng nhập có thể tra cứu riêng qua mã đơn hàng kết hợp số điện thoại/email đặt hàng.',
      },
      {
        heading: '3. Cam kết không chia sẻ dữ liệu',
        body: 'Thông tin của bạn chỉ được sử dụng cho mục đích giao nhận và hỗ trợ sau bán hàng, tuyệt đối không bán hoặc chia sẻ cho bên thứ ba ngoài đơn vị vận chuyển.',
      },
    ],
  },
  returns: {
    title: 'Chính sách đổi trả 30 ngày',
    subtitle: 'Hỗ trợ đổi kích cỡ, chỉnh phom miễn phí và hoàn trả minh bạch trong vòng 30 ngày.',
    sections: [
      {
        heading: '1. Điều kiện đổi trả',
        body: 'Sản phẩm còn nguyên tem mác, chưa qua giặt tẩy và còn hoá đơn/mã đơn hàng trong vòng 30 ngày kể từ ngày nhận hàng.',
      },
      {
        heading: '2. Chỉnh sửa phom dáng miễn phí',
        body: 'Mọi sản phẩm quần âu, áo sơ mi, áo khoác và bộ suit mua tại NOIRÉ đều được hỗ trợ lên gấu, bóp eo hoặc chỉnh tay áo miễn phí tại cửa hàng 128 Quang Trung, TP. Quảng Ngãi.',
      },
      {
        heading: '3. Thời gian xử lý',
        body: 'Yêu cầu đổi size tận nhà tại nội thành được xử lý trong 24–48 giờ. Hoàn tiền cho đơn thanh toán trước được thực hiện trong 3–5 ngày làm việc.',
      },
    ],
  },
  terms: {
    title: 'Điều khoản dịch vụ',
    subtitle: 'Quy định chung khi mua sắm và sử dụng dịch vụ trực tuyến tại NOIRÉ Men’s Atelier.',
    sections: [
      {
        heading: '1. Xác nhận đơn hàng & Tồn kho',
        body: 'Số lượng tồn kho được kiểm tra ngay tại thời điểm đặt hàng. Khi đơn hàng bị huỷ, hệ thống tự động hoàn trả số lượng về kho.',
      },
      {
        heading: '2. Vận chuyển & Thanh toán',
        body: 'Miễn phí vận chuyển toàn quốc cho mọi đơn hàng từ 2.000.000₫. Với đơn hàng dưới 2.000.000₫, phí vận chuyển đồng giá 45.000₫.',
      },
      {
        heading: '3. Liên hệ hỗ trợ',
        body: 'Mọi thắc mắc về đơn hàng hoặc dịch vụ may đo vui lòng gọi 0255 382 8686 (08:30 – 21:00) hoặc email lienhe@noire-atelier.vn.',
      },
    ],
  },
}

export function Policy() {
  const { type } = useParams()
  const doc = type ? POLICIES[type] : undefined

  useEffect(() => {
    if (doc) document.title = `${doc.title} | NOIRÉ`
  }, [doc])

  if (!doc) return <NotFound />

  return (
    <div className="page-offset" style={{ paddingBottom: 88 }}>
      <div className="container" style={{ maxWidth: 820 }}>
        <div className="sub-hero">
          <span className="eyebrow">Chính sách khách hàng</span>
          <h1>{doc.title}</h1>
          <p className="muted" style={{ margin: 0 }}>{doc.subtitle}</p>
        </div>

        <div className="panel-box" style={{ display: 'grid', gap: 24 }}>
          {doc.sections.map((s) => (
            <section key={s.heading}>
              <h2 className="serif" style={{ fontSize: 21, margin: '0 0 8px' }}>{s.heading}</h2>
              <p className="muted" style={{ margin: 0, lineHeight: 1.8 }}>{s.body}</p>
            </section>
          ))}
          <div style={{ paddingTop: 12, borderTop: '1px solid var(--line)', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Link to="/shop" className="btn-lux sm">Tiếp tục mua sắm</Link>
            <Link to="/contact" className="btn-lux outline sm">Liên hệ tư vấn</Link>
          </div>
        </div>
      </div>
    </div>
  )
}
