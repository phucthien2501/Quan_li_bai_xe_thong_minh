using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NhaXe.Api.Common;
using NhaXe.Modules.BaiXe.Application;
using NhaXe.SharedKernel;

namespace NhaXe.Api.Modules.BaiXe;

/// <summary>
/// Camera góc cao khu ô tô + AI ô đỗ (trống / có xe). Trang của bảo vệ tự quét, tự tìm vị trí ô;
/// Admin vẽ hoặc sửa khung ô khi cần (chỉ Admin vẽ được). Khi quét, mỗi ảnh cập nhật trạng thái các ô (nguồn AI). Controller mỏng: chỉ chuyển request sang use case.
/// </summary>
[ApiController]
[Authorize(Roles = "ADMIN,BAO_VE")]
[Route("api/admin/camera-o")]
[Tags("7. BaiXe · Admin: camera ô đỗ (AI)")]
public class AdminCameraOController : ControllerBase
{
    [HttpGet("khu/{khuId:int}"), ChoBaoVeKhu(PhamViKhuTruc.TheoKhuId)]
    public Task<IReadOnlyList<OCameraDto>> Xem(int khuId, [FromServices] XemVungOUseCase uc, CancellationToken ct) => uc.ThucHienAsync(khuId, ct);

    /// <summary>apDung = false: chỉ xem AI thấy gì. apDung = true: cập nhật trạng thái các ô đã gán vùng.
    /// tuDong = true: ảnh của camera tự quét, thấy trạng thái mới 3 lần liên tiếp mới đổi.</summary>
    [HttpPost("khu/{khuId:int}/nhan-dien"), ChoBaoVeKhu(PhamViKhuTruc.TheoKhuId), Consumes("multipart/form-data"), RequestSizeLimit(6 * 1024 * 1024)]
    public async Task<KetQuaNhanDienODto> NhanDien(int khuId, IFormFile? anh, [FromQuery] bool apDung, [FromQuery] bool tuDong,
                                                   [FromServices] NhanDienOCameraUseCase uc, CancellationToken ct)
    {
        return await uc.ThucHienAsync(khuId, await DocAsync(anh, ct), apDung, ct, tuDong);
    }

    /// <summary>Trang thử, video: xem trạng thái các ô đã nhớ trên một khung hình (khung: JSON [{x,y,rong,cao,goc}]). Không đổi trạng thái ô nào.</summary>
    [HttpPost("thu"), Authorize(Roles = "ADMIN"), Consumes("multipart/form-data"), RequestSizeLimit(6 * 1024 * 1024)]
    public async Task<IReadOnlyList<KetQuaThuODto>> Thu(IFormFile? anh, [FromForm] string? khung, [FromServices] ThuNhanDienOUseCase uc, CancellationToken ct)
    {
        List<VungODto>? ds;
        try { ds = JsonSerializer.Deserialize<List<VungODto>>(khung ?? "[]", JsonSerializerOptions.Web); }
        catch (JsonException) { throw new LoiNghiepVu(LoaiLoi.DuLieuKhongHopLe, "KHUNG_SAI", "Danh sách khung ô không đọc được."); }
        return await uc.ThucHienAsync(await DocAsync(anh, ct), ds?.Where(k => k is not null).ToList(), ct);
    }

    /// <summary>Thử trên ảnh bất kỳ: tự khoanh ô trống và ô có xe. Không đổi trạng thái ô nào.</summary>
    [HttpPost("tim"), Authorize(Roles = "ADMIN"), Consumes("multipart/form-data"), RequestSizeLimit(6 * 1024 * 1024)]
    public async Task<IReadOnlyList<OTrenAnhDto>> Tim(IFormFile? anh, [FromServices] TimOTrenAnhUseCase uc, CancellationToken ct) =>
        await uc.ThucHienAsync(await DocAsync(anh, ct), ct);

    private static async Task<byte[]?> DocAsync(IFormFile? anh, CancellationToken ct)
    {
        if (anh is not { Length: > 0 }) return null;
        using var ms = new MemoryStream();
        await anh.CopyToAsync(ms, ct);
        return ms.ToArray();
    }

    [HttpPut("khu/{khuId:int}/vung"), Authorize(Roles = "ADMIN")]
    public async Task<object> GanVung(int khuId, [FromBody] GanVungOLenh lenh, [FromServices] GanVungOUseCase uc, CancellationToken ct) =>
        new { soO = await uc.ThucHienAsync(khuId, lenh, ct) };
}
