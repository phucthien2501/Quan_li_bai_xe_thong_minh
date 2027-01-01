/* =====================================================================
   V031: TÀI KHOẢN BẢO VỆ TẠO THEO KHU, KHÔNG CẦN SỐ ĐIỆN THOẠI VÀ EMAIL
   1. ten_dang_nhap: tên đăng nhập của tài khoản bảo vệ, sinh từ tên khu ('khu-r', 'toan-bai'). Khách và Admin vẫn dùng số điện thoại.
   2. khu_truc_id: khu tài khoản đó trực. NULL: trực cổng và giám sát toàn bãi (tài khoản bảo vệ tạo trước V031 giữ nguyên kiểu này).
      Không đặt khoá ngoại sang khu_vuc: hai bảng thuộc hai module; khu bị xoá thì màn hình khu báo "không còn khu này".
   3. sdt cho phép NULL, vẫn không trùng khi có giá trị. Mỗi tài khoản phải có sdt hoặc ten_dang_nhap.
   Không sửa, không xoá tài khoản nào. Chạy lại nhiều lần vẫn an toàn.
   ===================================================================== */
USE NhaXeThongMinh;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET XACT_ABORT ON;
GO
IF COL_LENGTH('dbo.tai_khoan', 'ten_dang_nhap') IS NULL ALTER TABLE dbo.tai_khoan ADD ten_dang_nhap VARCHAR(50) NULL;
IF COL_LENGTH('dbo.tai_khoan', 'khu_truc_id') IS NULL ALTER TABLE dbo.tai_khoan ADD khu_truc_id INT NULL;
GO
IF EXISTS (SELECT 1 FROM sys.key_constraints WHERE name = 'UQ_tai_khoan_sdt')
    ALTER TABLE dbo.tai_khoan DROP CONSTRAINT UQ_tai_khoan_sdt;
GO
IF COLUMNPROPERTY(OBJECT_ID('dbo.tai_khoan'), 'sdt', 'AllowsNull') = 0
    ALTER TABLE dbo.tai_khoan ALTER COLUMN sdt VARCHAR(15) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_tai_khoan_sdt' AND object_id = OBJECT_ID('dbo.tai_khoan'))
    CREATE UNIQUE INDEX UX_tai_khoan_sdt ON dbo.tai_khoan(sdt) WHERE sdt IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_tai_khoan_ten_dang_nhap' AND object_id = OBJECT_ID('dbo.tai_khoan'))
    CREATE UNIQUE INDEX UX_tai_khoan_ten_dang_nhap ON dbo.tai_khoan(ten_dang_nhap) WHERE ten_dang_nhap IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_tai_khoan_ten_dang_nhap')
    ALTER TABLE dbo.tai_khoan ADD CONSTRAINT CK_tai_khoan_ten_dang_nhap CHECK (sdt IS NOT NULL OR ten_dang_nhap IS NOT NULL);
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_tai_khoan_khu_truc')
    ALTER TABLE dbo.tai_khoan ADD CONSTRAINT CK_tai_khoan_khu_truc CHECK (khu_truc_id IS NULL OR vai_tro = 'BAO_VE');
GO
PRINT N'V031 tài khoản bảo vệ theo khu: xong';
GO
