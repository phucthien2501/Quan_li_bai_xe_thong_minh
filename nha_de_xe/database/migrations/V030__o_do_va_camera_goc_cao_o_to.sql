/* =====================================================================
   V030: KHU Ô TÔ DÙNG CAMERA GÓC CAO, ĐẾM CHỖ THEO TỪNG Ô
   Xe máy giữ nguyên camera đọc biển ở lối vào / lối ra khu. Ô tô: cổng vào giữ luôn một ô, camera góc cao phân loại từng ô.
   1. Nguồn vị trí mới 'CAMERA_O' (luot_gui.vi_tri_nguon, vi_tri_xe.nguon). Ràng buộc tạo ở V004 (V004 tạo lại nó mỗi lần chạy),
      ở đây chỉ kiểm tra lại cho database nào còn ràng buộc cũ.
   2. Tạo ô còn thiếu cho 17 khu ô tô A–Q theo suc_chua: mã C01, C02..., 10 ô một hàng, trạng thái TRONG. MỘT lần (cờ 'v030_da_tao_o_o_to').
      Khu đã đủ ô (A, B có sẵn 4 ô) thì không thêm. Về sau Admin tăng số chỗ của khu thì API tự tạo thêm ô.
   3. Tắt camera đọc biển KHU_VAO / KHU_RA của khu ô tô: tắt, KHÔNG xoá. MỘT lần (cờ 'v030_da_tat_camera_bien_o_to'),
      Admin bật lại được ở trang Quản lý bãi.
   4. Khung ô mẫu của Khu A, B (nha-xe.sql) vẽ theo điểm ảnh 1280x720, không phải tỉ lệ 0..1 nên không dùng được: bỏ khung,
      Admin vẽ lại ở trang Camera ô đỗ. Khung Admin đã vẽ (tỉ lệ 0..1) giữ nguyên.
   Chạy lại nhiều lần vẫn an toàn. db-init.sh tự chạy sau nha-xe.sql.
   ===================================================================== */
USE NhaXeThongMinh;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET XACT_ABORT ON;
GO

/* 1. Nguồn CAMERA_O */
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_lg_vi_tri_nguon' AND definition NOT LIKE '%CAMERA_O%')
BEGIN
    ALTER TABLE dbo.luot_gui DROP CONSTRAINT CK_lg_vi_tri_nguon;
    ALTER TABLE dbo.luot_gui ADD CONSTRAINT CK_lg_vi_tri_nguon
        CHECK (vi_tri_nguon IS NULL OR vi_tri_nguon IN ('QUET', 'CAMERA_KHU', 'CAMERA_O', 'NGUOI_DUNG', 'ADMIN'));
END
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_vtx_nguon' AND definition NOT LIKE '%CAMERA_O%')
BEGIN
    ALTER TABLE dbo.vi_tri_xe DROP CONSTRAINT CK_vtx_nguon;
    ALTER TABLE dbo.vi_tri_xe ADD CONSTRAINT CK_vtx_nguon
        CHECK (nguon IN ('QUET', 'CAMERA_KHU', 'CAMERA_O', 'NGUOI_DUNG', 'ADMIN'));
END
GO

