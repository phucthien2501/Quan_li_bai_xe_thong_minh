namespace NhaXe.Modules.BaiXe.Application;

/// <summary>
/// Chống nhấp nháy khi camera ô đỗ TỰ QUÉT: người đi ngang, xe chạy qua, bóng đổ làm mô hình đọc sai một hai khung hình.
/// Ô chỉ đổi trạng thái khi AI thấy cùng một trạng thái mới <see cref="SoLan"/> lần quét liên tiếp. Đăng ký singleton, nhớ trong bộ nhớ
/// (API khởi động lại thì đếm lại từ đầu, không mất gì).
/// </summary>
public class OnDinhTrangThaiO
{
    public const int SoLan = 3;
    /// <summary>Hai lần quét cách nhau quá xa (tạm dừng, đổi khu) thì không còn là "liên tiếp".</summary>
    public static readonly TimeSpan ToiDaGiuaHaiLan = TimeSpan.FromSeconds(30);

    private readonly object _khoa = new();
    private readonly Dictionary<int, (string TrangThai, int Lan, DateTime Luc)> _dem = new();

    /// <summary>Ghi một lần AI thấy ô khác trạng thái đang lưu. Trả về số lần liên tiếp đã thấy (đủ SoLan thì được đổi).</summary>
    public int ThayKhac(int oId, string trangThaiMoi, DateTime luc)
    {
        lock (_khoa)
        {
            var lan = _dem.TryGetValue(oId, out var cu) && cu.TrangThai == trangThaiMoi && luc - cu.Luc <= ToiDaGiuaHaiLan ? cu.Lan + 1 : 1;
            if (lan >= SoLan) _dem.Remove(oId); else _dem[oId] = (trangThaiMoi, lan, luc);
            return lan;
        }
    }

    /// <summary>AI thấy đúng trạng thái đang lưu, hoặc không thấy ô: đếm lại từ đầu.</summary>
    public void DatLai(int oId) { lock (_khoa) _dem.Remove(oId); }
}
