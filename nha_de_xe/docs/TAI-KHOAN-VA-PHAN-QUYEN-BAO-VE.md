# Tài khoản và phân quyền nhân viên bảo vệ

## 1. Phạm vi

Vai trò `BAO_VE` là tài khoản nội bộ do `ADMIN` tạo. Tài khoản tạo **theo khu trực**, không theo số điện thoại và email của nhân viên. Đăng nhập bằng tên của khu (ví dụ `KhuR`, không phân biệt hoa thường) và mật khẩu tạm, sau đó bắt buộc đổi mật khẩu ở lần đăng nhập đầu tiên. Tài khoản này không phải `USER`, không phải `ADMIN` và không được dùng các API quản lý hoặc nghiệp vụ dành riêng cho hai vai trò đó.

## 2. Luồng tạo tài khoản

1. Admin mở **Hệ thống → Tài khoản**.
2. Chọn **Chỗ trực** trong khung **Tạo tài khoản bảo vệ**: một cổng, một khu, hoặc **Giám sát toàn bãi (chỉ xem)**.
3. Frontend gọi `POST /api/admin/tai-khoan/bao-ve` với đúng một trong `{ khuId }`, `{ cong: "VAO" | "RA" }`, `{ toanBai: true }`. Thiếu hoặc thừa thì bị từ chối.
4. `AdminTaiKhoanController.TaoBaoVe` kiểm tra khu có thật rồi gọi `TaoTaiKhoanBaoVeUseCase.ThucHienAsync`.
5. Use case sinh tên đăng nhập từ mã khu (`KhuR`, `KhuS`, `KhuB1`, `KhuB2`), cổng (`CongVao`, `CongRa`) hoặc `ToanBai`; chỗ đã có tài khoản thì thêm số (`KhuRMay2`, `CongVaoMay2`). Hai tầng hầm là hai khu riêng (V036), mỗi khu có số chỗ, camera và tài khoản riêng. Sau đó use case tạo mật khẩu tạm ngẫu nhiên, băm BCrypt và tạo `TaiKhoan` vai trò `BAO_VE` kèm `khu_truc_id` hoặc `cong_truc`.
6. Repository lưu tài khoản; mật khẩu tạm chỉ trả về cho Admin một lần để chuyển cho nhân viên qua kênh an toàn.

Tài khoản theo khu không có email nên không tự lấy lại mật khẩu: Admin bấm **Mật khẩu tạm**. Đổi khu trực thì xoá (hoặc khoá) tài khoản cũ và tạo tài khoản cho khu mới. Tài khoản bảo vệ tạo bằng số điện thoại trước đây vẫn đăng nhập được và là tài khoản giám sát toàn bãi (chỉ xem).

Vì nhiều người dùng chung một tài khoản khu, nhật ký chỉ biết việc làm ở khu nào, không biết nhân viên nào.

Public registration `POST /api/auth/dang-ky` vẫn chỉ tạo `USER`; client không thể tự gửi vai trò để nâng quyền thành `BAO_VE` hoặc `ADMIN`.

## 3. Luồng đăng nhập và bắt buộc đổi mật khẩu

1. Nhân viên nhập tên đăng nhập của khu và mật khẩu tại `/dang-nhap`.
2. `DangNhapUseCase` kiểm tra BCrypt và tạo JWT có claim `role=BAO_VE`; tài khoản trực một khu có thêm claim `khu`, trực cổng có claim `cong`.
3. Vì mật khẩu khởi tạo là mật khẩu tạm, JWT có thêm claim `pdmk=1` và kết quả đăng nhập có `phaiDoiMatKhau=true`.
4. Frontend điều hướng đến `/tram-khu` (trực một khu), `/tram-cong` (trực cổng) hoặc `/bao-ve` (giám sát toàn bãi); guard route hiển thị `DoiMatKhauBatBuocPage` thay cho màn hình giám sát.
5. Backend chỉ cho phép nhóm endpoint xác thực/đổi mật khẩu và xem thông tin tài khoản trong thời gian này; các API nghiệp vụ khác bị trả `403 PHAI_DOI_MAT_KHAU`.
6. Sau khi đổi mật khẩu, phiên cũ bị đóng. Nhân viên đăng nhập lại và được đưa đến màn hình của mình.

