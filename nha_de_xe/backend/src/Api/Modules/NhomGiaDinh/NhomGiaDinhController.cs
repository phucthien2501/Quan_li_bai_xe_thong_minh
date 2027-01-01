using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NhaXe.Api.Common;
using NhaXe.Modules.NhomGiaDinh.Application;
namespace NhaXe.Api.Modules.NhomGiaDinh;

/// <summary>Nhóm gia đình đang tắt (TuyChonNhom) thì mọi API nhóm trả 404, kể cả app bản cũ gọi vào.</summary>
public sealed class ChanKhiTatNhom(TuyChonNhom tuyChon) : Microsoft.AspNetCore.Mvc.Filters.IActionFilter
{
    public void OnActionExecuting(Microsoft.AspNetCore.Mvc.Filters.ActionExecutingContext c)
    {
        if (!tuyChon.Bat)
            throw new NhaXe.SharedKernel.LoiNghiepVu(NhaXe.SharedKernel.LoaiLoi.KhongTimThay, "NHOM_DA_TAT", "Nhóm gia đình không còn dùng. Chỉ chủ xe xác nhận cho xe ra.");
    }
    public void OnActionExecuted(Microsoft.AspNetCore.Mvc.Filters.ActionExecutedContext c) { }
}

[ApiController, Authorize(Roles = "ADMIN,USER")]
[ServiceFilter(typeof(ChanKhiTatNhom))]
[Route("api/nhom-gia-dinh"), Tags("3. NhomGiaDinh")]
public class NhomGiaDinhController : ControllerBase
{
    [HttpGet]
    public Task<TrangThaiNhomDto> Xem([FromServices] XemNhomUseCase uc, CancellationToken ct) => uc.ThucHienAsync(User.TaiKhoanId(), ct);
    [HttpPost]
    public async Task<IActionResult> Tao(TaoNhomLenh lenh, [FromServices] TaoNhomUseCase uc, CancellationToken ct) =>
        StatusCode(201, await uc.ThucHienAsync(User.TaiKhoanId(), lenh, ct));
    [HttpPost("yeu-cau")]
    public async Task<IActionResult> XinThamGia(XinThamGiaLenh lenh, [FromServices] XinThamGiaUseCase uc, CancellationToken ct) =>
        StatusCode(201, new { id = await uc.ThucHienAsync(User.TaiKhoanId(), lenh, ct) });
    [HttpPut("yeu-cau/{id:int}")]
    public Task<NhomDto> XuLy(int id, XuLyYeuCauLenh lenh, [FromServices] XuLyYeuCauUseCase uc, CancellationToken ct) =>
        uc.ThucHienAsync(User.TaiKhoanId(), id, lenh.DongY, ct);
    /// <summary>Người xin tự huỷ yêu cầu đang chờ duyệt của mình.</summary>
    [HttpDelete("yeu-cau/{id:int}")]
    public async Task<IActionResult> HuyYeuCau(int id, [FromServices] HuyYeuCauUseCase uc, CancellationToken ct)
    { await uc.ThucHienAsync(User.TaiKhoanId(), id, ct); return NoContent(); }
    [HttpPost("ma-moi")]
    public Task<NhomDto> DoiMa([FromServices] DoiMaMoiUseCase uc, CancellationToken ct) => uc.ThucHienAsync(User.TaiKhoanId(), ct);
    [HttpPost("roi-nhom")]
    public async Task<IActionResult> Roi([FromServices] RoiNhomUseCase uc, CancellationToken ct)
    { await uc.ThucHienAsync(User.TaiKhoanId(), User.TaiKhoanId(), ct); return NoContent(); }
    [HttpPost("thanh-vien/{id:int}/xoa")]
    public async Task<IActionResult> XoaThanhVien(int id, [FromServices] RoiNhomUseCase uc, CancellationToken ct)
    { await uc.ThucHienAsync(User.TaiKhoanId(), id, ct); return NoContent(); }
    [HttpPost("giai-tan")]
    public async Task<IActionResult> GiaiTan([FromServices] GiaiTanNhomUseCase uc, CancellationToken ct)
    { await uc.ThucHienAsync(User.TaiKhoanId(), ct); return NoContent(); }
}
