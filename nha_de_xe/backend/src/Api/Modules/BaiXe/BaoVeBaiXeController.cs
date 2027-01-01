using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NhaXe.Api.Common;
using NhaXe.Modules.BaiXe.Application;

namespace NhaXe.Api.Modules.BaiXe;

/// <summary>API chỉ đọc dành riêng cho màn hình bảo vệ. Không cho phép thay đổi cấu hình bãi/camera.</summary>
[ApiController]
[Authorize(Roles = "ADMIN,BAO_VE")]
[Route("api/bao-ve/bai")]
[Tags("7. BaiXe · Màn hình bảo vệ · Chỉ đọc")]
public class BaoVeBaiXeController : ControllerBase
{
    /// <summary>Khu và camera. Bảo vệ trực một khu chỉ nhận khu và camera của khu đó.</summary>
    [HttpGet("cau-hinh"), ChoBaoVeKhu(PhamViKhuTruc.TuLoc)]
    public async Task<CauHinhManHinhBaoVeDto> CauHinh([FromServices] LayCauHinhManHinhBaoVeUseCase uc, CancellationToken ct)
    {
        var kq = await uc.ThucHienAsync(ct);
        return User.KhuTrucId() is int khu
            ? new(kq.Khu.Where(k => k.Id == khu).ToList(), kq.Camera.Where(c => c.KhuId == khu).ToList()) : kq;
    }

    [HttpGet("so-do")]
    public Task<SoDoManHinhBaoVeDto> SoDo([FromServices] LaySoDoManHinhBaoVeUseCase uc, CancellationToken ct) => uc.ThucHienAsync(ct);
}