## 4. Quyền API

| Phạm vi | Vai trò được phép | Ghi chú |
|---|---|---|
| `POST /api/admin/tai-khoan/bao-ve` | `ADMIN` | Tạo tài khoản bảo vệ |
| `GET /api/bao-ve/bai/cau-hinh` | `ADMIN`, `BAO_VE` | Đọc danh sách khu/camera ở dạng DTO tối thiểu |
| `GET /api/bao-ve/bai/so-do` | `ADMIN`, `BAO_VE` | Đọc số xe theo khu và xe chưa định vị |
| `/api/admin/cong/...` (xe vào / ra, ảnh đối chứng, mở barrier tay) | `ADMIN`, `BAO_VE` | Việc trực cổng. Mở tay bắt buộc lý do, nhật ký lưu id người mở |
| `/api/admin/tim-xe/camera/...`, `/api/admin/tim-xe/chi-dan/...` | `ADMIN`, `BAO_VE` | Camera khu, chỉ dẫn khu. Gán / gỡ khu bằng tay (`gan-khu`) vẫn chỉ `ADMIN` |
| `GET /api/admin/camera-o/khu/{id}`, `POST .../nhan-dien` | `ADMIN`, `BAO_VE` | Camera góc cao khu ô tô tự quét ô trống / có xe. Vẽ khung ô (`PUT .../vung`) vẫn chỉ `ADMIN` |
| `POST /api/admin/ai-bien-so/du-lieu-huan-luyen` | `ADMIN`, `BAO_VE` | Lưu mẫu khi sửa biển AI đọc sai. Xuất dữ liệu vẫn chỉ `ADMIN` |
| `PUT/DELETE /api/bao-ve/khung-hinh/{khoa}` | tài khoản khu | Máy khu ô tô gửi hình camera góc cao, hoặc báo đã tắt. Chỉ khu mình trực |
| `GET /api/bao-ve/khung-hinh` | `ADMIN`, giám sát toàn bãi | Hình mới nhất của các khu ô tô |
| `GET /api/so-xe-khu` | `ADMIN`, `USER`, `BAO_VE` | Số xe / chỗ còn từng khu |
| Các API quản lý còn lại (`/api/admin/...`) | `ADMIN` | Bảo vệ không có quyền quản trị |
| API khách (`/api/xe`, `/api/tim-xe`, `/api/ra-vao`, mua gói...; nhóm gia đình đang tắt) | `USER` và endpoint có ghi `ADMIN,USER` | `BAO_VE` bị từ chối |
| `GET/PUT /api/tai-khoan/toi` | Mọi tài khoản đã đăng nhập | Nhân viên được xem và cập nhật thông tin cá nhân theo quy tắc chung |
| `/api/auth/mat-khau`, `/api/auth/dang-xuat` | Mọi tài khoản đã đăng nhập | Dùng cho đổi mật khẩu và đăng xuất |

Bảng trên là quyền theo vai trò. Bộ lọc `ChanNgoaiKhuTruc` ở máy chủ thu hẹp tiếp theo chỗ trực:

- **Giám sát toàn bãi**: chỉ xem. Mọi lời gọi ghi (cho xe vào, mở barie, camera đọc biển...) bị trả `403 CHI_XEM`, trừ đăng xuất và đổi mật khẩu.
- **Trực cổng** (`CongVao`, `CongRa`): chỉ API có `[ChoBaoVeCong]` của đúng cổng đó (`403 NGOAI_CONG_TRUC`). Xe vào và chỉ dẫn khu là của cổng vào; xe ra và mở barie tay là của cổng ra.
- **Trực một khu**: như dưới đây.

Với tài khoản trực một khu, mặc định mọi API bị chặn (`403 NGOAI_KHU_TRUC`), chỉ mở API có `[ChoBaoVeKhu]`:

- Camera đọc biển và camera ô đỗ của đúng khu đó.
- `GET /api/so-xe-khu`, `GET /api/bao-ve/bai/cau-hinh`: chỉ trả khu của mình.
- Đăng xuất, đổi mật khẩu, xem tài khoản của mình.

Controller `BaoVeBaiXeController` chỉ có các action GET. DTO giám sát chỉ trả thông tin phục vụ trực bãi; không trả ID chủ xe, khoản nợ hay thông tin gói.

