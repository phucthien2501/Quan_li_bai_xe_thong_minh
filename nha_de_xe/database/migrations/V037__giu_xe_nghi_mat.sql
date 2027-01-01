/* =====================================================================
   V037: BẢO VỆ GIỮ XE NGHI MẤT, ĐƯA VỀ BÃI
   giu_xe_luc: lúc bảo vệ cổng ra bấm "Đã giữ xe, đưa về bãi". NULL: chưa giữ, hoặc xe không còn nghi mất.
   Có giờ này thì chủ xe mới bỏ nghi mất được trên app. Ai bấm: xem nhật ký cổng (su_kien_cong.admin_xu_ly_id).
   Không sửa dữ liệu cũ. Chạy lại nhiều lần vẫn an toàn.
   ===================================================================== */
USE NhaXeThongMinh;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
IF COL_LENGTH('dbo.luot_gui', 'giu_xe_luc') IS NULL ALTER TABLE dbo.luot_gui ADD giu_xe_luc DATETIME2(0) NULL;
GO
PRINT N'V037 giữ xe nghi mất: xong';
GO
