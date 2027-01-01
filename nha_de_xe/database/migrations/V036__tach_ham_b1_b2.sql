/* =====================================================================
   V036: TÁCH HẦM XE MÁY B1/B2 THÀNH HAI KHU RIÊNG, CHIA ĐÔI SỐ CHỖ
   - Khu HAM đổi thành Khu B1 (giữ id, camera, lịch sử); thêm Khu B2 cùng loại xe, có camera lối vào và lối ra riêng.
   - Số chỗ chia đôi từ số đang có (80 thành 40 và 40; số lẻ thì B1 nhận phần dư). Admin sửa tiếp ở Quản lý bãi.
   - Tài khoản KhuB2, KhuB2May2... chuyển sang trực Khu B2 và phải đăng nhập lại (phiên cũ còn mang khu chung).
   - Xe đang gửi trong hầm trước khi tách: hệ thống chưa từng ghi xe ở tầng nào nên tính vào B1 cho tới khi xe ra,
     hoặc tới khi camera Khu B2 thấy xe.
   Chỉ chạy khi còn khu HAM (V009 không tạo lại khu này sau khi đã tách), nên số chỗ không bị chia thêm lần nữa.
   ===================================================================== */
USE NhaXeThongMinh;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET XACT_ABORT ON;
GO
DECLARE @b1 INT, @cho INT, @b2 INT;
SELECT @b1 = id, @cho = suc_chua FROM dbo.khu_vuc WHERE ma_so_do = 'HAM';

IF @b1 IS NOT NULL
BEGIN
    BEGIN TRAN;

    -- 1. Khu chung thành B1. Tên "Khu B1" đã có khu khác dùng thì giữ tên cũ, mã sơ đồ vẫn là B1
    UPDATE dbo.khu_vuc
    SET ma_so_do = 'B1', suc_chua = @cho - @cho / 2, toa_do_so_do = N'{"x":0.669,"y":0.54}',
        ten = CASE WHEN EXISTS (SELECT 1 FROM dbo.khu_vuc x WHERE x.ten = N'Khu B1' AND x.id <> @b1) THEN ten ELSE N'Khu B1' END
    WHERE id = @b1;

    -- 2. Khu B2
    INSERT dbo.khu_vuc (ten, loai_xe_id, toa_do_so_do, suc_chua, ma_so_do, dang_dung)
    SELECT CASE WHEN EXISTS (SELECT 1 FROM dbo.khu_vuc x WHERE x.ten = N'Khu B2') THEN N'Khu B2 (hầm xe máy)' ELSE N'Khu B2' END,
           loai_xe_id, N'{"x":0.669,"y":0.69}', @cho / 2, 'B2', dang_dung
    FROM dbo.khu_vuc WHERE id = @b1;
    SET @b2 = SCOPE_IDENTITY();

    -- 3. Camera: đổi tên hai camera cũ theo B1, thêm hai camera cho B2
    UPDATE c SET ten = REPLACE(c.ten, N'CAM-HAM-', N'CAM-B1-')
    FROM dbo.camera c
    WHERE c.khu_vuc_id = @b1 AND c.ten LIKE N'CAM-HAM-%'
      AND NOT EXISTS (SELECT 1 FROM dbo.camera x WHERE x.ten = REPLACE(c.ten, N'CAM-HAM-', N'CAM-B1-'));
    INSERT dbo.camera (khu_vuc_id, ten, nguon_anh, dang_bat, vai_tro)
    VALUES (@b2, N'CAM-B2-VAO', '/demo/camera/khu-vao.jpg', 1, 'KHU_VAO'),
           (@b2, N'CAM-B2-RA',  '/demo/camera/khu-ra.jpg',  1, 'KHU_RA');

    -- 4. Tài khoản bảo vệ tầng B2
    UPDATE dbo.tai_khoan SET khu_truc_id = @b2, phien_hien_tai = NULL
    WHERE vai_tro = 'BAO_VE' AND khu_truc_id = @b1 AND (ten_dang_nhap = 'KhuB2' OR ten_dang_nhap LIKE 'KhuB2May%');

    COMMIT;
    PRINT N'V036: đã tách hầm thành Khu B1 và Khu B2';
END
ELSE
    PRINT N'V036: hầm đã tách, bỏ qua';
GO