## 5. Điều hướng Frontend

- Tài khoản trực một khu chỉ có một màn hình `/tram-khu`, không menu, không chọn khu. Khu xe máy: camera **Xe vào** và **Xe ra** quét cùng lúc; AI chưa chắc biển thì hiện biển gợi ý để bấm chọn, camera vẫn quét tiếp. Khu ô tô: camera góc cao của khu. Trình duyệt nhớ camera đã chọn, mở lại trang là tự quét.
- Mỗi khung camera của khu có nút **Tắt camera** riêng (xe vào, xe ra; khu ô tô có một camera góc cao). Tắt là ngắt hẳn camera trên máy đó, tải lại trang vẫn tắt; **Mở camera** mở lại đúng camera cũ. Khi tắt, xe qua khung đó không được tự ghi, bảo vệ gõ tay biển số. Đây không phải bật / tắt camera ở Quản lý bãi (việc của Admin).
- Tài khoản cổng chỉ có một màn hình `/tram-cong` của cổng mình, cũng tự mở camera lần trước và có nút **Tắt camera**.
- Tài khoản giám sát vào `/bao-ve`: xem mục 10.
- Cổng ra của bảo vệ hiện danh sách **Cần xử lý** (hết 60 giây, nghi mất, chờ trả phí), vì bảo vệ không có hộp thư thông báo như Admin.
- Người dùng bấm **Không phải tôi**: xe chuyển ngay sang nghi mất, máy cổng ra hiện **KHÔNG PHẢI CHỦ XE** và ngừng quét để giữ xe. Quét lại không tạo yêu cầu xác nhận mới; chỉ bảo vệ mở barie tay được, bắt buộc ghi lý do.
- **Chỉ chủ xe** nhận yêu cầu xe ra (nhóm gia đình đang tắt). Chủ xe thấy **ảnh vừa chụp ở cổng ra** rồi bấm **Cho xe ra** hoặc **Không phải tôi, giữ xe lại**. Bảo vệ gõ tay khi camera đang mở thì khung hình cũng được gửi kèm; không có camera thì app ghi rõ là không có ảnh.
- **Tôi bấm nhầm** (chủ xe, trong 60 giây, mỗi lượt gửi một lần): gỡ nghi mất nhưng barie không tự mở. Máy cổng ra quét lại, hoặc bảo vệ bấm **Hỏi lại chủ xe ngay**, rồi chủ xe trả lời lần nữa. Bảo vệ đã mở tay trước thì nút này không còn tác dụng. Cột `yeu_cau_xac_nhan.rut_lai_luc` (V035).
- **Đã giữ xe, đưa về bãi** (bảo vệ cổng ra, ở thẻ đỏ hoặc mục Cần xử lý): ghi giờ vào `luot_gui.giu_xe_luc` (V037), ghi nhật ký cổng kèm tài khoản bấm, báo chủ xe, rồi camera quét xe tiếp theo. Bảo vệ dắt xe vào khu còn chỗ, camera khu ghi nhận khu mới. Xe vẫn nghi mất nên không ai lấy ra được.
- **Xe đã an toàn, bỏ nghi mất** (chỉ chủ xe, chỉ sau khi bảo vệ đã giữ xe, không giới hạn thời gian): xe trở lại Đang gửi, barie không mở, lần lấy xe sau vẫn hỏi chủ xe. Bảo vệ và Admin không bỏ thay được; chủ xe không dùng được app thì bảo vệ kiểm tra giấy tờ rồi mở barie tay kèm lý do.
- Bật lại nhóm gia đình: đặt `TinhNang__NhomGiaDinh=true` cho API và `BAT_NHOM_GIA_DINH = true` trong `shared/tinhNang.ts` của web và app mobile. Dữ liệu nhóm cũ vẫn còn trong database.
- `/bao-ve/...`, `/bao-ve/tai-khoan` và `/bao-ve/doi-mat-khau` chỉ cho role `BAO_VE`.
- Mọi trang `/admin/...` chỉ cho `ADMIN`. Cổng vào, cổng ra, camera khu chỉ có ở tài khoản bảo vệ; Admin xem lượt và ảnh đối chứng ở **Báo mất xe**, xuất dữ liệu AI ở **Báo cáo**. API trực cổng vẫn nhận `ADMIN` để dự phòng.
- Màn hình giám sát (`/bao-ve`) chỉ có ở tài khoản bảo vệ; Admin không có mục này trong menu.
- Tại màn hình bảo vệ có nút **Tài khoản bảo vệ**; từ trang tài khoản có nút quay lại **Màn hình giám sát**. Trang đổi mật khẩu quay lại trang tài khoản.

