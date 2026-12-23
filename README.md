# NOIRÉ — Men's Atelier

Website thương mại điện tử thời trang nam cao cấp full-stack (**React + TypeScript + Vite** & **Express + SQLite**).

## Tính năng chính

- **Giao diện Editorial 2026**: Bảng màu Đen than (`#111111`), Trắng ngà (`#F5F2EC`), Vàng Champagne (`#B49A70`); phông chữ `Space Grotesk`, `Plus Jakarta Sans` và `Playfair Display`.
- **64 sản phẩm quần áo nam thực tế trong SQLite** chia thành 6 danh mục (10–11 mẫu/danh mục):
  - Áo tay ngắn (`short-sleeve`)
  - Áo tay dài (`long-sleeve`)
  - Áo khoác (`outerwear`)
  - Quần đùi (`shorts`)
  - Quần dài (`trousers`)
  - Suit & Vest (`suits`)
- **Đổi màu sản phẩm chuẩn xác**: Chọn chấm màu trực tiếp trên thẻ sản phẩm hoặc trang chi tiết để chuyển đúng ảnh biến thể màu.
- **Trang Bộ sưu tập mới (`/collections`) riêng biệt**: Lookbook & Campaign với 3 capsule mùa 2026 và Editorial Spotlight, tách biệt hoàn toàn với trang Cửa hàng (`/shop`) có bộ lọc & phân trang.
- **Thanh toán đa phương thức có VietQR thật**:
  - **VietQR (MB Bank / Napas)**: Tự động tạo mã QR theo đúng số tiền và mã đơn, đếm ngược 15 phút, sao chép 1 chạm và xác thực thanh toán qua API (`POST /api/orders/:id/verify-payment`) xuất biên lai điện tử.
  - **Thẻ Visa / Mastercard / JCB**: Xem trước thẻ trực quan theo thời gian thực.
  - **COD**: Chọn khung giờ giao nhận và gói hộp quà miễn phí.
- **Backend thật 100%**: Express REST API, cơ sở dữ liệu SQLite (`node:sqlite`, tự động khởi tạo & seed dữ liệu ở lần chạy đầu), xác thực JWT + `bcryptjs`, upload ảnh thật với `multer`, cùng trang quản trị Admin (`/admin`).

## Yêu cầu hệ thống

- **Node.js v22.5+** (khuyến nghị **Node.js v24+** để dùng `node:sqlite` tích hợp sẵn).

## Cài đặt & Chạy dự án

```bash
npm install
npm run dev
```

- **Frontend (Vite)**: http://localhost:5174
- **Backend API (Express + SQLite)**: http://localhost:4000

## Tài khoản mẫu (tự động tạo khi khởi chạy)

- **Admin**: `admin@noire-atelier.vn` / `Admin@2026`
- **Khách hàng VIP**: `nam.nguyen@gmail.com` / `Noire@2026`
- **Nhân viên**: `stylist@noire-atelier.vn` / `Staff@2026`
- **Mã giảm giá**: `NOIRE10` (10%), `ATELIER500` (500.000₫), `VIP20` (20%)
