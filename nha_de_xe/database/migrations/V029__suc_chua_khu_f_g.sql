/* =====================================================================
   V029: SỨC CHỨA KHU Ô TÔ F VÀ G (V028 để lại vì chưa có số)
   - F 10, G 15. Tách khỏi V028 vì máy đã chạy V028 sẽ không điền lại lần hai.
   - Chỉ điền khu còn 0 và chỉ điền MỘT lần (đánh dấu 'v029_da_dat_suc_chua_f_g' trong cau_hinh):
     Admin sửa ở trang Quản lý bãi (kể cả sửa về 0) thì lần chạy sau không ghi đè.
   Chạy lại nhiều lần vẫn an toàn. db-init.sh tự chạy sau nha-xe.sql.
   ===================================================================== */
USE NhaXeThongMinh;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET XACT_ABORT ON;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.cau_hinh WHERE khoa = 'v029_da_dat_suc_chua_f_g')
BEGIN
    BEGIN TRAN;
    UPDATE kv SET suc_chua = k.suc_chua
    FROM dbo.khu_vuc kv
    JOIN dbo.loai_xe lx ON lx.id = kv.loai_xe_id AND lx.ten = 'O_TO'
    JOIN (VALUES ('F', 10), ('G', 15)) AS k (ma, suc_chua) ON k.ma = kv.ma_so_do
    WHERE kv.suc_chua = 0;

    INSERT dbo.cau_hinh (khoa, gia_tri, mo_ta)
    VALUES ('v029_da_dat_suc_chua_f_g', N'1', N'V029 đã điền sức chứa khu ô tô F, G (Admin sửa lại được, chạy lại không ghi đè)');
    COMMIT;
END
GO

PRINT N'V029 sức chứa khu ô tô F, G: xong';
GO