Route guard ở React chỉ cải thiện trải nghiệm điều hướng; phân quyền thực sự được kiểm tra ở Backend bằng JWT `[Authorize(Roles = ...)]`.

## 6. Camera khu: xe máy và ô tô làm khác nhau

| | Khu xe máy | Khu ô tô |
|---|---|---|
| Camera | Hai camera ở lối vào / lối ra khu, đọc biển số | Một camera góc cao nhìn cả dãy ô, không đọc biển |
| Số chỗ còn | Sức chứa − số xe camera đã ghi − suất đang giữ | Số ô mô hình thấy trống − ô đang giữ |
| Biết xe của ai | Từ biển số | Từ ô cổng vào đã giữ cho xe đó (suy ra, người dùng sửa được) |

Luồng ô tô:

1. Cổng vào đọc biển, chọn khu và giữ luôn một ô (5 phút), màn hình cổng và app báo mã ô, ví dụ `J05`.
2. Trang **Camera ô đỗ ô tô** chụp 2 giây một ảnh. Ô chỉ đổi trạng thái khi mô hình thấy cùng một kết quả mới **3 lần liên tiếp** (khoảng 6 giây).
3. Ô đang giữ có xe: ghi xe đỗ ở ô đó. Ô khác trong khu có xe: hệ thống đoán xe được giữ sớm nhất đã đỗ nhầm và báo người dùng; bấm đúng ô trên sơ đồ khu để sửa.
4. Ô trống lại: xe được gỡ khỏi khu, app hiện đường ra cổng.

Tự tìm ô (không cần vẽ tay): mở camera của khu là chạy.

1. Mô hình ô đỗ tự train (`models/o_do_obb.onnx`) khoanh ô trống và ô có xe, khung nghiêng theo ô. Chỗ nào được khoanh 5 lần quét liên tiếp (khoảng 10 giây) thì gán cho một ô chưa có vị trí của khu, kể cả ô đang trống. Xe chạy ngang không tính.
2. Từ đó cũng mô hình này xem từng ô đã nhớ là trống hay có xe; đổi trạng thái khi thấy 3 lần liên tiếp.
3. Ô camera chưa thấy thì chưa có vị trí và vẫn tính là trống, nên số chỗ còn = số chỗ của khu trừ số ô đang có xe.

Giới hạn: camera không đọc được mã sơn trên nền nên mã ô gán theo thứ tự tìm thấy, có thể khác vạch sơn (số chỗ vẫn đúng); muốn đúng mã thì Admin vẽ tay. Mỗi camera chỉ nên nhìn một khu: thấy xe đỗ ngoài số ô của khu thì màn hình cảnh báo. Chỗ mô hình khoanh nhầm lâu có thể bị nhớ nhầm thành ô.

Sửa tay (Admin, khi cần): **Camera ô đỗ** → tải một ảnh chụp từ chính camera đó → **Tự tìm ô** hoặc vẽ khung từng ô → Lưu. Ô đã có vị trí thì camera không ghi đè. Camera xê dịch: **Bỏ hết vị trí** → Lưu, camera tìm lại.

Thử mô hình: Admin → **Camera ô đỗ** → **Thử ảnh / video** (`POST /api/admin/camera-o/tim` và `/thu`, chỉ `ADMIN`). Ảnh: khoanh ngay mọi ô trống (xanh) và ô có xe (đỏ). Video: chạy như camera thật, quét 2 giây một khung hình, nhớ ô sau 5 lần thấy, đổi màu sau 3 lần thấy khác; trình duyệt chỉ gửi từng khung hình, không tải video lên. Bấm vào khung AI đoán sai để đếm tỉ lệ đúng. Không gắn với khu nào, không lưu ảnh, không đổi số chỗ. Máy khu ô tô cũng mở được file ảnh thay cho camera, nhưng chế độ đó cập nhật ô thật như khi quét.

