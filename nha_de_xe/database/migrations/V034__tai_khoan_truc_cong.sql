/* =====================================================================
   V034: TÀI KHOẢN TRỰC CỔNG (CongVao, CongRa)
   cong_truc: 'VAO' / 'RA' là tài khoản chỉ mở màn hình cổng đó. NULL: khách, Admin, bảo vệ khu, hoặc giám sát toàn bãi (chỉ xem).
   Không sửa, không xoá tài khoản nào. Chạy lại nhiều lần vẫn an toàn.
   ===================================================================== */
USE NhaXeThongMinh;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
IF COL_LENGTH('dbo.tai_khoan', 'cong_truc') IS NULL ALTER TABLE dbo.tai_khoan ADD cong_truc VARCHAR(3) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_tai_khoan_cong_truc')
    ALTER TABLE dbo.tai_khoan ADD CONSTRAINT CK_tai_khoan_cong_truc
        CHECK (cong_truc IS NULL OR (cong_truc IN ('VAO', 'RA') AND vai_tro = 'BAO_VE' AND khu_truc_id IS NULL));
GO
PRINT N'V034 tài khoản trực cổng: xong';
GO
