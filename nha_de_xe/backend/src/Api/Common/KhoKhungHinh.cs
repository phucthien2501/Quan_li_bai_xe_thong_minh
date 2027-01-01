using System.Text.Json;
using System.Text.RegularExpressions;

namespace NhaXe.Api.Common;

/// <summary>Một nguồn hình: camera góc cao của một khu trên một máy trạm. Một khu hai máy cùng gửi thì là hai nguồn.</summary>
/// <param name="LucMs">Giờ máy chủ (Unix ms) lúc nhận khung gần nhất.</param>
/// <param name="Tat">Người trực đã bấm Tắt camera.</param>
/// <param name="KetQua">Thay đổi gần nhất camera thấy, VD "Ô C1: có xe".</param>
public record KhungHinh(string Khoa, int NguonId, string TenNguon, long LucMs, bool Tat, string? KetQua);

/// <summary>
/// Giữ khung hình MỚI NHẤT của từng camera do máy trạm gửi lên, cho màn hình giám sát tổng. Không lưu lịch sử hình.
/// Lưu ở volume "uploads" chứ không ở bộ nhớ, vì API chạy 2 bản: máy trạm gửi vào bản này, màn hình giám sát có thể hỏi bản kia.
/// </summary>
public sealed partial class KhoKhungHinh
{
    private readonly string _goc;
    public KhoKhungHinh(string thuMucTep) { _goc = Path.Combine(Path.GetFullPath(thuMucTep), "khung-hinh"); Directory.CreateDirectory(_goc); }

    /// <summary>khu-{id khu}.</summary>
    [GeneratedRegex(@"^khu-\d{1,9}$")] private static partial Regex KhoaHopLe();
    public static bool LaKhoa(string khoa) => KhoaHopLe().IsMatch(khoa);

    public async Task GhiAsync(KhungHinh k, byte[]? anh, CancellationToken ct)
    {
        if (!LaKhoa(k.Khoa)) throw new ArgumentException("Khoá khung hình sai.", nameof(k));
        var ten = Path.Combine(_goc, $"{k.Khoa}.{k.NguonId}");
        if (anh is null) File.Delete(ten + ".jpg"); else await GhiNguyenKhoiAsync(ten + ".jpg", anh, ct);
        await GhiNguyenKhoiAsync(ten + ".json", JsonSerializer.SerializeToUtf8Bytes(k), ct); // ghi sau ảnh: thấy giờ mới là ảnh đã mới
    }

    public async Task<IReadOnlyList<KhungHinh>> LayAsync(CancellationToken ct)
    {
        var kq = new List<KhungHinh>();
        foreach (var tep in Directory.EnumerateFiles(_goc, "*.json"))
        {
            try { if (JsonSerializer.Deserialize<KhungHinh>(await File.ReadAllBytesAsync(tep, ct)) is { } k) kq.Add(k); }
            catch (Exception e) when (e is IOException or JsonException) { /* tệp đang được thay hoặc hỏng: lần hỏi sau có lại */ }
        }
        return kq;
    }

    public async Task<byte[]?> LayAnhAsync(KhungHinh k, CancellationToken ct)
    {
        try { return await File.ReadAllBytesAsync(Path.Combine(_goc, $"{k.Khoa}.{k.NguonId}.jpg"), ct); }
        catch (IOException) { return null; }
    }

    /// <summary>Ghi ra tệp tạm rồi đổi tên, để bên đọc không bao giờ thấy ảnh ghi dở.</summary>
    private static async Task GhiNguyenKhoiAsync(string duongDan, byte[] noiDung, CancellationToken ct)
    {
        var tam = $"{duongDan}.{Guid.NewGuid():N}.tam";
        try { await File.WriteAllBytesAsync(tam, noiDung, ct); File.Move(tam, duongDan, overwrite: true); }
        finally { File.Delete(tam); }
    }
}
