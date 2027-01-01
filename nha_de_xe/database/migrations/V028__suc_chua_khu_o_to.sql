/* =====================================================================
   V028: SỨC CHỨA CÁC KHU Ô TÔ (V017 thêm khu với sức chứa 0 để Admin nhập)
   - C 4, D 2, E 6, H 2, I 5, J 20, K 15, L 5, M 3, N 6, O 8, P 2, Q 3. Khu F, G chưa có số nên giữ nguyên.
   - Chỉ điền khu còn 0 và chỉ điền MỘT lần (đánh dấu 'v028_da_dat_suc_chua_o_to' trong cau_hinh):
     Admin sửa ở trang Quản lý bãi (kể cả sửa về 0) thì lần chạy sau không ghi đè.
   - Không đổi loai_xe.suc_chua (tổng suất gói được bán): Admin đổi ở trang Gói & giá.
   Chạy lại nhiều lần vẫn an toàn. db-init.sh tự chạy sau nha-xe.sql.
   ===================================================================== */
USE NhaXeThongMinh;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET XACT_ABORT ON;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.cau_hinh WHERE khoa = 'v028_da_dat_suc_chua_o_to')
BEGIN
    BEGIN TRAN;
    UPDATE kv SET suc_chua = k.suc_chua
    FROM dbo.khu_vuc kv
    JOIN dbo.loai_xe lx ON lx.id = kv.loai_xe_id AND lx.ten = 'O_TO'
    JOIN (VALUES ('C', 4), ('D', 2), ('E', 6), ('H', 2), ('I', 5), ('J', 20), ('K', 15),
                 ('L', 5), ('M', 3), ('N', 6), ('O', 8), ('P', 2), ('Q', 3)) AS k (ma, suc_chua) ON k.ma = kv.ma_so_do
    WHERE kv.suc_chua = 0;

    INSERT dbo.cau_hinh (khoa, gia_tri, mo_ta)
    VALUES ('v028_da_dat_suc_chua_o_to', N'1', N'V028 đã điền sức chứa khu ô tô C, D, E, H–Q (Admin sửa lại được, chạy lại không ghi đè)');
    COMMIT;
END
GO

PRINT N'V028 sức chứa khu ô tô: xong';
GO
