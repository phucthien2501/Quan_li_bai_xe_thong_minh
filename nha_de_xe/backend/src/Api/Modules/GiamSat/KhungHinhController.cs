using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NhaXe.Api.Common;
using NhaXe.SharedKernel;

namespace NhaXe.Api.Modules.GiamSat;

/// <summary>
/// Hình cho màn hình giám sát tổng. Webcam cắm ở máy trạm nào thì chỉ máy đó thấy, nên máy trạm ở khu ô tô gửi một khung hình nhỏ
/// khoảng 2 giây một lần; giám sát toàn bãi và Admin lấy về xem. Không liên quan tới ảnh gửi cho AI đọc biển.
/// </summary>
[ApiController]
[Authorize(Roles = "ADMIN,BAO_VE")]
[Route("api/bao-ve/khung-hinh")]
[Tags("7. BaiXe · Màn hình bảo vệ · Khung hình camera")]
public class KhungHinhController(KhoKhungHinh kho) : ControllerBase
{
    public const int KichThuocToiDa = 400 * 1024;

    public class GuiYeuCau
    {
        public IFormFile? Anh { get; set; }
        public string? KetQua { get; set; }
    }
    public record KhungHinhDto(string Khoa, int NguonId, string TenNguon, long TuoiMs, bool Tat, string? KetQua, string? Anh);
    public record DanhSachKhungHinhDto(long LucMs, IReadOnlyList<KhungHinhDto> Ds);

    /// <summary>Máy trạm gửi khung hình của camera mình đang mở.</summary>
    [HttpPut("{khoa}"), ChoBaoVeKhu(PhamViKhuTruc.TuLoc), Consumes("multipart/form-data"), RequestSizeLimit(1024 * 1024)]
    public async Task<IActionResult> Gui(string khoa, [FromForm] GuiYeuCau yc, CancellationToken ct)
    {
        KiemTraCuaMinh(khoa);
        if (yc.Anh is null || yc.Anh.Length is 0 or > KichThuocToiDa) throw AnhSai();
        using var ms = new MemoryStream();
        await yc.Anh.CopyToAsync(ms, ct);
        var anh = ms.ToArray();
        if (anh is not [0xFF, 0xD8, 0xFF, ..]) throw AnhSai();
        await kho.GhiAsync(new KhungHinh(khoa, User.TaiKhoanId(), TenNguon(), BayGioMs(), false, Cat(yc.KetQua, 60)), anh, ct);
        return NoContent();
    }

    /// <summary>Máy trạm bấm Tắt camera: xoá hình đang giữ, giám sát hiện "Đã tắt" thay vì báo mất tín hiệu.</summary>
    [HttpDelete("{khoa}"), ChoBaoVeKhu(PhamViKhuTruc.TuLoc)]
    public async Task<IActionResult> Tat(string khoa, CancellationToken ct)
    {
        KiemTraCuaMinh(khoa);
        await kho.GhiAsync(new KhungHinh(khoa, User.TaiKhoanId(), TenNguon(), BayGioMs(), true, null), null, ct);
        return NoContent();
    }

    /// <summary>Mọi nguồn hình của bãi. sau = LucMs của lần hỏi trước: nguồn không có khung mới thì anh = null (giữ hình cũ).</summary>
    [HttpGet]
    public async Task<DanhSachKhungHinhDto> Lay([FromQuery] long sau, CancellationToken ct)
    {
        var luc = BayGioMs();
        var ds = new List<KhungHinhDto>();
        foreach (var k in (await kho.LayAsync(ct)).OrderBy(k => k.Khoa, StringComparer.Ordinal).ThenBy(k => k.NguonId))
        {
            // Lùi 1 giây: khung ghi xong đúng lúc lần hỏi trước đang chạy vẫn không bị sót
            var anh = !k.Tat && k.LucMs > sau - 1000 ? await kho.LayAnhAsync(k, ct) : null;
            ds.Add(new(k.Khoa, k.NguonId, k.TenNguon, Math.Max(0, luc - k.LucMs), k.Tat, k.KetQua, anh is null ? null : Convert.ToBase64String(anh)));
        }
        return new(luc, ds);
    }

    private void KiemTraCuaMinh(string khoa)
    {
        if (User.KhuTrucId() is not int khu || khoa != $"khu-{khu}")
            throw new LoiNghiepVu(LoaiLoi.KhongCoQuyen, "NGOAI_KHU_TRUC", "Tài khoản này chỉ gửi được hình của khu đang trực.");
    }

    private static long BayGioMs() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    private string TenNguon() => (User.FindFirst("name")?.Value ?? "").Replace("Bảo vệ ", "");
    private static string? Cat(string? s, int dai) => string.IsNullOrWhiteSpace(s) ? null : s.Trim()[..Math.Min(dai, s.Trim().Length)];
    private static LoiNghiepVu AnhSai() => new(LoaiLoi.DuLieuKhongHopLe, "KHUNG_HINH_SAI", "Khung hình phải là ảnh JPEG không quá 400 KB.");
}
