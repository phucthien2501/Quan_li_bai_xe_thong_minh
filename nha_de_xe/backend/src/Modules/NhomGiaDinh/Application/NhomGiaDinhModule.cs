using NhaXe.Modules.NhomGiaDinh.Contracts;

namespace NhaXe.Modules.NhomGiaDinh.Application;

/// <summary>Phía ĐỌC thành viên nhóm. Chỉ module NhomGiaDinh được đọc bảng thanh_vien_nhom.</summary>
public interface IThanhVienNhomQuery
{
    Task<IReadOnlyList<int>> LayNguoiCungNhomAsync(int taiKhoanId, CancellationToken ct);
}

/// <summary>
/// Công tắc nhóm gia đình (cấu hình TinhNang:NhomGiaDinh, mặc định TẮT): chỉ chủ xe xem và xác nhận xe.
/// Tắt thì coi như không ai cùng nhóm, xe cũ đang bật chia sẻ cũng chỉ còn chủ xe dùng được; dữ liệu nhóm giữ nguyên trong DB.
/// Bật lại: đặt TinhNang__NhomGiaDinh=true cho API, và BAT_NHOM_GIA_DINH = true ở web và app mobile (shared/tinhNang.ts).
/// </summary>
public sealed record TuyChonNhom(bool Bat);

/// <summary>Cài đặt cổng công khai INhomGiaDinhModule.</summary>
public class NhomGiaDinhModule : INhomGiaDinhModule
{
    private readonly IThanhVienNhomQuery _query;
    private readonly bool _bat;
    public NhomGiaDinhModule(IThanhVienNhomQuery query, TuyChonNhom? tuyChon = null) { _query = query; _bat = tuyChon?.Bat ?? true; }

    public async Task<IReadOnlyList<int>> LayNguoiCungNhomAsync(int taiKhoanId, CancellationToken ct = default) =>
        !_bat ? Array.Empty<int>() : (await _query.LayNguoiCungNhomAsync(taiKhoanId, ct)).Where(id => id != taiKhoanId).Distinct().ToList();
}
