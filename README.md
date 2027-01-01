# Quản Lý Bãi Xe Thông Minh (Nhà Xe Thông Minh)

Hệ thống quản lý bãi đỗ xe thông minh tích hợp **AI nhận diện biển số Việt Nam**, **AI phát hiện ô đỗ trống**, cập nhật trạng thái **thời gian thực (SignalR)**, hỗ trợ đa nền tảng gồm **Web App** (Quản trị viên, Bảo vệ, Người dùng) và **Mobile App** (iOS / Android).

---

## 1. Tổng quan

Dự án giải quyết bài toán vận hành bãi gửi xe hiện đại: tự động hóa kiểm soát xe ra/vào cổng bằng camera AI, quản lý đăng ký xe và gói gửi xe theo tháng/kỳ, chia sẻ xe trong nhóm gia đình, theo dõi chỗ trống theo khu vực và hỗ trợ người dùng tìm vị trí xe nhanh chóng.

---

## 2. Tính năng chính

### 2.1. Người gửi xe (`USER` - Web & Mobile App)

\- **Tài khoản và bảo mật**: Đăng ký, đăng nhập (giới hạn 1 phiên thiết bị), quên mật khẩu qua email, đổi mật khẩu.  
\- **Quản lý xe**: Đăng ký xe kèm ảnh giấy đăng ký xe (cà vẹt), bật/tắt chia sẻ xe, xóa xe an toàn.  
\- **Gói gửi chỗ và thanh toán**: Mua gói gửi xe theo loại xe (QR thanh toán), nhắc hạn tự động, kiểm tra và thanh toán phí quá hạn.  
\- **Nhóm gia đình**: Tạo nhóm, mời thành viên bằng mã mời, duyệt thành viên để dùng chung xe và xác nhận lấy xe.  
\- **Kiểm soát ra/vào an toàn**: Nhận thông báo đẩy / SignalR xác nhận khi xe ra cổng, xem lịch sử ra/vào, chủ động báo mất xe / báo sai lượt gửi kèm ảnh đối chứng.  
\- **Tìm xe và sơ đồ bãi**: Xem sơ đồ chỗ trống theo khu/ô, nhận chỉ dẫn khu khi vào bãi, tìm vị trí xe hiện tại.

### 2.2. Nhân viên bảo vệ (`BAO_VE` - Web App)

\- Tài khoản nội bộ do Admin cấp, bắt buộc đổi mật khẩu ở lần đăng nhập đầu tiên.  
\- **Màn hình giám sát bảo vệ**: Theo dõi trực tiếp lưu lượng xe theo từng khu, danh sách xe chưa định vị và nguồn hình camera theo quyền đọc tối thiểu.

### 2.3. Quản trị viên (`ADMIN` - Web App)

\- **Quản lý tài khoản và phân quyền**: Xem, chỉnh sửa, khóa/mở khóa tài khoản người dùng; tạo tài khoản nhân viên bảo vệ.  
\- **Duyệt xe và quản lý gói/giá**: Duyệt hồ sơ đăng ký xe, điều chỉnh giá gói, bật/tắt trạng thái mở bán gói.  
\- **Vận hành cổng và Camera AI**:  
&nbsp;&nbsp;\- Giám sát camera cổng vào/ra, xác nhận thủ công khi AI có độ tin cậy thấp, xuất bộ dữ liệu ảnh biển số đã hiệu chỉnh (ZIP) phục vụ huấn luyện lại AI.  
&nbsp;&nbsp;\- Giám sát camera lối vào khu và camera ô đỗ (vẽ đa giác vùng ô đỗ cho AI quét ô trống).  
\- **Cấu hình bãi xe**: Quản lý khu vực, sức chứa, ô đỗ, lối đi và camera.  
\- **Xử lý cảnh báo và báo cáo**: Tiếp nhận cảnh báo nghi mất xe, xem báo cáo thống kê doanh thu, lượt ra/vào và hiệu quả nhận diện AI.

---

## 3. Mô hình AI (`nha_de_xe/models/`)

Hệ thống sử dụng 3 mô hình định dạng **ONNX** chạy trực tiếp qua ONNX Runtime:

| Tệp mô hình | Mô tả | Đầu vào |
|---|---|---|
| `model_a_yolov8n.onnx` | **YOLOv8n** phát hiện vùng biển số xe (`bien_so`) | `1×3×640×640` |
| `paddleocr_rec_bien_so.onnx` | **PaddleOCR PP-OCRv5** fine-tune nhận diện biển số Việt Nam (1 dòng và 2 dòng) | `1×3×48×W` |
| `dict_bien_so.txt` | Từ điển 36 ký tự biển số (0-9, A-Z bỏ W, Đ) cho giải mã CTC | - |
| `pklot_yolov8n.onnx` | **YOLOv8n** phân loại ô đỗ (`space-empty` / `space-occupied`) huấn luyện trên PKLot | `1×3×416×416` |

> Chi tiết pipeline xử lý ảnh và kết quả đánh giá xem tại [`nha_de_xe/models/README.md`](nha_de_xe/models/README.md).

---

## 4. Kiến trúc hệ thống

Hệ thống được thiết kế theo kiến trúc **Modular Monolith** (10 module độc lập, tách tầng Clean Architecture, giao tiếp qua `Contracts` và sự kiện miền):

