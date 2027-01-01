# Nhà xe Thông minh tích hợp AI

Hệ thống quản lý bãi đỗ xe thông minh tích hợp AI (YOLOv8n + PaddleOCR) hỗ trợ nhận diện biển số tại cổng và lối vào khu, phát hiện ô đỗ ô tô trống, dẫn đường/tìm xe và xác nhận lấy xe theo thời gian thực trên Web và Mobile App.

---

## 1. Tính năng chính

\- **Người dùng (`USER` — Web & App)**: Đăng ký xe, mua/gia hạn gói & trả phí quá hạn (QR HMAC), dùng chung xe theo nhóm gia đình, chỉ đường vào khu / tìm xe, nhận cảnh báo và xác nhận xe ra trong 60 giây qua SignalR.<br>
\- **Bảo vệ (`BAO_VE` — Web)**: Màn hình giám sát trực bãi riêng biệt (`/bao-ve`), theo dõi camera, số xe từng khu và xe chưa định vị.<br>
\- **Quản trị viên (`ADMIN` — Web)**: Duyệt xe, cấu hình sơ đồ bãi & camera (RTSP/WebRTC qua `go2rtc`), quét AI ô trống, đối soát xe/báo mất xe, quản lý gói giá, tài khoản và xem báo cáo thống kê.

---

## 2. Công nghệ sử dụng

\- **Backend**: ASP.NET Core (.NET 10) theo kiến trúc Modular Monolith (9 module), EF Core, SignalR, JWT, BCrypt.<br>
\- **AI (ONNX Runtime trong .NET)**: YOLOv8n (tìm biển số), PaddleOCR PP-OCRv5 (đọc biển VN 1–2 dòng), YOLOv8n PKLot (nhận diện ô trống ô tô).<br>
\- **Web**: React 18, TypeScript, Vite, SignalR Client.<br>
\- **Mobile**: React Native, Expo SDK 58, TypeScript, Expo Router.<br>
\- **CSDL & Hạ tầng**: SQL Server 2022, Docker Compose, NGINX, `go2rtc`, Mailpit.

---

## 3. Cấu trúc thư mục

```text
Nha-xe-thong-minh/
├── nha_de_xe/      # Backend (.NET 10), Web (React), Models ONNX, Database SQL, Docker, Docs
└── App mobile/     # Ứng dụng di động cho người dùng (Expo / React Native)
```

---

## 4. Chạy nhanh

### 4.1. Chạy Backend + Web bằng Docker

```bash
cd nha_de_xe
cp .env.example .env   # Điền SA_PASSWORD, JWT_KEY, ADMIN_SDT, ADMIN_EMAIL, ADMIN_MAT_KHAU
docker compose up -d --build
```

\- **Web**: `http://localhost:8080`<br>
\- **Swagger**: `http://localhost:8080/swagger`<br>
\- **Mailpit (email thử nghiệm)**: `http://localhost:8025`

### 4.2. Chạy Mobile App (Expo Go — cùng mạng Wi-Fi)

1. Mở LAN trong `nha_de_xe/.env`: thêm `WEB_BIND=0.0.0.0` rồi chạy lại `docker compose up -d --build`.
2. Cấu hình và chạy app:
   ```bash
   cd "App mobile"
   cp .env.example .env   # Đổi EXPO_PUBLIC_API_URL=http://<IP-LAN-MAY-TINH>:8080
   npm install
   npx expo start --clear
   ```
   Quét mã QR bằng Expo Go (hỗ trợ SDK 58).

---

## 5. Tài liệu chi tiết

\- [Hướng dẫn Backend & Web](nha_de_xe/README.md)<br>
\- [Hướng dẫn Mobile App](App%20mobile/README.md)<br>
\- [Kiến trúc Modular Monolith](nha_de_xe/docs/kien-truc-module.md)<br>
\- [Chi tiết mô hình AI (ONNX)](nha_de_xe/models/README.md)