Số ô theo số chỗ: tăng số chỗ của khu ô tô ở **Quản lý bãi** thì ô còn thiếu được tạo thêm; giảm thì ô thừa không bị xoá, số chỗ còn tính theo số nhỏ hơn.

Giới hạn: mỗi khu một camera góc cao; trang chỉ quét khu đang mở (nhiều khu thì mở nhiều tab); khu không có ai quét thì số xe chỉ đổi khi người dùng tự báo; hai xe vào cùng lúc đỗ đổi ô cho nhau thì hệ thống ghi nhầm tới khi một người sửa.

## 7. Migration

`database/migrations/V026__vai_tro_bao_ve.sql` mở rộng CHECK constraint của `dbo.tai_khoan.vai_tro` để chấp nhận `ADMIN`, `USER`, `BAO_VE`. Migration có thể chạy lại an toàn. `database/nha-xe.sql` cũng được cập nhật cho database tạo mới.

Với database Docker đã tồn tại, giữ nguyên volume và chạy migration bằng:

```cmd
docker compose up -d sqlserver
docker compose run --rm db-init
docker compose up -d --build
```

Không đặt `RESET_DB=1` và không chạy `docker compose down -v` vì sẽ xóa dữ liệu hiện có.

`V030__o_do_va_camera_goc_cao_o_to.sql`: tạo ô cho các khu ô tô theo số chỗ, tắt (không xoá) camera đọc biển ở khu ô tô, thêm nguồn vị trí `CAMERA_O`. Chạy lại an toàn.

`V031__tai_khoan_bao_ve_theo_khu.sql`: thêm `ten_dang_nhap`, `khu_truc_id` cho `tai_khoan`, cho phép `sdt` trống (vẫn không trùng). Không sửa tài khoản cũ. Chạy lại an toàn.

## 8. Kiểm thử bổ sung

- Tạo tài khoản bảo vệ có role `BAO_VE`, mật khẩu BCrypt và cờ bắt buộc đổi mật khẩu.
- Tên đăng nhập sinh theo khu, khu đã có tài khoản thì thêm số.
- Tài khoản khu không gọi được API của khu khác, của cổng và giám sát (`ChanNgoaiKhuTrucTests`).
- Đăng nhập bằng mật khẩu tạm trả về `BAO_VE` + `PhaiDoiMatKhau=true`; sau khi đổi mật khẩu, đăng nhập mới không còn cờ này.
- Đăng ký công khai vẫn chỉ tạo `USER`.
- Admin có thể khóa/mở khóa tài khoản bảo vệ.
- Kiểm tra role trên controller tạo tài khoản, API màn hình bảo vệ; kiểm tra danh sách đầy đủ các API bảo vệ gọi được (`VaiTroBaoVe_ChiGoiDuocGiamSatVaTrucCong`).

## 9. Các giới hạn chưa thuộc phạm vi này

Vai trò và phân quyền tài khoản đã được tách. Việc này không tự tạo luồng video camera vật lý: cấu hình camera thật, RTSP gateway (WebRTC/HLS/MJPEG), xác thực stream và xử lý AI đồng thời nhiều camera vẫn là công việc riêng. Màn hình bảo vệ đang dùng nguồn hình đã cấu hình và API đọc số liệu/khu trong bãi.

## Xoá tài khoản (V032)

Admin bấm **Xoá** ở Quản lý tài khoản (`DELETE /api/admin/tai-khoan/{id}`). Không xoá được tài khoản Admin và tài khoản của chính mình.

| Tình huống | Kết quả |
| --- | --- |
| Có xe trong bãi hoặc xe còn gói | Từ chối (`TAI_KHOAN_CON_XE`), nêu biển số, chưa thay đổi gì |
| Không có lịch sử | Xoá hẳn khỏi bảng `tai_khoan` |
| Có lịch sử gửi xe, thanh toán hoặc xử lý sự kiện cổng | Giữ dòng với trạng thái `DA_XOA`, bỏ tên, số điện thoại, email và mật khẩu; lịch sử và doanh thu không đổi |

Xe đã đăng ký của tài khoản bị xoá mềm (biển số đăng ký lại được). Nhóm do tài khoản làm chủ bị giải tán. Số điện thoại, email, tên đăng nhập dùng lại được ngay; người đang đăng nhập bị đăng xuất. Không khôi phục được, muốn chặn tạm thời thì dùng **Khoá**.