1. **TaiKhoan** - Xác thực JWT, phân quyền (`ADMIN`, `BAO_VE`, `USER`), quản lý phiên và mã đẩy.
2. **GoiCho** - Quản lý xe, duyệt xe, gói gửi chỗ, thanh toán và phí quá hạn.
3. **NhomGiaDinh** - Nhóm dùng chung xe và phân quyền thành viên.
4. **AiBienSo** - Nhận diện biển số (YOLOv8n + PaddleOCR).
5. **CongRaVao** - Quản lý lượt gửi, sự kiện cổng, xác nhận xe ra/vào.
6. **ThongBao** - Hộp thư thông báo, SignalR realtime và Push Notification.
7. **BaiXe** - Cấu hình khu vực, sức chứa, ô đỗ, đa giác camera và đồ thị lối đi.
8. **TimXe** - Chỉ dẫn khu, giữ suất, định vị xe theo khu và quét ô trống định kỳ.
9. **BaoCao** - Tổng hợp doanh thu, lưu lượng gửi xe và thống kê AI.
10. **AiOTrong** - Phân loại trạng thái ô đỗ (YOLOv8n PKLot).

> Xem sơ đồ kiến trúc và luồng nghiệp vụ từng module tại [`nha_de_xe/docs/kien-truc-module.md`](nha_de_xe/docs/kien-truc-module.md).

---

## 5. Công nghệ sử dụng

\- **Web Frontend**: React 18, TypeScript, Vite, React Router v6, `@microsoft/signalr`, `qrcode`, Vitest  
\- **Mobile App**: React Native, Expo (Expo Router), TypeScript, `@microsoft/signalr`, `expo-notifications`, `expo-secure-store`, `expo-image-picker`, Jest  
\- **AI / Computer Vision**: YOLOv8n, PaddleOCR PP-OCRv5, ONNX Runtime  
\- **Backend và hạ tầng (theo thiết kế hệ thống)**: ASP.NET Core 10 (Modular Monolith), SQL Server, SignalR, Docker, go2rtc (RTSP/WebRTC), Mailpit/SMTP

---

## 6. Cấu trúc thư mục

```text
Quan_li_bai_xe_thong_minh/
├── App mobile/                     # Ứng dụng di động (React Native + Expo Router)
│   ├── app/                        # Màn hình điều hướng ((auth), (tabs), mua-goi, xac-nhan-ra, ...)
│   ├── assets/                     # Icon, splash screen, sơ đồ bãi
│   ├── src/
│   │   ├── modules/                # Các module nghiệp vụ phía mobile
│   │   └── shared/                 # API client, UI dùng chung, tiện ích
│   ├── .env.example                # Mẫu cấu hình địa chỉ API (LAN IP)
│   └── package.json
├── nha_de_xe/
│   ├── docs/                       # Tài liệu kiến trúc, phân quyền, báo cáo, sơ đồ, video demo
│   ├── frontend/                   # Ứng dụng Web (React + TypeScript + Vite)
│   │   └── src/
│   │       ├── app/                # Routing, Layout, Context, DI Container
│   │       ├── modules/            # 8 module giao diện (bai-xe, bao-cao, cong-ra-vao, ...)
│   │       └── shared/             # HTTP client, components, models, utils
│   ├── models/                     # Mô hình AI ONNX (YOLOv8n, PaddleOCR, PKLot)
│   └── .env.example                # Mẫu biến môi trường triển khai hệ thống
└── README.md
```

---

## 7. Hướng dẫn cài đặt và chạy dự án

### 7.1. Yêu cầu môi trường

\- **Node.js** `>= 20.x` và **npm**  
\- **Backend API** của hệ thống đang chạy (mặc định cổng `8080`, tham khảo cấu hình tại [`nha_de_xe/.env.example`](nha_de_xe/.env.example))  
\- **Expo Go** (hoặc Android Studio / Xcode) để chạy ứng dụng di động

### 7.2. Chạy Web Frontend (`nha_de_xe/frontend`)

```bash
cd nha_de_xe/frontend
npm install
npm run dev
```

Các lệnh hữu ích khác:

```bash
npm run build     # Kiểm tra TypeScript và build production
npm run preview   # Xem trước bản build
npm run test      # Chạy unit test bằng Vitest
```

### 7.3. Chạy Mobile App (`App mobile`)

1. Tạo file `.env` từ file mẫu:
   ```bash
   cd "App mobile"
   cp .env.example .env
   ```
2. Mở file `.env` và điền địa chỉ IP LAN của máy đang chạy Backend API (**không dùng `localhost` hoặc `127.0.0.1`** khi test trên điện thoại thật):
   ```env
   EXPO_PUBLIC_API_URL=http://192.168.x.x:8080
   ```
3. Cài đặt thư viện và khởi chạy Expo:
   ```bash
   npm install
   npx expo start --clear
   ```
   \- Nhấn `a` để mở trên Android Emulator, `i` để mở trên iOS Simulator, hoặc quét mã QR bằng **Expo Go**.

Các lệnh kiểm thử và kiểm tra kiểu dữ liệu:

```bash
npm run typecheck   # Kiểm tra TypeScript
npm run test        # Chạy test bằng Jest
```

---

## 8. Tài liệu trong dự án

\- [Kiến trúc Modular Monolith và luồng nghiệp vụ](nha_de_xe/docs/kien-truc-module.md)  
\- [Tài khoản và phân quyền nhân viên bảo vệ](nha_de_xe/docs/TAI-KHOAN-VA-PHAN-QUYEN-BAO-VE.md)  
\- [Danh sách cập nhật chức năng](nha_de_xe/docs/Cap-nhat-chuc-nang-theo-danh-sach.md)  
\- [Tài liệu mô hình AI ONNX](nha_de_xe/models/README.md)

---


## 9. Giấy phép

Dự án phục vụ mục đích học tập và nghiên cứu đồ án.