/* 2. Ô của các khu ô tô */
IF NOT EXISTS (SELECT 1 FROM dbo.cau_hinh WHERE khoa = 'v030_da_tao_o_o_to')
BEGIN
    BEGIN TRAN;

    DECLARE @moi TABLE (khu_id INT, ma_o VARCHAR(10), so INT, PRIMARY KEY (khu_id, so));
    ;WITH so AS (
        SELECT TOP (200) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS n FROM sys.all_objects
    ), khu AS (
        SELECT kv.id, kv.ma_so_do,
               CASE WHEN kv.suc_chua > 200 THEN 200 ELSE kv.suc_chua END
                 - (SELECT COUNT(*) FROM dbo.o_do o WHERE o.khu_vuc_id = kv.id) AS thieu
        FROM dbo.khu_vuc kv
        JOIN dbo.loai_xe lx ON lx.id = kv.loai_xe_id AND lx.ten = 'O_TO'
        WHERE kv.ma_so_do LIKE '[A-Q]'
    ), ung_vien AS (
        SELECT k.id, k.thieu, s.n, CONCAT(k.ma_so_do, FORMAT(s.n, '00')) AS ma_o,
               ROW_NUMBER() OVER (PARTITION BY k.id ORDER BY s.n) AS thu_tu
        FROM khu k CROSS JOIN so s
        WHERE k.thieu > 0
          AND NOT EXISTS (SELECT 1 FROM dbo.o_do o WHERE o.ma_o = CONCAT(k.ma_so_do, FORMAT(s.n, '00'))
                                                      OR o.ma_qr = CONCAT('QR-', k.ma_so_do, FORMAT(s.n, '00')))
    )
    INSERT @moi (khu_id, ma_o, so) SELECT id, ma_o, n FROM ung_vien WHERE thu_tu <= thieu;

    -- Chỗ (hàng, cột) đã có ô khác thì để trống vị trí: sơ đồ tự xếp xuống dưới
    INSERT dbo.o_do (khu_vuc_id, ma_o, ma_qr, hang, cot)
    SELECT m.khu_id, m.ma_o, 'QR-' + m.ma_o,
           CASE WHEN x.id IS NULL THEN (m.so - 1) / 10 + 1 END,
           CASE WHEN x.id IS NULL THEN (m.so - 1) % 10 + 1 END
    FROM @moi m
    LEFT JOIN dbo.o_do x ON x.khu_vuc_id = m.khu_id AND x.hang = (m.so - 1) / 10 + 1 AND x.cot = (m.so - 1) % 10 + 1;

    INSERT dbo.trang_thai_o (o_do_id, trang_thai, nguon, cap_nhat_luc)
    SELECT o.id, 'TRONG', 'ADMIN', SYSDATETIME()
    FROM dbo.o_do o JOIN @moi m ON m.ma_o = o.ma_o
    WHERE NOT EXISTS (SELECT 1 FROM dbo.trang_thai_o t WHERE t.o_do_id = o.id);

    INSERT dbo.cau_hinh (khoa, gia_tri, mo_ta)
    VALUES ('v030_da_tao_o_o_to', N'1', N'V030 đã tạo ô cho các khu ô tô A–Q theo số chỗ (Admin thêm / xoá ô được, chạy lại không tạo lại)');
    COMMIT;
END
GO

/* 3. Tắt camera đọc biển ở khu ô tô */
IF NOT EXISTS (SELECT 1 FROM dbo.cau_hinh WHERE khoa = 'v030_da_tat_camera_bien_o_to')
BEGIN
    BEGIN TRAN;
    UPDATE c SET dang_bat = 0
    FROM dbo.camera c
    JOIN dbo.khu_vuc kv ON kv.id = c.khu_vuc_id
    JOIN dbo.loai_xe lx ON lx.id = kv.loai_xe_id AND lx.ten = 'O_TO'
    WHERE c.vai_tro IN ('KHU_VAO', 'KHU_RA', 'LOI_VAO_KHU');
    INSERT dbo.cau_hinh (khoa, gia_tri, mo_ta)
    VALUES ('v030_da_tat_camera_bien_o_to', N'1', N'V030 đã tắt camera đọc biển ở khu ô tô (dùng camera góc cao; Admin bật lại được)');
    COMMIT;
END
GO

/* 4. Khung mẫu theo điểm ảnh của Khu A, B */
UPDATE dbo.o_do SET vung_tren_anh = NULL
WHERE vung_tren_anh IS NOT NULL
  AND EXISTS (SELECT 1 FROM OPENJSON(vung_tren_anh) d CROSS APPLY OPENJSON(d.value) v WHERE TRY_CAST(v.value AS FLOAT) > 1.5);
GO

PRINT N'V030 ô đỗ và camera góc cao cho khu ô tô: xong';
GO
