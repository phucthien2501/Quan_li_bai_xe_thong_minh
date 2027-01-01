using NhaXe.Modules.BaiXe.Domain;
using NhaXe.SharedKernel;

namespace NhaXe.Modules.BaiXe.Application;

/// <summary>
/// Camera khu ô tô TỰ TÌM Ô: mô hình khoanh cùng một chỗ <see cref="SoLan"/> lần quét liên tiếp (khoảng 10 giây) thì chỗ đó là một ô.
/// Khung khoanh nhầm thoáng qua hoặc xe chạy ngang thì không đủ số lần. Đăng ký singleton, nhớ trong bộ nhớ (khởi động lại thì đếm lại).
/// </summary>
public class TheoDoiODo
{
    public const int SoLan = 5;

    private sealed class CuaKhu { public DateTime LanCuoi = DateTime.MinValue; public List<OTheoDoi> O = []; }
    private readonly object _khoa = new();
    private readonly Dictionary<int, CuaKhu> _khu = new();

    /// <summary>Ghi một lần quét (chỉ các khung nằm ngoài ô đã biết). Trả từng chỗ kèm số lần liên tiếp đã thấy.</summary>
    public IReadOnlyList<OTheoDoi> Ghi(int khuId, IEnumerable<(VungChuNhat Vung, bool CoXe)> thay, DateTime luc)
    {
        lock (_khoa)
        {
            if (!_khu.TryGetValue(khuId, out var k)) _khu[khuId] = k = new CuaKhu();
            var cu = luc - k.LanCuoi <= OnDinhTrangThaiO.ToiDaGiuaHaiLan ? k.O : [];
            k.LanCuoi = luc;
            k.O = thay.Select(t =>
            {
                var c = cu.Select(x => (O: x, Iou: x.Vung.Iou(t.Vung))).Where(x => x.Iou > 0.7).OrderByDescending(x => x.Iou).FirstOrDefault().O;
                return c is null ? new OTheoDoi(t.Vung, t.CoXe, 1) : new OTheoDoi(c.Vung, t.CoXe, Math.Min(c.Lan + 1, SoLan)); // giữ khung lần đầu: thứ bò chậm không tính là đứng yên
            }).ToList();
            return k.O.ToList();
        }
    }

    /// <summary>Hai khung cùng là một chỗ: trùng nhiều, hoặc khung này gần như nằm trong khung kia. Ô cạnh nhau chồng ít hơn mức này.</summary>
    public static bool CungCho(VungChuNhat a, VungChuNhat b)
    {
        if (a.X >= b.X + b.Rong || b.X >= a.X + a.Rong || a.Y >= b.Y + b.Cao || b.Y >= a.Y + a.Cao) return false;
        IReadOnlyList<DiemTrenAnh> p = a.Goc, q = b.Goc;
        double giao = DaGiacAnh.Giao(p, q), sa = DaGiacAnh.DienTich(p), sb = DaGiacAnh.DienTich(q);
        return giao / (sa + sb - giao) >= 0.35 || giao / Math.Min(sa, sb) >= 0.6;
    }
}

/// <summary>Một chỗ đang theo dõi, chưa thuộc ô nào. Lan: đã thấy mấy lần liên tiếp.</summary>
public record OTheoDoi(VungChuNhat Vung, bool CoXe, int Lan);
