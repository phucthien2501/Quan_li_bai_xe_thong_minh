using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NhaXe.Api.Common;
using NhaXe.Modules.CongRaVao.Application;

namespace NhaXe.Api.Modules.CongRaVao;

/// <summary>
/// Màn hình cổng: nhân viên bảo vệ trực cổng dùng, Admin cũng dùng được. Hai cách đưa xe tới cổng:
/// - vao / ra: gõ (hoặc chọn) biển số, dùng khi chưa có camera hoặc AI không chắc;
/// - vao/anh / ra/anh: gửi ảnh camera, Model A + PaddleOCR đọc biển (module AiBienSo). Sau bước đọc biển, luồng giống hệt.
/// </summary>
[ApiController]
[Authorize(Roles = "ADMIN,BAO_VE")]
[Route("api/admin/cong")]
[Tags("5. CongRaVao · Bảo vệ / Admin: cổng ra vào")]
public class AdminCongController : ControllerBase
{
    /// <summary>Yêu cầu đang chờ xác nhận, nhật ký cổng gần đây, danh sách xe để chọn nhanh.</summary>
    [HttpGet, ChoBaoVeCong]
    public Task<ManHinhCongDto> ManHinh([FromServices] LayManHinhCongUseCase uc, CancellationToken ct) => uc.ThucHienAsync(ct);

    /// <summary>Xe tới cổng vào.</summary>
    [HttpPost("vao"), ChoBaoVeCong("VAO")]
    public Task<KetQuaCongDto> Vao([FromBody] XeTaiCongLenh lenh, [FromServices] XeVaoUseCase uc, CancellationToken ct) =>
        uc.ThucHienAsync(new AnhCong(lenh.BienSo, AdminId: User.TaiKhoanId()), ct);

    /// <summary>Xe tới cổng ra: tạo yêu cầu xác nhận 60 giây gửi người có quyền dùng xe (chưa mở cổng).</summary>
    [HttpPost("ra"), ChoBaoVeCong("RA")]
    public Task<KetQuaCongDto> Ra([FromBody] XeTaiCongLenh lenh, [FromServices] XeRaUseCase uc, CancellationToken ct) =>
        uc.ThucHienAsync(new AnhCong(lenh.BienSo, AdminId: User.TaiKhoanId()), ct);

    /// <summary>Xe tới cổng vào, kèm ảnh camera: AI đọc biển. Gõ thêm bienSo thì dùng biển gõ tay.</summary>
    [HttpPost("vao/anh"), ChoBaoVeCong("VAO"), Consumes("multipart/form-data"), RequestSizeLimit(6 * 1024 * 1024)]
    /// <remarks>tuDong = true: khung hình màn hình camera tự chụp; không thấy biển / biển vừa xử lý trong 30 giây thì bỏ qua, không ghi nhật ký.</remarks>
    public async Task<KetQuaCongDto> VaoBangAnh(IFormFile anh, [FromForm] string? bienSo, [FromForm] bool tuDong, [FromServices] XeVaoUseCase uc, CancellationToken ct) =>
        await uc.ThucHienAsync(await AnhTuForm(anh, bienSo, User.TaiKhoanId(), ct) with { TuDong = tuDong }, ct);

    /// <summary>Xe tới cổng ra, kèm ảnh camera.</summary>
    [HttpPost("ra/anh"), ChoBaoVeCong("RA"), Consumes("multipart/form-data"), RequestSizeLimit(6 * 1024 * 1024)]
    public async Task<KetQuaCongDto> RaBangAnh(IFormFile anh, [FromForm] string? bienSo, [FromForm] bool tuDong, [FromServices] XeRaUseCase uc, CancellationToken ct) =>
        await uc.ThucHienAsync(await AnhTuForm(anh, bienSo, User.TaiKhoanId(), ct) with { TuDong = tuDong }, ct);

    /// <summary>Trạng thái lượt gửi: màn hình cổng ra hỏi lại trong lúc chờ người dùng xác nhận trên app.</summary>
    [HttpGet("luot/{id:int}"), ChoBaoVeCong]
    public Task<LuotCongDto> Luot(int id, [FromServices] LayLuotCongUseCase uc, CancellationToken ct) => uc.ThucHienAsync(id, ct);

    /// <summary>Ảnh đối chứng chụp ở cổng vào ("vao") / cổng ra ("ra") của lượt gửi.</summary>
    [HttpGet("luot/{id:int}/anh/{loai:regex(^(vao|ra)$)}"), ChoBaoVeCong]
    public async Task<IActionResult> AnhDoiChung(int id, string loai, [FromServices] LayAnhDoiChungUseCase uc, CancellationToken ct)
    {
        var s = await uc.ThucHienAsync(id, loai, ct);
        return s is null ? NotFound() : File(s, "image/jpeg");
    }

    private static async Task<AnhCong> AnhTuForm(IFormFile anh, string? bienSo, int adminId, CancellationToken ct)
    {
        if (anh.Length is <= 0 or > 5 * 1024 * 1024)
            throw new NhaXe.SharedKernel.LoiNghiepVu(NhaXe.SharedKernel.LoaiLoi.DuLieuKhongHopLe, "ANH_SAI_KICH_THUOC", "Ảnh phải có dữ liệu và không quá 5 MB.");
        using var ms = new MemoryStream();
        await anh.CopyToAsync(ms, ct);
        return new AnhCong(bienSo, ms.ToArray(), anh.ContentType, adminId);
    }

    /// <summary>"Đã giữ xe, đưa về bãi": xe nghi mất được bảo vệ cổng ra giữ lại, báo chủ xe. Xe vẫn nghi mất, barie không mở.</summary>
    [HttpPut("luot/{id:int}/giu-xe"), ChoBaoVeCong("RA")]
    public async Task<IActionResult> GiuXe(int id, [FromServices] GiuXeNghiMatUseCase uc, CancellationToken ct)
    { await uc.ThucHienAsync(User.TaiKhoanId(), id, ct); return NoContent(); }

    /// <summary>Mở barrier thủ công (UC-A10): hết 60 giây không ai trả lời, nghi mất đã kiểm tra, app / AI lỗi. Bắt buộc lý do.</summary>
    [HttpPost("mo-tay"), ChoBaoVeCong("RA")]
    public Task<KetQuaCongDto> MoTay([FromBody] MoTayLenh lenh, [FromServices] AdminMoTayUseCase uc, CancellationToken ct) =>
        uc.ThucHienAsync(User.TaiKhoanId(), lenh.LuotGuiId, lenh.LyDo, ct);
}