`V032__xoa_tai_khoan.sql` chỉ thêm trạng thái `DA_XOA` vào ràng buộc, không sửa dữ liệu. Chạy lại an toàn.

`V033__ten_dang_nhap_khu_viet_lien.sql` đổi tên đăng nhập kiểu cũ (`khu-r` thành `KhuR`, `khu-ham` thành `KhuB1`, `toan-bai` thành `ToanBai`), giữ nguyên mật khẩu. Gõ tên cũ vẫn đăng nhập được, trừ `khu-ham`. Chạy lại an toàn.

`V036__tach_ham_b1_b2.sql` tách khu hầm chung thành Khu B1 và Khu B2, chia đôi số chỗ (80 thành 40 và 40). Xe đang gửi trong hầm lúc tách được tính vào B1 vì trước đó hệ thống không ghi xe ở tầng nào. Tài khoản `KhuB2` chuyển sang khu mới và phải đăng nhập lại. Chỉ chia một lần.

## 10. Giám sát tổng và hình từ máy trạm (V034)

Giám sát chỉ dùng camera **toàn khu**. Camera đọc biển ở cổng và ở lối vào / ra của khu xe máy không nằm trong giám sát.

**Khu xe máy (R, S, B1, B2):** camera toàn khu cắm vào chính máy đăng nhập tài khoản toàn bãi. Bấm khung của khu, chọn camera ở cột bên phải (hoặc file video để demo); lần sau tự mở lại. Máy ở khu xe máy chỉ có hai camera **Xe vào** và **Xe ra**. Trình duyệt chỉ cho dùng webcam khi mở trang bằng `http://localhost` hoặc HTTPS.

**Khu ô tô (A–Q):** dùng chính camera góc cao đang nhận diện ô ở máy của khu. Webcam cắm ở máy nào chỉ máy đó thấy, nên máy khu gửi hình về máy chủ:

1. Khi camera đang mở, trang `/tram-khu` gửi một khung JPEG nhỏ (cạnh dài 720 px) khoảng 2 giây một lần (`usePhatHinh`), kèm ô vừa đổi trạng thái. Tạm dừng quét vẫn có hình; bấm **Tắt camera** thì hình bị xoá.
2. API giữ đúng khung **mới nhất** của mỗi nguồn trong thư mục `khung-hinh` của volume `uploads` (`KhoKhungHinh`), vì API chạy 2 bản. Không lưu lịch sử hình, đây không phải đầu ghi.
3. `/bao-ve` hỏi mọi khung trong một lời gọi, khoảng 2 giây một lần.

Màn hình `/bao-ve` xếp mọi khu vừa khít một màn hình, không phải cuộn: R, S, B1, B2 và 17 khu ô tô là 21 khung, số cột tự tính theo màn hình. B1 và B2 là hai khu riêng, số chỗ trên mỗi khung là số của khu đó.

- Nút **Tất cả / Xe máy / Ô tô A–I / Ô tô J–Q** nằm trên đường dẫn (`?trang=`). Có nhiều màn hình thật thì mở nhiều cửa sổ, mỗi cửa sổ một trang. Các cửa sổ phải cùng một trình duyệt trên một máy, vì mỗi tài khoản chỉ có một phiên đăng nhập; máy giám sát thứ hai dùng tài khoản `ToanBaiMay2`. **Tự chuyển 10 giây** cho trường hợp chỉ có một màn hình nhỏ.
- Bấm một khung để phóng to, kèm danh sách xe của khu. Esc để đóng.
- Viền đỏ: mất tín hiệu quá 10 giây (sau 10 phút thì thôi báo), khu đầy. Viền vàng: người trực đã tắt camera. "Bấm để chọn camera": khu xe máy chưa chọn camera. "Chưa kết nối": máy khu ô tô chưa gửi hình.

`V034__tai_khoan_truc_cong.sql` thêm cột `tai_khoan.cong_truc`, không sửa tài khoản nào. Chạy lại an toàn. Sau khi cập nhật, tài khoản `ToanBai` không trực cổng được nữa: Admin phải tạo `CongVao` và `CongRa`.
