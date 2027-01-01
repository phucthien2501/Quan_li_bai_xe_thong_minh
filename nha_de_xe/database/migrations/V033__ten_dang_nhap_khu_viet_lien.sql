/* =====================================================================
   V033: TÊN ĐĂNG NHẬP BẢO VỆ VIẾT LIỀN, KHÔNG GẠCH NỐI
   khu-r → KhuR, khu-r-2 → KhuRMay2, toan-bai → ToanBai, khu-ham → KhuB1, khu-ham-2 → KhuB2.
   Chỉ đổi tên đăng nhập (và tên hiển thị của tài khoản hầm). Mật khẩu, khu trực, lịch sử giữ nguyên; gõ tên cũ "khu-r" vẫn đăng nhập được (trừ khu-ham).
   Tên mới đã có người dùng thì giữ tên cũ. Chạy lại nhiều lần vẫn an toàn (tên mới không còn gạch nối nên không bị đổi nữa).
   ===================================================================== */
USE NhaXeThongMinh;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
WITH doi AS (
    SELECT ten_dang_nhap, ho_ten,
           CASE WHEN ten_dang_nhap = 'toan-bai' THEN 'ToanBai'
                WHEN ten_dang_nhap LIKE 'toan-bai-[2-9]' THEN 'ToanBaiMay' + RIGHT(ten_dang_nhap, 1)
                WHEN ten_dang_nhap = 'khu-ham' THEN 'KhuB1'
                WHEN ten_dang_nhap = 'khu-ham-2' THEN 'KhuB2'
                WHEN ten_dang_nhap LIKE 'khu-[a-z]' THEN 'Khu' + UPPER(RIGHT(ten_dang_nhap, 1))
                WHEN ten_dang_nhap LIKE 'khu-[a-z]-[2-9]' THEN 'Khu' + UPPER(SUBSTRING(ten_dang_nhap, 5, 1)) + 'May' + RIGHT(ten_dang_nhap, 1)
           END AS moi
    FROM dbo.tai_khoan
    WHERE vai_tro = 'BAO_VE' AND trang_thai <> 'DA_XOA'
)
UPDATE doi
SET ten_dang_nhap = moi,
    ho_ten = CASE moi WHEN 'KhuB1' THEN N'Bảo vệ Khu B1' WHEN 'KhuB2' THEN N'Bảo vệ Khu B2' ELSE ho_ten END
WHERE moi IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.tai_khoan t WHERE t.ten_dang_nhap = doi.moi);
GO
PRINT N'V033 tên đăng nhập khu viết liền: xong';
GO
