/* =====================================================================
   V035: CHỦ XE BẤM NHẦM "KHÔNG PHẢI TÔI"
   rut_lai_luc: lúc chủ xe bấm "Tôi bấm nhầm" cho câu trả lời "Không phải tôi". NULL: không rút lại.
   Mỗi lượt gửi chỉ rút lại được một lần. Không sửa dữ liệu cũ. Chạy lại nhiều lần vẫn an toàn.
   ===================================================================== */
USE NhaXeThongMinh;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
IF COL_LENGTH('dbo.yeu_cau_xac_nhan', 'rut_lai_luc') IS NULL ALTER TABLE dbo.yeu_cau_xac_nhan ADD rut_lai_luc DATETIME2(0) NULL;
GO
PRINT N'V035 rút lại "Không phải tôi": xong';
GO
