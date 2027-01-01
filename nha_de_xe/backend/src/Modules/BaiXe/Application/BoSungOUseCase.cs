using System.Text.RegularExpressions;
using NhaXe.Modules.BaiXe.Domain;
using NhaXe.SharedKernel;

namespace NhaXe.Modules.BaiXe.Application;

/// <summary>
/// Khu ô tô đếm chỗ theo TỪNG Ô nên số ô phải đủ theo số chỗ: Admin tăng số chỗ của khu (hoặc thêm khu mới) thì tạo thêm ô còn thiếu,
/// mã nối tiếp (J21, J22...), xếp 10 ô một hàng. Giảm số chỗ thì KHÔNG xoá ô (ô có lịch sử giữ chỗ và khung camera): số chỗ còn
/// tính theo số nhỏ hơn, Admin tự xoá ô thừa. Khu không suy ra được chữ cái đầu mã ô thì thôi, Admin thêm ô bằng tay.
/// </summary>
public class BoSungOUseCase(IBaiXeRepository repo, IClock clock)
{
    private static readonly Regex MauChu = new("^[A-Z][A-Z0-9]{0,6}$", RegexOptions.Compiled);
    /// <summary>Gõ nhầm 2000 chỗ thì không sinh 2000 ô.</summary>
    public const int ToiDa = 200;

    public async Task<int> ThucHienAsync(KhuVuc khu, CancellationToken ct = default)
    {
        var chu = (khu.MaSoDo ?? khu.Ten.Trim().Split(' ').Last()).ToUpperInvariant();
        if (!MauChu.IsMatch(chu)) return 0;
        var thieu = Math.Min(khu.SucChua, ToiDa) - await repo.DemOCuaKhuAsync(khu.Id, ct);
        var moi = new List<ODo>();
        for (var so = 1; moi.Count < thieu && so <= 999; so++)
        {
            var ma = $"{chu}{so:00}";
            if (await repo.TrungMaOAsync(ma, null, ct)) continue;
            var o = ODo.Tao(khu, ma, null);
            int hang = (so - 1) / 10 + 1, cot = (so - 1) % 10 + 1;
            // chỗ đó trên sơ đồ đã có ô khác: để trống vị trí, sơ đồ tự xếp xuống dưới
            if (hang <= ODo.HangToiDa && !await repo.TrungViTriOAsync(khu.Id, hang, cot, null, ct)) o.DatViTri(hang, cot);
            repo.Them(o);
            moi.Add(o);
        }
        if (moi.Count == 0) return 0;
        await repo.LuuAsync(ct); // cần Id của ô trước khi ghi trạng thái
        foreach (var o in moi) repo.Them(TrangThaiO.Tao(o.Id, TrangThaiOMa.Trong, NguonTrangThai.Admin, clock.BayGio));
        await repo.LuuAsync(ct);
        return moi.Count;
    }
}
