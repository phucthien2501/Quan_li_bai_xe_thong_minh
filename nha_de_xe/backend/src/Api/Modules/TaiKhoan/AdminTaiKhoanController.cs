using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NhaXe.Api.Common;
using NhaXe.Modules.BaiXe.Contracts;
using NhaXe.Modules.GoiCho.Application;
using NhaXe.Modules.NhomGiaDinh.Application;
using NhaXe.Modules.TaiKhoan.Application;
using NhaXe.SharedKernel;

namespace NhaXe.Api.Modules.TaiKhoan;

/// <summary>Admin quản lý tài khoản người dùng: xem, tìm, khoá, mở khoá (v10, module 1).</summary>
[ApiController]
[Route("api/admin/tai-khoan")]
[Authorize(Roles = "ADMIN")]
[Tags("1. TaiKhoan (Admin)")]
public class AdminTaiKhoanController : ControllerBase
{
    /// <param name="KhuId">Khu trực. Không trực khu thì gửi Cong = "VAO" / "RA", hoặc ToanBai = true (giám sát, chỉ xem).</param>
    public record TaoBaoVeYeuCau(int? KhuId, bool ToanBai = false, string? Cong = null);

    /// <summary>Tạo tài khoản bảo vệ theo khu trực (không cần SĐT, email). Mật khẩu khởi tạo chỉ trả về một lần và buộc đổi ngay lần đầu đăng nhập.</summary>
    [HttpPost("bao-ve")]
    public async Task<TaiKhoanBaoVeMoiDto> TaoBaoVe([FromBody] TaoBaoVeYeuCau yc,
        [FromServices] TaoTaiKhoanBaoVeUseCase uc, [FromServices] IBaiXeModule baiXe, CancellationToken ct)
    {
        if ((yc.ToanBai ? 1 : 0) + (yc.KhuId is null ? 0 : 1) + (yc.Cong is null ? 0 : 1) != 1)
            throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "THIEU_KHU", "Chọn một khu, một cổng, hoặc giám sát toàn bãi.");
        if (yc.KhuId is not int khuId) return await uc.ThucHienAsync(new TaoTaiKhoanBaoVeLenh(null, null, Cong: yc.Cong), ct);
        var khu = (await baiXe.LayKhuAsync(ct)).FirstOrDefault(k => k.Id == khuId)
            ?? throw new LoiNghiepVu(LoaiLoi.KhongTimThay, "KHONG_TIM_THAY_KHU", "Không tìm thấy khu.");
        return await uc.ThucHienAsync(new TaoTaiKhoanBaoVeLenh(khu.Id, khu.Ten, khu.MaSoDo), ct);
    }

    [HttpGet]
    public Task<IReadOnlyList<TaiKhoanAdminDto>> DanhSach([FromQuery] string? tuKhoa, [FromQuery] string? trangThai,
        [FromServices] DanhSachTaiKhoanUseCase uc, CancellationToken ct) => uc.ThucHienAsync(tuKhoa, trangThai, ct);

    [HttpPut("{id:int}")]
    public Task<TaiKhoanAdminDto> Sua(int id, [FromBody] SuaTaiKhoanAdminLenh lenh,
        [FromServices] SuaTaiKhoanAdminUseCase uc, CancellationToken ct) => uc.ThucHienAsync(id, lenh, ct);

    /// <summary>Cấp mật khẩu tạm cho khách (không nhận được email khôi phục). Mật khẩu chỉ trả về một lần.</summary>
    [HttpPost("{id:int}/mat-khau-tam")]
    public Task<MatKhauTamDto> CapMatKhauTam(int id, [FromServices] CapMatKhauTamUseCase uc, CancellationToken ct) =>
        uc.ThucHienAsync(User.TaiKhoanId(), id, ct);

    /// <summary>Xoá tài khoản khách hoặc bảo vệ. Có xe trong bãi hoặc còn gói thì 409; còn lịch sử thì chỉ xoá thông tin cá nhân (xoaHan = false).</summary>
    [HttpDelete("{id:int}")]
    public async Task<XoaTaiKhoanDto> Xoa(int id, [FromServices] XoaTaiKhoanUseCase uc, [FromServices] XoaMoiXeCuaTaiKhoanUseCase xe,
        [FromServices] BoTaiKhoanKhoiNhomUseCase nhom, CancellationToken ct)
    {
        // Mỗi bước lưu riêng và chạy lại được: lỗi giữa chừng thì Admin bấm Xoá lần nữa.
        await uc.KiemTraAsync(User.TaiKhoanId(), id, ct);
        await xe.ThucHienAsync(id, ct); // xe trong bãi / còn gói thì dừng ở đây, chưa thay đổi gì
        await nhom.ThucHienAsync(id, ct);
        return await uc.ThucHienAsync(User.TaiKhoanId(), id, ct);
    }

    [HttpPut("{id:int}/khoa")]
    public async Task<IActionResult> Khoa(int id, [FromServices] KhoaTaiKhoanUseCase uc, CancellationToken ct)
    { await uc.ThucHienAsync(User.TaiKhoanId(), id, true, ct); return NoContent(); }

    [HttpPut("{id:int}/mo-khoa")]
    public async Task<IActionResult> MoKhoa(int id, [FromServices] KhoaTaiKhoanUseCase uc, CancellationToken ct)
    { await uc.ThucHienAsync(User.TaiKhoanId(), id, false, ct); return NoContent(); }
}
