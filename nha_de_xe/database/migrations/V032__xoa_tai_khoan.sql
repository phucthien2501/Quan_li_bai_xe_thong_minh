/* V032: Admin xoá tài khoản. Tài khoản còn lịch sử gửi xe / thanh toán thì giữ dòng, trạng thái DA_XOA, đã bỏ thông tin cá nhân.
   Chỉ mở rộng ràng buộc trạng thái, không sửa dữ liệu. Chạy nhiều lần an toàn. */
USE NhaXeThongMinh;
GO
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_tai_khoan_trang_thai' AND definition NOT LIKE '%DA_XOA%')
    ALTER TABLE dbo.tai_khoan DROP CONSTRAINT CK_tai_khoan_trang_thai;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_tai_khoan_trang_thai')
    ALTER TABLE dbo.tai_khoan ADD CONSTRAINT CK_tai_khoan_trang_thai CHECK (trang_thai IN ('HOAT_DONG', 'KHOA', 'DA_XOA'));
GO
PRINT N'V032 xoá tài khoản: xong';
GO
