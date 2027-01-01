using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NhaXe.Api.Common;
using NhaXe.Modules.CongRaVao.Application;

namespace NhaXe.Api.Modules.CongRaVao;

/// <summary>Trang "Ra vào" của khách: xác nhận xe ra như 2FA và xem lịch sử. Id tài khoản lấy từ token.</summary>
[ApiController]
[Authorize(Roles = "USER")]
[Route("api/ra-vao")]
[Tags("5. CongRaVao · Khách: xác nhận ra, lịch sử")]
public class RaVaoController : ControllerBase
{
    [HttpGet]
    public Task<RaVaoCuaToiDto> Lay([FromServices] LayRaVaoCuaToiUseCase uc, CancellationToken ct) => uc.ThucHienAsync(User.TaiKhoanId(), ct);

    /// <summary>Chủ động báo mất xe / báo sai từ một trong 30 lượt gửi gần nhất; Admin nhận cảnh báo kèm liên kết tới lượt và ảnh đối chứng.</summary>
    [HttpPost("luot/{id:int}/bao-mat")]
    public async Task<IActionResult> BaoMat(int id, [FromBody] BaoMatXeLenh lenh,
        [FromServices] BaoMatXeUseCase uc, CancellationToken ct)
    { await uc.ThucHienAsync(User.TaiKhoanId(), id, lenh, ct); return Accepted(); }

    /// <summary>Ảnh camera cổng ra vừa chụp: chủ xe xem ai đang lấy xe trước khi trả lời. 404 nếu bảo vệ gõ tay (không có ảnh).</summary>
    [HttpGet("luot/{id:int}/anh-ra")]
    public async Task<IActionResult> AnhRa(int id, [FromServices] LayAnhCongRaChoChuXeUseCase uc, CancellationToken ct)
    {
        var s = await uc.ThucHienAsync(User.TaiKhoanId(), id, ct);
        return s is null ? NotFound() : File(s, "image/jpeg");
    }

    /// <summary>"Tôi bấm nhầm": rút lại "Không phải tôi" trong 60 giây, mỗi lượt gửi một lần. Cổng không tự mở.</summary>
    [HttpPut("yeu-cau/{id:int}/rut-lai")]
    public async Task<IActionResult> RutLai(int id, [FromServices] RutLaiKhongPhaiToiUseCase uc, CancellationToken ct)
    { await uc.ThucHienAsync(User.TaiKhoanId(), id, ct); return NoContent(); }

    /// <summary>"Xe đã an toàn, bỏ nghi mất": chỉ chủ xe, chỉ sau khi bảo vệ đã giữ xe. Cổng không mở, lần lấy xe sau vẫn hỏi.</summary>
    [HttpPut("luot/{id:int}/bo-nghi-mat")]
    public async Task<IActionResult> BoNghiMat(int id, [FromServices] BoNghiMatUseCase uc, CancellationToken ct)
    { await uc.ThucHienAsync(User.TaiKhoanId(), id, ct); return NoContent(); }

    /// <summary>dongY = true: "Cho xe ra". dongY = false: "Không phải tôi, giữ xe lại" (nghi mất xe, báo Admin).</summary>
    [HttpPut("yeu-cau/{id:int}")]
    public async Task<IActionResult> TraLoi(int id, [FromBody] TraLoiLenh lenh, [FromServices] NguoiDungXeXacNhanUseCase uc, CancellationToken ct)
    {
        await uc.ThucHienAsync(User.TaiKhoanId(), id, lenh.DongY, ct);
        return NoContent();
    }
}
