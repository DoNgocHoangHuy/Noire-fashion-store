# NOIRÉ — Men's Atelier

Website thương mại điện tử thời trang nam full-stack (**React + TypeScript + Vite** & **Express + SQLite**).

## Tính năng chính

- **Giao diện Editorial**: Bảng màu Đen than (`#111111`), Trắng ngà (`#F5F2EC`), Vàng Champagne (`#B49A70`); phông chữ `Space Grotesk`, `Plus Jakarta Sans` và `Playfair Display`.
- **64 sản phẩm quần áo nam trong SQLite** chia thành 6 danh mục:
  - Áo tay ngắn (`short-sleeve`)
  - Áo tay dài (`long-sleeve`)
  - Áo khoác (`outerwear`)
  - Quần đùi (`shorts`)
  - Quần dài (`trousers`)
  - Suit & Vest (`suits`)
- **Trang Bộ sưu tập mới (`/collections`) riêng biệt** tách khỏi trang Cửa hàng (`/shop`) có bộ lọc và phân trang.
- **Thanh toán đa phương thức (chế độ thử nghiệm Sandbox / cấu hình VietQR qua biến môi trường)**:
  - Chuyển khoản QR (hiệu lực 15 phút, giữ phiên khi tải lại trang)
  - Thẻ Visa / Mastercard (chế độ mô phỏng demo)
  - COD (chọn khung giờ giao và đóng hộp quà)
- **Backend Express + SQLite (`node:sqlite`)**: Xác thực JWT, mật khẩu băm `bcryptjs`, giới hạn số lần thử xác thực, tải ảnh bằng `multer`, trang tra cứu đơn khách vãng lai và bảng quản trị `/admin`.

## Yêu cầu hệ thống

- **Node.js v22.5+** (khuyến nghị **Node.js v24+** để dùng `node:sqlite` tích hợp sẵn).

## Cấu hình biến môi trường

Sao chép tệp `.env.example` thành `.env` (không commit `.env`) và đặt mật khẩu cho các tài khoản mẫu:

```bash
cp .env.example .env
```

Các biến hỗ trợ trong `.env`:
- `SEED_ADMIN_PASSWORD`: mật khẩu cho tài khoản quản trị (`admin@noire-atelier.vn`)
- `SEED_STAFF_PASSWORD`: mật khẩu cho tài khoản nhân viên (`stylist@noire-atelier.vn`)
- `SEED_CUSTOMER_PASSWORD`: mật khẩu cho tài khoản khách mẫu (`nam.nguyen@gmail.com`)
- `JWT_SECRET`: khóa ký JWT (nếu để trống ở môi trường phát triển, server sẽ tự sinh vào `server/data/.jwt_secret`)

> Nếu không khai báo `SEED_*_PASSWORD` trong `.env` ở môi trường phát triển, server sẽ tự sinh mật khẩu ngẫu nhiên và in một lần duy nhất ra console khi khởi chạy.

## Cài đặt & Chạy dự án

```bash
npm install
npm run dev
```

- **Frontend (Vite)**: http://localhost:5174
- **Backend API (Express + SQLite)**: http://localhost:4000
- **Mã giảm giá mẫu**: `NOIRE10` (10%), `ATELIER500` (500.000₫), `VIP20` (20%)
